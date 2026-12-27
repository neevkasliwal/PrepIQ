# PrepIQ — AI-Powered Competitive Examination Preparation Platform

PrepIQ is a full-stack competitive examination preparation platform built with **Next.js 14** and **FastAPI** for aspirants of **JEE Main**, **JEE Advanced**, **COMEDK UGET**, **MHT-CET (PCM/PCB)**, **NEET UG**, and **GATE CSE**.

It combines **centrally shared PDF study materials**, **hybrid semantic RAG retrieval (`BAAI/bge-small-en-v1.5`)**, **open-source generative AI MCQ creation (`Qwen/Qwen2.5-1.5B-Instruct` via PyTorch & Transformers — no Ollama or paid APIs required)**, **material-extracted & adapted MCQs**, **custom timed Computer-Based Tests (CBTs)**, **automated weak-area diagnosis**, **bookmark notebooks**, and an **AI Mentor**.

---

## Architecture Overview

```mermaid
flowchart LR
    UI["Next.js 14 App Router<br/>(React 18 · Tailwind · Zustand · Recharts · KaTeX)"]
    Client["Unified API Client<br/>(services/apiClient.ts · Bearer JWT)"]
    API["FastAPI Backend<br/>(/api/* · Swagger UI at /docs)"]
    Services["Domain Services<br/>(Auth · CBT Scoring · Question Gen · PyMuPDF · Mentor)"]
    DB["SQLite / SQLAlchemy<br/>(prepiq.db + /uploads PDFs)"]

    UI --> Client --> API --> Services --> DB
```

- **Frontend (`app/`, `components/`, `services/`, `store/`):** Next.js 14 App Router with TypeScript, Tailwind CSS, Radix UI primitives, Zustand state management, KaTeX math rendering, and Recharts visualizations.
- **Backend (`backend/app/`):** Modular FastAPI service with JWT (`HS256`) + `bcrypt` authentication, SQLAlchemy ORM, PyMuPDF PDF extraction, SymPy support, automatic startup seeding, and interactive OpenAPI docs at `/docs`.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js `14.2`, React `18.3`, TypeScript `5.6`, Tailwind CSS `3.4`, Zustand `4.5`, Recharts `2.13`, KaTeX `0.16`, Radix UI, Lucide Icons, `canvas-confetti` |
| **Backend** | FastAPI `>=0.110`, Uvicorn, SQLAlchemy `>=2.0`, Pydantic v2, Alembic |
| **Generative AI & RAG** | PyTorch (`>=2.4`), Hugging Face Transformers (`Qwen/Qwen2.5-1.5B-Instruct`), Sentence-Transformers (`BAAI/bge-small-en-v1.5`), Accelerate |
| **Auth & Security** | JWT (`python-jose`, `HS256`), `passlib[bcrypt]`, `HTTPBearer` |
| **PDF, OCR & Math** | PyMuPDF (`pymupdf`), RapidOCR (`rapidocr-onnxruntime`), SymPy |
| **Database** | SQLite (`prepiq.db` local default via `DATABASE_URL`) |
| **Testing & Tooling** | `pytest`, `pytest-asyncio`, `httpx`, Next.js TypeScript check & production build |

---

## Key Features & Routes

| Module | Route | Capabilities |
| :--- | :--- | :--- |
| **Auth & Onboarding** | `/login`, `/register`, `/onboarding`, `/forgot-password` | JWT registration/login, case-insensitive email lookup, target exam/year/score configuration, persistent user sessions |
| **Dashboard** | `/dashboard` | Target exam overview, daily question progress, subject mastery summary, weak-area highlights, and recent test metrics |
| **Question Bank & PYQ Studio** | `/pyqs` | Browse chapter-wise PYQs or generate practice drills (5, 10, 15, 20, or 25 questions — 25Q scored out of 100 marks under JEE Main `+4/-1`), generate similar variations, reveal step-by-step solutions, or launch straight into CBT mode |
| **Custom Test Builder & CBT Engine** | `/tests`, `/tests/cbt/[testId]` | Choose subject, specific topic(s), and duration (`15m → 5Q`, `30m → 10Q`, `45m → 12Q`, `60m → 20Q`, `180m → 25Q`); timed full-screen CBT UI with countdown timer, palette (`Answered`, `Not Answered`, `Marked for Review`, `Not Visited`), and instant `+4/-1` evaluation |
| **Attempt Review & History** | `/history`, `/history/[attemptId]` | Full attempt history and item-by-item solution walkthroughs with bookmarking right from review screens |
| **Analytics & Weak Areas** | `/analytics`, `/weak-areas` | Recharts performance breakdowns, subject accuracy comparisons, and automatic tracking of incorrect answers into Weak Areas |
| **Bookmarks & Smart Notebooks** | `/bookmarks` | Save and organize challenging questions across notebooks; saved items persist across review, PYQ, and CBT flows |
| **Study Library & Formula Cards** | `/library`, `/formulas` | Upload PDF study material (parsed with PyMuPDF) and revise high-yield KaTeX mathematical formulas |
| **AI Mentor** | `/mentor` | Context-aware study assistant that answers both preset diagnostic prompts and free-form student questions with actionable study routes |
| **References & Settings** | `/references`, `/settings` | Exam authority links, syllabi references, profile settings, and data reset controls |

