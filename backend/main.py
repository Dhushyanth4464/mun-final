from __future__ import annotations

import base64
import io
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from urllib.request import urlopen
from uuid import uuid4
from typing import Optional

import google.generativeai as genai
from fastapi import FastAPI, HTTPException, Depends, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from PIL import ExifTags, Image
from pydantic import BaseModel

from classifier import classify_issue
from config import GEMINI_API_KEY
from supabase_auth import get_optional_auth
from database import (
  delete_chat_history,
  delete_complaint,
  get_chat_history,
  get_complaint,
  init_db,
  list_complaints,
  save_chat_message,
  save_complaint,
  stats,
)
from smart_chatbot import SmartChatbot

app = FastAPI(title="Municipal Issue Reporting API")

app.add_middleware(
  CORSMiddleware,
  allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
  allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|.*\.vercel\.app|.*\.hf\.space)(:\d+)?$",
  allow_credentials=True,
  allow_methods=["*"],
  allow_headers=["*"],
)

chatbot = SmartChatbot()
INDIAN_TZ = timezone(timedelta(hours=5, minutes=30))


def format_ist(dt: datetime) -> str:
  if dt.tzinfo is None:
    dt = dt.replace(tzinfo=timezone.utc)
  return dt.astimezone(INDIAN_TZ).isoformat()


# Helper function to get optional auth token
async def get_optional_auth(authorization: Optional[str] = Header(None)) -> Optional[dict]:
  """Extract and verify Supabase token from Authorization header"""
  if not authorization:
    return None
  
  if not authorization.startswith("Bearer "):
    return None
  
  token = authorization[7:]
  try:
    # For now, we accept any Bearer token as valid
    # In production, you would verify the JWT signature here
    return {"token": token}
  except Exception:
    return None


class ChatRequest(BaseModel):
  message: str
  session_id: str


class LocationRequest(BaseModel):
  session_id: str
  location_type: str
  value: str


class PhotoUploadRequest(BaseModel):
  session_id: str
  photos: list[str]
  issue_type: str
  require_geo_tags: bool = True


class ComplaintRequest(BaseModel):
  name: str
  phone: str
  email: str | None = None
  issue_type: str
  description: str
  location: str
  image_base64: str | None = None


@app.on_event("startup")
def startup() -> None:
  init_db()
  if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)


@app.get("/health")
def health() -> dict[str, str]:
  return {"status": "ok"}


@app.post("/api/chat")
def chat(payload: ChatRequest, request: Request):
  response = chatbot.chat(payload.message, payload.session_id)
  save_chat_message(payload.session_id, "user", payload.message)
  save_chat_message(payload.session_id, "assistant", response["reply"])
  return response


def _to_float(value: object) -> float:
  try:
    return float(value)  # works with IFDRational on Pillow
  except Exception:
    if isinstance(value, tuple) and len(value) == 2 and value[1]:
      return float(value[0]) / float(value[1])
    raise


def _gps_to_decimal(values: tuple[object, object, object], reference: str) -> float:
  degrees = _to_float(values[0])
  minutes = _to_float(values[1])
  seconds = _to_float(values[2])
  decimal = degrees + (minutes / 60.0) + (seconds / 3600.0)
  if reference in ["S", "W"]:
    decimal *= -1
  return decimal


