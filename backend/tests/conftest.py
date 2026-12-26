"""
Test configuration: isolated in-memory SQLite database so tests never touch
the production prepiq.db file.  Every test session gets a fresh schema seeded
from scratch, eliminating IntegrityError races caused by duplicate subject IDs
in the production database.
"""
import os
import pytest

# ------------------------------------------------------------------
# Point the application at an in-memory SQLite URL BEFORE any
# application module is imported, so the engine is created with the
# right URL from the very first import.
# ------------------------------------------------------------------
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_prepiq_isolated.db")
# Also point uploads to a temp location so tests don't litter the real dir.
import tempfile as _tempfile
_tmp_upload_dir = _tempfile.mkdtemp(prefix="prepiq_test_uploads_")
os.environ.setdefault("UPLOAD_DIR", _tmp_upload_dir)

from backend.app.core.database import Base, engine, SessionLocal  # noqa: E402
from backend.app.seeds.seed_data import run_seeds  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def initialize_test_database():
    """
    Create all tables in the isolated test database and run seeds once per
    test session.  Drops and recreates to guarantee a clean slate.
    """
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    run_seeds()
    yield
    # Teardown: drop tables and remove the test DB file
    Base.metadata.drop_all(bind=engine)
    test_db_path = "./test_prepiq_isolated.db"
    if os.path.exists(test_db_path):
        try:
            os.remove(test_db_path)
        except OSError:
            pass