---

## Project Structure

```text
CBT/
├── app/                         # Next.js 14 App Router pages
│   ├── analytics/
│   ├── bookmarks/
│   ├── dashboard/
│   ├── forgot-password/
│   ├── formulas/
│   ├── history/[attemptId]/
│   ├── library/
│   ├── login/
│   ├── mentor/
│   ├── onboarding/
│   ├── pyqs/
│   ├── references/
│   ├── register/
│   ├── settings/
│   ├── tests/cbt/[testId]/
│   └── weak-areas/
├── components/                  # Reusable UI, navigation, charts, and CBT components
├── services/                    # Unified API client (apiClient.ts) & typed service wrappers
├── store/                       # Zustand client state store
├── types/                       # Shared TypeScript domain interfaces
├── mocks/                       # Seed/fallback client fixtures
├── docs/                        # API contract documentation
├── backend/
│   ├── alembic/                 # Database migrations
│   ├── app/
│   │   ├── api/routes/          # FastAPI routers (auth, users, questions, tests, etc.)
│   │   ├── core/                # Config, SQLAlchemy engine, JWT security, dependencies
│   │   ├── models/              # SQLAlchemy ORM models (User, AuthActivity, Test, Attempt, etc.)
│   │   ├── schemas/             # Pydantic request/response schemas
│   │   ├── seeds/               # Initial exam, syllabus, PYQ, formula & demo student seeding
│   │   ├── services/            # Business logic (auth logging, CBT scoring, question gen, mentor)
│   │   └── main.py              # FastAPI app entrypoint & lifespan setup
│   ├── tests/                   # Backend pytest test suite
│   ├── .env.example             # Sample backend environment configuration
│   └── requirements.txt         # Python dependencies
├── package.json                 # Frontend scripts & dependencies
└── README.md
```

---

## Getting Started (Local Setup)

### Prerequisites
- **Node.js** `v18+` and **npm**
- **Python** `3.10+` (recommended `3.12+`)

### 1. Start the Backend API (`http://localhost:8000`)

From the repository root (`CBT/`):

```bash
# Install Python dependencies
pip install -r backend/requirements.txt

# Optional: configure backend/.env from backend/.env.example
# (Defaults to SQLite at ./prepiq.db and local development secret)

# Start the FastAPI server (auto-creates tables & seeds initial exam/PYQ/user data on startup)
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

Once running:
- **Swagger UI:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc:** [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **Health Check:** [http://localhost:8000/health](http://localhost:8000/health)

### 2. Start the Frontend (`http://localhost:3000`)

In a second terminal from the repository root (`CBT/`):

```bash
# Install Node dependencies
npm install

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

> **Environment note:** By default, `services/apiClient.ts` connects to `http://localhost:8000/api`. You can override this via `NEXT_PUBLIC_API_BASE_URL` or `NEXT_PUBLIC_API_URL`.

### 3. Production Build (Optional)

```bash
npx tsc --noEmit
npm run build
npm run start
```

---

## Demo Account & Auth Visibility

You can either register a new student account on `/register` or log in with the pre-seeded demo account:
- **Email:** `aarav.sharma@prepiq.edu`

### Inspecting Accounts & Sign-In Activity in the Backend
Every `register` and `login` attempt (success or failure) is:
1. Stored in the `users` and `auth_activity` tables in `prepiq.db` using local date & time (`YYYY-MM-DD HH:MM:SS`).
2. Printed explicitly in the backend server logs (`[YYYY-MM-DD hh:mm:ss AM/PM TZ] [AUTH REGISTER|LOGIN - SUCCESS|FAILED] ...`).
3. Inspectable directly in Swagger UI ([http://localhost:8000/docs](http://localhost:8000/docs)) or browser JSON endpoints without pasting a Bearer token:
   - `GET /api/users` — lists all registered user profiles (excluding password hashes)
   - `GET /api/auth/activity` — lists recent registrations and login attempts with formatted local timestamps

---

## Backend API Endpoints

All API routes are mounted under `/api` (plus root `/health`):

| Group | Endpoints |
| :--- | :--- |
| **Health** | `GET /health`, `GET /api/health` |
| **Authentication** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/verify-password`, `GET /api/auth/me`, `GET /api/auth/activity` |
| **Users** | `GET /api/users`, `GET /api/users/me`, `PATCH /api/users/me` |
| **Exams & Dashboard** | `/api/exams/*`, `/api/dashboard/*` |
| **PYQs & Question Bank** | `/api/pyqs/*`, `/api/questions/*` |
| **Tests & CBT Attempts** | `/api/tests/*`, `/api/attempts/*` |
| **Analytics & Weak Areas** | `/api/analytics/*`, `/api/weak-areas/*` |
| **Library, Bookmarks & Formulas** | `/api/documents/*`, `/api/bookmarks/*`, `/api/formulas/*` |
| **AI Mentor & References** | `/api/mentor/*`, `/api/references/*` |

---

## Running Tests

### Backend Tests
```bash
pytest backend/tests -v
```

### Frontend Type Check & Build
```bash
npx tsc --noEmit && npm run build
```
