# Municipal Issue Reporting System

Full-stack municipal complaint reporting and AI assistant monorepo.

## Stack

- Frontend: Next.js 14, TypeScript, Tailwind CSS
- Backend: FastAPI, SQLAlchemy, SQLite/MySQL, Gemini integration

## Structure

- `frontend/` Next.js app with pages: Home, Chat, Report, Track, Admin
- `backend/` FastAPI app with chat, complaint, stats, and admin APIs

## Setup

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Backend

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 5000
```

### Root one-command dev

```bash
npm install
npm run dev
```

## Environment

Copy `backend/.env.example` to `backend/.env` and set:

- `GEMINI_API_KEY`
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to save complaints to Supabase
- `DB_TYPE=sqlite` (default) or `mysql`
- MySQL credentials when using MySQL

## Deployment

### Frontend on Vercel

1. Create a new Vercel project and point the root directory to `frontend`.
2. Set these environment variables in Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_PYTHON_BACKEND_URL` to your deployed backend URL (for example `https://<your-backend>.hf.space`).
3. Vercel will detect the Next.js app automatically and run `npm run build`.

### Backend on Hugging Face Spaces

1. Create a new Hugging Face Space and choose the `docker` runtime.
2. Push the contents of the `backend/` folder to that Space.
3. Add these environment variables in the Space settings:
   - `GEMINI_API_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `DB_TYPE` (if using MySQL)
   - `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE` when using MySQL.
4. The backend will be available at `https://<your-space>.hf.space`.

## API Endpoints

- `GET /health`
- `POST /api/chat`
- `GET /api/history?session_id=...`
- `POST /api/complaints`
- `GET /api/complaints/{id}`
- `GET /api/stats`
- `GET /api/admin/complaints`
