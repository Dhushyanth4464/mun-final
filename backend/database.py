from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Column, DateTime, Integer, String, Text, create_engine, delete, func, inspect, select
from sqlalchemy.orm import Session, declarative_base, sessionmaker
import httpx

from config import DATABASE_URL, SUPABASE_ENABLED, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

Base = declarative_base()


class Complaint(Base):
  __tablename__ = "complaints"

  id = Column(String(64), primary_key=True)
  type = Column(String(64), nullable=False)
  description = Column(Text, nullable=False)
  location = Column(String(255), nullable=False)
  department = Column(String(128), nullable=False)
  status = Column(String(32), nullable=False, default="Submitted")
  image_path = Column(String(255), nullable=True)
  created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
  updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)


class ChatSession(Base):
  __tablename__ = "chat_sessions"

  id = Column(Integer, primary_key=True, autoincrement=True)
  session_id = Column(String(128), nullable=False, index=True)
  role = Column(String(32), nullable=False)
  content = Column(Text, nullable=False)
  timestamp = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)


engine = create_engine(
  DATABASE_URL,
  connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
  future=True,
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


def init_db() -> None:
  inspector = inspect(engine)
  if "chat_sessions" in inspector.get_table_names():
    columns = {column["name"] for column in inspector.get_columns("chat_sessions")}
    if "id" not in columns:
      ChatSession.__table__.drop(bind=engine, checkfirst=True)
  Base.metadata.create_all(bind=engine)


def _save_complaint_to_supabase(payload: dict[str, Any]) -> str:
  if not SUPABASE_ENABLED:
    raise RuntimeError("Supabase is not configured")

  data = payload.copy()
  for timestamp_field in ("created_at", "updated_at"):
    value = data.get(timestamp_field)
    if isinstance(value, datetime):
      data[timestamp_field] = value.isoformat()

  url = f"{SUPABASE_URL.rstrip('/')}/rest/v1/complaints"
  headers = {
    "apikey": SUPABASE_SERVICE_ROLE_KEY,
    "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
    "Content-Type": "application/json",
    "Accept": "application/json",
    "Prefer": "return=representation",
  }

  response = httpx.post(url, json=[data], headers=headers, timeout=30)
  if response.status_code >= 400:
    raise RuntimeError(f"Supabase insert failed: {response.status_code} {response.text}")

  body = response.json()
  if isinstance(body, list) and body:
    return body[0].get("id", payload["id"])

  return payload["id"]


def save_complaint(payload: dict[str, Any]) -> str:
  if SUPABASE_ENABLED:
    try:
      _save_complaint_to_supabase(payload)
    except Exception as error:
      print(f"[WARNING] Supabase complaint save failed: {error}")
  else:
    print("[INFO] Supabase is not configured: complaint saved locally only.")

  with SessionLocal() as session:
    complaint = Complaint(**payload)
    session.add(complaint)
    session.commit()
    return complaint.id


def delete_chat_history(session_id: str) -> None:
  with SessionLocal() as session:
    stmt = delete(ChatSession).where(ChatSession.session_id == session_id)
    session.execute(stmt)
    session.commit()


def delete_complaint(complaint_id: str) -> None:
  if SUPABASE_ENABLED:
    url = f"{SUPABASE_URL.rstrip('/')}/rest/v1/complaints?id=eq.{complaint_id}"
    headers = {
      "apikey": SUPABASE_SERVICE_ROLE_KEY,
      "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
      "Accept": "application/json",
    }
    response = httpx.delete(url, headers=headers, timeout=30)
    if response.status_code >= 400:
      raise RuntimeError(f"Supabase delete failed: {response.status_code} {response.text}")

  with SessionLocal() as session:
    stmt = select(Complaint).where(Complaint.id == complaint_id)
    complaint = session.scalar(stmt)
    if complaint:
      session.delete(complaint)
      session.commit()


def get_complaint(complaint_id: str) -> Complaint | None:
  with SessionLocal() as session:
    return session.get(Complaint, complaint_id)


def list_complaints(limit: int = 50, offset: int = 0) -> list[Complaint]:
  with SessionLocal() as session:
    stmt = select(Complaint).order_by(Complaint.created_at.desc()).limit(limit).offset(offset)
    return list(session.scalars(stmt))


def stats() -> dict[str, Any]:
  with SessionLocal() as session:
    total = session.scalar(select(func.count(Complaint.id))) or 0
    resolved_today = session.scalar(
      select(func.count(Complaint.id)).where(Complaint.status == "Resolved")
    ) or 0
    avg_response_hours = 12.0
    return {
      "total": total,
      "resolved_today": resolved_today,
      "avg_response_hours": avg_response_hours,
    }


def save_chat_message(session_id: str, role: str, content: str) -> None:
  with SessionLocal() as session:
    item = ChatSession(session_id=session_id, role=role, content=content)
    session.add(item)
    session.commit()


def get_chat_history(session_id: str) -> list[dict[str, Any]]:
  with SessionLocal() as session:
    stmt = (
      select(ChatSession)
      .where(ChatSession.session_id == session_id)
      .order_by(ChatSession.timestamp.asc(), ChatSession.id.asc())
    )
    rows = list(session.scalars(stmt))
    return [
      {
        "role": row.role,
        "content": row.content,
        "timestamp": row.timestamp.isoformat(),
      }
      for row in rows
    ]
