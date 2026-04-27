import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
DB_TYPE = os.getenv("DB_TYPE", "sqlite").lower()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
SUPABASE_ENABLED = bool(SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)

MYSQL_HOST = os.getenv("MYSQL_HOST", "localhost")
MYSQL_PORT = int(os.getenv("MYSQL_PORT", "3306"))
MYSQL_USER = os.getenv("MYSQL_USER", "root")
MYSQL_PASSWORD = os.getenv("MYSQL_PASSWORD", "")
MYSQL_DATABASE = os.getenv("MYSQL_DATABASE", "municipal_bot")

if DB_TYPE == "mysql":
  DATABASE_URL = (
    f"mysql+pymysql://{MYSQL_USER}:{MYSQL_PASSWORD}@{MYSQL_HOST}:{MYSQL_PORT}/{MYSQL_DATABASE}"
  )
else:
  DATABASE_URL = f"sqlite:///{BASE_DIR / 'municipal.db'}"

DEPARTMENT_MAP = {
  "pothole": "Roads & Infrastructure",
  "garbage": "Sanitation",
  "drainage": "Drainage & Sewage",
  "streetlight": "Electrical & Public Lighting",
  "water": "Water Supply",
  "traffic": "Traffic & Transport",
  "tree": "Parks & Environment",
}

SYSTEM_PROMPT = (
  "You are a helpful municipal assistant. Help citizens report civic issues like potholes, "
  "garbage, drainage, streetlights, and water leaks. Extract: issue type, location, urgency. "
  "Ask follow-up questions if details are missing. Always be concise and helpful."
)
