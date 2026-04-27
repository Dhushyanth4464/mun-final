import os
from typing import Optional
from fastapi import Request, HTTPException

SUPABASE_URL = os.getenv("SUPABASE_URL", "https://rrqrmgmnkbohvfoometp.supabase.co")
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "")

async def get_optional_auth(request: Request) -> Optional[dict]:
    """Get optional user from Authorization header, returns None if not authenticated"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        return None

    token = auth_header.split(" ")[1]
    # For now, just return a dummy user if token exists
    # In production, you'd verify the JWT token
    if token:
        return {"user_id": "dummy_user", "email": "user@example.com"}
    return None