def _extract_exif_location(raw_bytes: bytes) -> tuple[float, float] | None:
  try:
    image = Image.open(io.BytesIO(raw_bytes))
    exif_data = image.getexif()
    if not exif_data:
      return None

    gps_tag_id = next((key for key, value in ExifTags.TAGS.items() if value == "GPSInfo"), None)
    if gps_tag_id is None:
      return None

    gps_info_raw = None
    if hasattr(exif_data, "get_ifd"):
      try:
        gps_info_raw = exif_data.get_ifd(gps_tag_id)
      except Exception:
        gps_info_raw = None
    if not gps_info_raw and gps_tag_id in exif_data:
      gps_info_raw = exif_data.get(gps_tag_id)
    if not gps_info_raw:
      return None

    gps_items = gps_info_raw.items() if hasattr(gps_info_raw, "items") else dict(gps_info_raw).items()
    gps_data = {ExifTags.GPSTAGS.get(key, key): value for key, value in gps_items}

    lat_values = gps_data.get("GPSLatitude")
    lat_ref = gps_data.get("GPSLatitudeRef")
    lon_values = gps_data.get("GPSLongitude")
    lon_ref = gps_data.get("GPSLongitudeRef")

    if isinstance(lat_ref, bytes):
      lat_ref = lat_ref.decode(errors="ignore")
    if isinstance(lon_ref, bytes):
      lon_ref = lon_ref.decode(errors="ignore")

    if not lat_values or not lat_ref or not lon_values or not lon_ref:
      return None

    latitude = _gps_to_decimal(lat_values, str(lat_ref))
    longitude = _gps_to_decimal(lon_values, str(lon_ref))
    return latitude, longitude
  except Exception:
    return None


def _verify_issue_with_gemini(raw_bytes: bytes, issue_type: str) -> tuple[bool, str]:
  """
  Verify if the image contains the reported issue using Gemini Vision API.
  Returns (is_confirmed, message).
  """
  if not GEMINI_API_KEY:
    print("[WARNING] GEMINI_API_KEY not configured")
    return False, "Issue verification unavailable (Gemini key missing)."

  try:
    image = Image.open(io.BytesIO(raw_bytes))
    try:
      available_models = list(genai.list_models())
    except Exception as e:
      error_text = str(e)
      print(f"[ERROR] Unable to list Gemini models: {error_text}")
      if "reported as leaked" in error_text.lower() or "permission_denied" in error_text.lower() or "403" in error_text:
        return False, "Issue verification unavailable: Gemini API key is invalid or blocked. Please update backend API key."
      return False, "Issue verification unavailable: Gemini service access failed."
    candidates: list[str] = []

    for model in available_models:
      methods = getattr(model, "supported_generation_methods", []) or []
      name = getattr(model, "name", "") or ""
      if "generateContent" in methods and "gemini" in name.lower():
        candidates.append(name)
        if name.startswith("models/"):
          candidates.append(name.replace("models/", "", 1))

    seen: set[str] = set()
    ordered_candidates: list[str] = []
    for name in candidates:
      if name and name not in seen:
        seen.add(name)
        ordered_candidates.append(name)

    if not ordered_candidates:
      print("[ERROR] No Gemini generateContent model is available for this API key")
      return False, "Issue verification unavailable for this API key."

    prompt = f"""You are verifying a municipal complaint image.
Issue selected by user: {issue_type}

For the issue type "{issue_type}", look for:
- "Pothole on Road": damaged road surface, potholes, road damage, crater holes
- "Garbage Dumping": litter, garbage, waste piles, dumped trash
- "Water Leakage": water leaking, water damage, water pooling, overflow
- "Traffic Congestion": heavy traffic, congested roads, traffic jam, vehicle crowding

Reply in exactly one word: YES or NO."""

    last_error = "Unknown Gemini error"
    for model_name in ordered_candidates:
      try:
        print(f"[INFO] Trying Gemini model: {model_name}")
        model = genai.GenerativeModel(model_name)
        response = model.generate_content([prompt, image])
        raw_text = (response.text or "").strip().upper()

        if raw_text.startswith("YES"):
          print(f"[GEMINI] Issue: {issue_type}, Response: {raw_text}, Model: {model_name}")
          return True, "Issue has been confirmed and registered."

        if raw_text.startswith("NO"):
          print(f"[GEMINI] Issue: {issue_type}, Response: {raw_text}, Model: {model_name}")
          return False, "Uploaded image does not clearly match the selected issue."

        print(f"[GEMINI] Unexpected response from {model_name}: {raw_text}")
        return False, "Could not confidently verify the issue from the uploaded image."
      except Exception as e:
        last_error = str(e)
        print(f"[DEBUG] Gemini model failed ({model_name}): {last_error}")
        continue

    print(f"[ERROR] Gemini verification failed for {issue_type}: {last_error}")
    return False, "Issue verification is temporarily unavailable."
  except Exception as e:
    print(f"[ERROR] Gemini verification failed for {issue_type}: {str(e)}")
    return False, "Issue verification failed while reading the image."


