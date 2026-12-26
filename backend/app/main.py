from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os

from backend.app.core.config import settings
from backend.app.core.database import Base, engine
from backend.app.seeds.seed_data import run_seeds

# Import routers
from backend.app.api.routes import (
    auth,
    users,
    dashboard,
    exams,
    pyqs,
    questions,
    tests,
    attempts,
    analytics,
    weak_areas,
    documents,
    bookmarks,
    formulas,
    mentor,
    references,
    health
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Ensure database tables are created and seeded
    Base.metadata.create_all(bind=engine)
    run_seeds()
    print("\n  ✓ PrepIQ Backend Ready:", flush=True)
    print("    - API:           http://localhost:8000", flush=True)
    print("    - Swagger Docs:  http://localhost:8000/docs", flush=True)
    print("    - Auth Activity: http://localhost:8000/api/auth/activity\n", flush=True)
    yield
    # Shutdown

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="PrepIQ AI-Powered Computer-Based Testing & Examination Intelligence Engine API",
    openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.FRONTEND_ORIGINS + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Static file serving for uploaded PDFs
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

# Health routes at root and API prefix
app.include_router(health.router)
app.include_router(health.router, prefix=settings.API_V1_PREFIX)

# Include all API routes under /api
api_prefix = settings.API_V1_PREFIX
app.include_router(auth.router, prefix=api_prefix)
app.include_router(users.router, prefix=api_prefix)
app.include_router(dashboard.router, prefix=api_prefix)
app.include_router(exams.router, prefix=api_prefix)
app.include_router(pyqs.router, prefix=api_prefix)
app.include_router(questions.router, prefix=api_prefix)
app.include_router(tests.router, prefix=api_prefix)
app.include_router(attempts.router, prefix=api_prefix)
app.include_router(analytics.router, prefix=api_prefix)
app.include_router(weak_areas.router, prefix=api_prefix)
app.include_router(documents.router, prefix=api_prefix)
app.include_router(bookmarks.router, prefix=api_prefix)
app.include_router(formulas.router, prefix=api_prefix)
app.include_router(mentor.router, prefix=api_prefix)
app.include_router(references.router, prefix=api_prefix)

@app.get("/")
def root():
    return {
        "message": "PrepIQ API Engine is active.",
        "documentation": "/docs",
        "health": "/health",
        "version": settings.VERSION
    }
