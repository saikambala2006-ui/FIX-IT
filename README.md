# FIX IT — Software Development & Project Management Platform

FIX IT is a full-stack internal software development and project management platform. It simulates the end-to-end engineering workflow of a software company: administrators manage the company and accounts, managers create software projects and assign bug/feature tickets, developers investigate and submit versioned solutions, and managers review, approve, or reject submissions with feedback.

## Architecture & Technologies

- **Frontend:** Next.js 16.4.3 (App Router, Turbopack), React 19.3, TypeScript, Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Lucide Icons, Zustand.
- **Built-in API & Database (Local/Node):** Next.js Route Handlers (`/api/v1/*`) backed by Node's built-in `node:sqlite` (`fixit.db`), `scrypt` password hashing, and HS256 JWT authentication.
- **Python FastAPI + PostgreSQL Backend (`backend/`):** Modular FastAPI REST API with SQLAlchemy ORM, Alembic migrations, Pydantic v2 validation, bcrypt password hashing, and PostgreSQL (`psycopg2-binary`) support.

## User Roles

1. **ADMIN:** Company-wide oversight, create/activate/deactivate Manager & Developer accounts, view all projects/tickets, analytics, activity logs, and application settings.
2. **MANAGER:** Create & edit software projects, manage project members, create & assign tickets, review developer submissions (Approve or Reject with mandatory feedback), view project reports.
3. **DEVELOPER:** View assigned projects & tickets, inspect problem statements, expected vs. actual behaviour, reproduction steps, start work, submit versioned solutions (explanation, GitHub repo/PR URLs, code snippets, attachments), and resubmit after feedback.

## Demo Login Credentials (Development Only)

Seeded automatically in `development` mode when the database is empty (never seeded in `production`):

- **Admin:** `admin@fixit.dev` / `Admin@123`
- **Manager 1:** `marcus@fixit.dev` / `Manager@123`
- **Manager 2:** `priya@fixit.dev` / `Manager@123`
- **Developer 1:** `sai@fixit.dev` / `Dev@123`
- **Developer 2:** `aarav@fixit.dev` / `Dev@123`
- **Developer 3:** `sofia@fixit.dev` / `Dev@123`

## Running Locally

### 1. Frontend + Built-in SQLite API (Recommended on Windows)
```bash
npm install
cp .env.example .env.local
npm run dev
```
Open `http://localhost:3000`.

### 2. Optional: Python FastAPI + PostgreSQL Backend (`backend/`)
```bash
cd backend
python -m venv .venv
# Activate venv, then:
pip install -r requirements.txt
cp .env.example .env
# Set DATABASE_URL=postgresql+psycopg2://postgres:postgres@localhost:5432/fixit_db in .env
uvicorn app.main:app --reload --port 8000
```
Set `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1` in `.env.local` to connect the Next.js frontend to the FastAPI backend.

## Production Deployment

1. **Database:** Provision managed PostgreSQL (e.g., Neon, Supabase, RDS) and set `DATABASE_URL` in `backend/.env`.
2. **Environment:** Set `ENVIRONMENT=production` (or `NODE_ENV=production`), a strong 32+ character `SECRET_KEY`, and strict `CORS_ORIGINS`.
3. **Frontend Build:**
   ```bash
   npm run build
   npm run start
   ```
4. **Backend Server:**
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
   ```
5. **Health Check:** `GET /api/v1/health` returns `{"status": "ok", "database": "connected"}`.
6. **Backups:** Schedule automated daily `pg_dump` snapshots (or managed PostgreSQL point-in-time recovery).
