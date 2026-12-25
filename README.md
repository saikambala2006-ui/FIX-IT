# FIX IT

<!-- Logo: add your file as docs/logo.png, then uncomment the next line. -->
<!-- <p align="center"><img src="docs/logo.png" alt="FIX IT logo" width="140"></p> -->

**Learn by Building. Improve by Fixing. Grow by Developing.**

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-database-4169E1?logo=postgresql&logoColor=white)
![Sarvam AI](https://img.shields.io/badge/Sarvam_AI-integrated-0FBF3E)

[Live deployment](https://fix-it-peach.vercel.app)

## Contents

- [Introduction](#introduction)
- [Problem and solution](#problem-and-solution)
- [Features](#features)
- [How FIX IT works](#how-fix-it-works)
- [User roles](#user-roles)
- [AI features](#ai-features-and-sarvam-ai)
- [Technology and architecture](#technology-stack)
- [Screenshots](#application-screenshots)
- [Installation](#installation-and-setup)
- [Deployment](#deployment)
- [Team](#project-team)

## Introduction

FIX IT is a software engineering training platform for B.Tech Computer Science students. It simulates a software company: students work as developers, receive tickets and bug reports, submit solutions and get feedback from managers.

## Problem and solution

**Problem.** Many students understand programming concepts in theory but struggle with practical coding, logical thinking, debugging and the way software teams work.

**Solution.** FIX IT puts practice inside a realistic workflow. A manager assigns a ticket, the developer works on it and submits a versioned solution, and the manager approves it or asks for changes. AI assistance explains and hints along the way.

### Objectives

- Build debugging and problem-solving skills through ticket-based work.
- Introduce students to code review and revision cycles.
- Offer guided AI help that teaches the concept behind a fix.
- Let managers turn spoken issue descriptions into structured tickets.

## Features

| Feature | What it does | Who uses it |
|---|---|---|
| Role-based dashboards | Views and navigation for each role | All |
| Projects | Create projects, manage members, upload ZIP source archives | Manager, Admin |
| Ticket management | Create and assign bug, feature and task tickets with priority, difficulty and reproduction steps | Manager, Admin |
| Solution submission | Versioned submissions with explanation, repository or PR links, code snippets and attachments | Developer |
| Review workflow | Approve, or reject with mandatory feedback | Manager, Admin |
| Notifications | Review results and other updates | All |
| Reports and activity logs | Analytics and an audit trail | By role |
| FIX AI | Bug explanation, code review, hints and task breakdown | Developer |
| Voice-to-Ticket | Turns recorded speech into a draft ticket | Manager, Admin |
| AI usage monitor | Request and error counts by developer and feature | Admin |

## How FIX IT works

```mermaid
flowchart TD
    V[Manager or Admin speaks an issue] --> S[Sarvam speech-to-text]
    S --> G[Structured ticket draft]
    G --> T[Ticket created and assigned]
    M[Manual ticket creation] --> T
    T --> D[Developer dashboard]
    D --> W[Start work: IN_PROGRESS]
    A[FIX AI: hints and debugging] -.-> W
    W --> C[Submit solution: IN_REVIEW]
    C --> R{Manager or Admin review}
    R -->|Approve| OK[APPROVED]
    R -->|Reject with feedback| W
```

## User roles

| Role | Responsibilities |
|---|---|
| **Developer** | View assigned projects and tickets, start work, use FIX AI, submit and resubmit solutions |
| **Manager** | Manage own projects and members, create and assign tickets, review submissions |
| **Admin** | Create and manage accounts, oversee all projects, view analytics, activity logs, settings and AI usage |

## AI features and Sarvam AI

Sarvam AI supplies the models behind the AI features. The platform itself (workflow, interface, API and database) is application code built around them. All Sarvam calls run server-side.

| Capability | Route | Details |
|---|---|---|
| FIX AI | `POST /api/v1/ai` | Four modes: `bug`, `review`, `hints` (levels 1 to 3) and `task`. Developer only. Task help is limited to the developer's own tickets. |
| Speech-to-text | `POST /api/v1/voice/transcribe` | Model `saaras:v4`. Automatic language detection, or English and 10 Indian languages including Telugu and Hindi. Maximum 10 MB. |
| Ticket drafting | `POST /api/v1/voice/generate` | A Sarvam text model extracts title, description, category, priority and reproduction details. If the request fails or returns invalid JSON, a simple text parser fills a draft for review. |

The hint and task prompts instruct the model not to give the complete solution. AI output can be wrong, so students should verify it.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, shadcn/ui with Base UI, Lucide, Zustand, Monaco Editor |
| API | Next.js Route Handlers under `/api/v1` |
| Database | PostgreSQL via `pg` |
| Authentication | HS256 JWT (8 hours), `scrypt` password hashing |
| AI | Sarvam AI (`sarvamai` SDK and HTTP API) |
| Secondary backend | Python FastAPI, SQLAlchemy, Pydantic |
| Hosting | Vercel |

## Project architecture

```mermaid
flowchart LR
    UI[Next.js pages] --> API[Route Handlers /api/v1]
    API --> AUTH[JWT and role checks]
    API --> DB[(PostgreSQL)]
    API --> SAR[Sarvam AI APIs]
    API --> FS[Local file storage]
```

```text
src/app/          Pages and API route handlers (src/app/api/v1)
src/components/   UI components, including the Voice-to-Ticket dialog
src/lib/          API client, authentication, database and state
scripts/          SQL schema, SQLite-to-PostgreSQL migration, end-to-end test
backend/          Separate FastAPI implementation
```

### About the FastAPI backend

`backend/` is not required to run the app and does not cover everything the frontend calls. It has no FIX AI or ticket-drafting routes, and its transcription path is `/transcribe` rather than `/voice/transcribe`. It hashes passwords with bcrypt, so do not share one user table between the two backends.

## Application screenshots

Save images in `docs/screenshots/`, then replace each placeholder with `![Description](docs/screenshots/file.png)`. Use test data and hide emails, tokens and keys.

| Screen | Suggested file |
|---|---|
| _Screenshot pending_: Login | `login.png` |
| _Screenshot pending_: Developer dashboard | `developer-dashboard.png` |
| _Screenshot pending_: Ticket management | `tickets.png` |
| _Screenshot pending_: Submission review | `review.png` |
| _Screenshot pending_: FIX AI | `fix-ai.png` |
| _Screenshot pending_: Voice-to-Ticket | `voice-to-ticket.png` |

## Installation and setup

**Requirements:** Node.js 20.9 or later, npm, a PostgreSQL database and, for AI features, a Sarvam API key.

### 1. Clone and install

```bash
git clone https://github.com/saikambala2006-ui/FIX-IT.git
cd FIX-IT
npm ci
```

### 2. Configure the environment

```bash
cp .env.example .env.local
```

On Windows Command Prompt, use `copy .env.example .env.local`. Then edit `.env.local`.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `SECRET_KEY` | Yes in production | Long random string used to sign tokens |
| `NEXT_PUBLIC_API_URL` | No | Keep as `/api/v1` |
| `PG_POOL_MAX` | No | Connection pool size, default 10 |
| `SARVAM_API_KEY` | For AI features | Sarvam API key |
| `SARVAM_MODEL` | No | FIX AI chat model. Set to `sarvam-105b` |
| `SARVAM_TEXT_MODEL` | No | Ticket drafting model, default `sarvam-105b` |
| `SARVAM_CHAT_URL` | No | Chat endpoint for ticket drafting only |

> **Check `SARVAM_MODEL`.** `.env.example` currently sets it to `saaras:v4`, which is the speech-to-text model. FIX AI sends this value to the chat endpoint, so change it to `sarvam-105b`.

Never commit `.env.local`, and never prefix a secret with `NEXT_PUBLIC_`. If `SECRET_KEY` is unset, the code falls back to a public development key.

### 3. Set up the database

Create an empty PostgreSQL database and set `DATABASE_URL`. Start the app, then open `http://localhost:3000/api/v1/health`. The first database request creates the tables.

```bash
npm run dev
```

### 4. Create the first admin

The Next.js backend does not create any accounts. Generate a password hash, replacing the example password:

```bash
node -e "const c=require('crypto');const s=c.randomBytes(16).toString('hex');console.log('scrypt:'+s+':'+c.scryptSync(process.argv[1],s,64).toString('hex'))" "REPLACE_WITH_STRONG_PASSWORD"
```

Run this in your database's SQL console, using your own name, a lowercase email and the generated hash:

```sql
INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at)
VALUES (gen_random_uuid()::text, 'Your Name', 'you@example.com',
        'PASTE_HASH_HERE', 'ADMIN',
        to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
```

`gen_random_uuid()` is built into PostgreSQL 13 and later. Sign in at `http://localhost:3000` and create the other accounts from the admin area.

### 5. Build for production

```bash
npm run build
npm run start
```

The build downloads Google Fonts, so it needs internet access. Run `npm run lint` to lint the code.

### Optional: run the FastAPI backend

```bash
cd backend
python -m venv .venv
# macOS/Linux: source .venv/bin/activate
# Windows:     .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

It defaults to SQLite. Outside production it seeds demo data into an empty database (see `backend/app/services/seed.py`). API docs are at `http://localhost:8000/docs`. Run its tests with `python -m pytest`.

## API integration

Protected routes expect `Authorization: Bearer <token>`, obtained from `POST /api/v1/auth/login`.

| Group | Base path |
|---|---|
| Authentication | `/api/v1/auth` |
| Users and projects | `/api/v1/users`, `/api/v1/projects` |
| Tickets and submissions | `/api/v1/tickets`, `/api/v1/submissions` |
| AI and voice | `/api/v1/ai`, `/api/v1/voice` |
| Reports and logs | `/api/v1/reports`, `/api/v1/activity-logs` |
| Other | `/api/v1/notifications`, `/api/v1/settings`, `/api/v1/uploads`, `/api/v1/health` |

## Deployment

1. Import the GitHub repository into Vercel.
2. Provision a hosted PostgreSQL database.
3. Add the environment variables above in the Vercel project settings.
4. Deploy, then open `/api/v1/health` to confirm the database connection.
5. Create the first admin as described above.

> **File upload limitation.** Attachments and project ZIP files are written to the server's local disk. Vercel's filesystem is not persistent storage, so uploads can fail there. Move them to object storage before relying on this feature.

Before real use, remove the demo login shortcut from `src/app/login/page.tsx` and make sure no account uses the demo password.

## Future enhancements

These are proposed and **not yet implemented**:

- Persistent object storage for uploads
- A secure first-admin setup command
- Automated code execution and test feedback
- Skill progress analytics across tickets
- Broader automated tests for the Next.js API
- One consistent backend implementation

## Project team

| Name | Role |
|---|---|
| Sai | Project Founder / Admin |
| Sirisha | Project Manager |
| Rathan | Developer |
| Nikhil | Developer |
| Hemanth | Developer |
| Satya | Developer |
| Ganesh | Developer |

## Hackathon information

FIX IT is being presented at the **Sarvam AI Online Hackathon**. Sarvam AI's role in the project is described in [AI features](#ai-features-and-sarvam-ai).

## Contributing

1. Fork the repository and create a feature branch.
2. Make focused changes and run `npm run lint` and `npm run build`.
3. Do not commit secrets, databases or uploaded files.
4. Open a pull request explaining the change and how you tested it.

## License

No license file has been added yet, so no open-source license is granted. The maintainers should add a `LICENSE` file before inviting reuse or contributions.

## Contact and acknowledgements

For questions or bugs, open a [GitHub issue](https://github.com/saikambala2006-ui/FIX-IT/issues).

Thanks to Sarvam AI for the speech and language APIs, and to the Next.js, React, PostgreSQL and shadcn/ui communities.
