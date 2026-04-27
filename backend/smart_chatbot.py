from __future__ import annotations

import json
from collections import defaultdict
from typing import Any

import google.generativeai as genai

from classifier import classify_issue, detect_complaint_intent
from config import GEMINI_API_KEY, SYSTEM_PROMPT


class SmartChatbot:
  def __init__(self) -> None:
    self.history: dict[str, list[dict[str, str]]] = defaultdict(list)
    self.model = None
    if GEMINI_API_KEY:
      genai.configure(api_key=GEMINI_API_KEY)
      self.model = genai.GenerativeModel("gemini-1.5-flash")

  def _fallback_reply(self, message: str) -> tuple[str, dict[str, Any]]:
    service_type, department = classify_issue(message)
    complaint_intent = detect_complaint_intent(message)
    metadata = {
      "service_type": service_type,
      "department": department,
      "complaint_intent": complaint_intent,
      "extracted_info": {
        "location": "unknown",
        "urgency": "normal",
      },
    }
    if service_type == "other":
      reply = (
        "Thanks for sharing this. I can help route your complaint to the right municipal team. "
        "Please share exact location and urgency if possible."
      )
    else:
      article = "an" if service_type[:1].lower() in {"a", "e", "i", "o", "u"} else "a"
      reply = (
        f"Thanks for sharing this. I have identified this as {article} {service_type} issue and can route it to "
        f"{department}. Please share exact location and urgency if possible."
      )
    return reply, metadata

  def chat(self, message: str, session_id: str) -> dict[str, Any]:
    history = self.history[session_id]
    history.append({"role": "user", "content": message})
    fallback_service_type, fallback_department = classify_issue(message)
    complaint_intent_current = detect_complaint_intent(message)
    complaint_intent_context = any(
      item["role"] == "user" and detect_complaint_intent(item["content"])
      for item in history[-8:]
    )
    complaint_intent = complaint_intent_current or complaint_intent_context

    if not self.model:
      reply, metadata = self._fallback_reply(message)
    else:
      prompt = (
        f"{SYSTEM_PROMPT}\n"
        "Respond in JSON with keys: reply, service_type, department, extracted_info.\n"
        f"User message: {message}"
      )
      try:
        resp = self.model.generate_content(prompt)
        raw = resp.text.strip() if hasattr(resp, "text") and resp.text else ""
        raw_json = raw.replace("```json", "").replace("```", "").strip()
        parsed = json.loads(raw_json)
        service_type = parsed.get("service_type", "other")
        department = parsed.get("department", "General Municipal Services")
        if service_type == "other" and fallback_service_type != "other":
          service_type = fallback_service_type
          department = fallback_department

        reply = parsed.get("reply", "I can help you file this issue.")
        metadata = {
          "service_type": service_type,
          "department": department,
          "complaint_intent": complaint_intent or service_type != "other",
          "extracted_info": parsed.get("extracted_info", {}),
        }
      except Exception:
        reply, metadata = self._fallback_reply(message)

    history.append({"role": "assistant", "content": reply})

    if isinstance(metadata, dict):
      metadata["complaint_intent"] = bool(metadata.get("complaint_intent")) or complaint_intent

    return {
      "reply": reply,
      "session_id": session_id,
      "metadata": metadata,
    }

  def session_history(self, session_id: str) -> list[dict[str, str]]:
    return self.history.get(session_id, [])
