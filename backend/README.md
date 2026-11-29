# PrepIQ — Backend Architecture & Service Documentation

## 1. Overview
The PrepIQ backend is a high-performance, modular monolith built with **FastAPI**, **SQLAlchemy 2.x**, **Pydantic v2**, and **Alembic**. It provides complete Computer-Based Testing (CBT), AI-powered question synthesis, document processing with PyMuPDF, and full-spectrum analytics.

## 2. Tech Stack
- **Framework**: FastAPI (Python 3.12+)
- **Server**: Uvicorn ASGI
- **ORM & DB**: SQLAlchemy 2.x with SQLite (local development) & PostgreSQL (production)
- **Migrations**: Alembic
- **Document Processing**: PyMuPDF (`fitz`) for PDF text parsing & section detection
- **Mathematical Sanity**: SymPy for symbolic math verification
- **Security**: JWT (HS256) + bcrypt password hashing

---

## 3. Quickstart & Startup Commands

### Step 1: Install Dependencies
```bash
pip install -r backend/requirements.txt
```

### Step 2: Database Initialization & Seeding
```bash
# Apply migrations
cd backend && alembic upgrade head

# Seed official exams, syllabus, PYQ bank, and demo student
python -m backend.app.seeds.seed_data
```

### Step 3: Run FastAPI Server
```bash
# Starts backend on http://localhost:8000
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

Interactive documentation is available at:
- Swagger UI: [http://localhost:8000/docs](http://localhost:8000/docs)
- ReDoc: [http://localhost:8000/redoc](http://localhost:8000/redoc)
- Health Check: [http://localhost:8000/health](http://localhost:8000/health)

---

## 4. Running Backend Tests
```bash
pytest backend/tests -v
```

All 8 integration and unit test suites verify:
- Authentication & JWT profile exchange
- CBT exam question protection (ensuring answer keys are stripped during tests)
- Sectional scoring (+4/-1 and numerical tolerances)
- Question bank retrieval and syllabus hierarchies