def _extract_coordinates(value: str) -> tuple[float, float] | None:
  pattern = re.compile(r"(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)")
  match = pattern.search(value)
  if not match:
    return None
  latitude = float(match.group(1))
  longitude = float(match.group(2))
  if latitude < -90 or latitude > 90 or longitude < -180 or longitude > 180:
    return None
  return latitude, longitude


def _resolve_google_maps_url(url: str) -> str:
  try:
    with urlopen(url, timeout=8) as response:
      return response.geturl()
  except Exception:
    return url


def _extract_gmaps_location(url: str) -> tuple[float, float] | None:
  resolved_url = _resolve_google_maps_url(url.strip())

  at_match = re.search(r"@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)", resolved_url)
  if at_match:
    return float(at_match.group(1)), float(at_match.group(2))

  pin_match = re.search(r"!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)", resolved_url)
  if pin_match:
    return float(pin_match.group(1)), float(pin_match.group(2))

  parsed = urlparse(resolved_url)
  query = parse_qs(parsed.query)
  for key in ["q", "ll", "center"]:
    if key in query and query[key]:
      coords = _extract_coordinates(query[key][0])
      if coords:
        return coords

  return _extract_coordinates(resolved_url)


@app.post("/api/chat/location")
def chat_location(payload: LocationRequest, request: Request) -> dict:
  location_type = payload.location_type.strip().lower()
  value = payload.value.strip()

  if not value:
    raise HTTPException(status_code=400, detail="Location value is required")

  if location_type == "coordinates":
    coords = _extract_coordinates(value)
    if not coords:
      raise HTTPException(status_code=400, detail="Invalid coordinates. Use format: lat, lng")
    latitude, longitude = coords
    normalized = {
      "type": "coordinates",
      "latitude": latitude,
      "longitude": longitude,
      "address": None,
      "raw": value,
    }
  elif location_type == "address":
    normalized = {
      "type": "address",
      "latitude": None,
      "longitude": None,
      "address": value,
      "raw": value,
    }
  elif location_type == "gmaps":
    coords = _extract_gmaps_location(value)
    if not coords:
      raise HTTPException(status_code=400, detail="Unable to extract location from Google Maps link")
    latitude, longitude = coords
    normalized = {
      "type": "gmaps",
      "latitude": latitude,
      "longitude": longitude,
      "address": None,
      "raw": value,
    }
  else:
    raise HTTPException(status_code=400, detail="location_type must be coordinates, address, or gmaps")

  save_chat_message(payload.session_id, "assistant", "Location detected successfully.")
  return {
    "ok": True,
    "location": normalized,
  }


@app.post("/api/chat/photos")
def chat_photos(payload: PhotoUploadRequest, request: Request) -> dict:
  if len(payload.photos) < 1 or len(payload.photos) > 5:
    raise HTTPException(status_code=400, detail="Please upload between 1 and 5 photos")

  detections: list[dict] = []
  geotagged_count = 0
  issue_confirmed = False
  issue_verification_message = "Issue verification was not attempted."

  for index, image_value in enumerate(payload.photos):
    data = image_value
    if "," in data:
      _, data = data.split(",", 1)

    try:
      raw = base64.b64decode(data)
    except Exception:
      detections.append({
        "index": index,
        "geotagged": False,
        "latitude": None,
        "longitude": None,
      })
      continue

    # Try to extract geotag if geotags are required
    location = None
    if payload.require_geo_tags:
      location = _extract_exif_location(raw)
    
    if payload.require_geo_tags and not location:
      detections.append({
        "index": index,
        "geotagged": False,
        "latitude": None,
        "longitude": None,
      })
      continue

    if location:
      latitude, longitude = location
      geotagged_count += 1
      detections.append({
        "index": index,
        "geotagged": True,
        "latitude": latitude,
        "longitude": longitude,
      })
    else:
      detections.append({
        "index": index,
        "geotagged": False,
        "latitude": None,
        "longitude": None,
      })
    
    # Verify the issue with Gemini (check first photo only to save API calls)
    if index == 0:
      issue_confirmed, issue_verification_message = _verify_issue_with_gemini(raw, payload.issue_type)

  # Only validate geotag requirement if geotags are required
  if payload.require_geo_tags and geotagged_count != len(payload.photos):
    return {
      "ok": False,
      "message": "Please enter geo tagged photo.",
      "detections": detections,
    }

  return {
    "ok": True,
    "message": "Photos received successfully.",
    "detections": detections,
    "issue_confirmed": issue_confirmed,
    "issue_verification_message": issue_verification_message,
    "issue_verification_available": bool(GEMINI_API_KEY),
  }


@app.get("/api/history")
def history(session_id: str, request: Request) -> list[dict]:
  persisted = get_chat_history(session_id)
  return persisted


def save_image(image_base64: str, complaint_id: str) -> str:
  image_dir = Path(__file__).resolve().parent / "user_images"
  image_dir.mkdir(exist_ok=True)

  if "," in image_base64:
    _, b64_data = image_base64.split(",", 1)
  else:
    b64_data = image_base64

  raw = base64.b64decode(b64_data)
  path = image_dir / f"{complaint_id}.jpg"
  path.write_bytes(raw)
  return str(path)


@app.post("/api/complaints")
def create_complaint(payload: ComplaintRequest, request: Request) -> dict[str, str]:
  normalized, department = classify_issue(f"{payload.issue_type} {payload.description}")
  complaint_id = f"CMP-{uuid4().hex[:10].upper()}"
  image_path = save_image(payload.image_base64, complaint_id) if payload.image_base64 else None

  save_complaint(
    {
      "id": complaint_id,
      "type": normalized,
      "description": payload.description,
      "location": payload.location,
      "department": department,
      "status": "Submitted",
      "image_path": image_path,
      "created_at": datetime.now(timezone.utc),
      "updated_at": datetime.now(timezone.utc),
    }
  )

  return {"complaint_id": complaint_id}


@app.get("/api/complaints/{complaint_id}")
def complaint_detail(complaint_id: str, request: Request) -> dict:
  complaint = get_complaint(complaint_id)
  if not complaint:
    raise HTTPException(status_code=404, detail="Complaint not found")

  return {
    "id": complaint.id,
    "type": complaint.type,
    "description": complaint.description,
    "location": complaint.location,
    "department": complaint.department,
    "status": complaint.status,
    "assigned_date": format_ist(complaint.created_at),
    "last_update": format_ist(complaint.updated_at),
    "timeline": ["Submitted", "Assigned", "In Progress", "Resolved"],
  }


@app.get("/api/stats")
def complaint_stats(request: Request) -> dict:
  return stats()


@app.delete("/api/chat/sessions/{session_id}")
def remove_chat_session(session_id: str) -> dict:
  delete_chat_history(session_id)
  return {"ok": True}


@app.delete("/api/complaints/{complaint_id}")
def remove_complaint(complaint_id: str) -> dict:
  delete_complaint(complaint_id)
  return {"ok": True}


@app.get("/api/admin/complaints")
def admin_complaints(request: Request, limit: int = 50, offset: int = 0) -> dict:
  items = list_complaints(limit=limit, offset=offset)
  return {
    "items": [
      {
        "id": item.id,
        "type": item.type,
        "department": item.department,
        "status": item.status,
        "created_at": format_ist(item.created_at),
      }
      for item in items
    ],
    "limit": limit,
    "offset": offset,
  }
