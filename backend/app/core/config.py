import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        case_sensitive=True,
        env_file=".env",
        extra="ignore",
    )

    PROJECT_NAME: str = "PrepIQ API"
    VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api"

    SECRET_KEY: str = "prepiq-super-secret-key-32-chars-long-demo!!"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    DATABASE_URL: str = "sqlite:///./prepiq.db"

    FRONTEND_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
    ]

    # Document storage upload dir
    UPLOAD_DIR: str = "./uploads"


# Instantiate with live environment-variable overrides so DATABASE_URL and
# UPLOAD_DIR set by the test conftest (before import) take effect.
settings = Settings(
    SECRET_KEY=os.getenv("SECRET_KEY", "prepiq-super-secret-key-32-chars-long-demo!!"),
    DATABASE_URL=os.getenv("DATABASE_URL", "sqlite:///./prepiq.db"),
    UPLOAD_DIR=os.getenv("UPLOAD_DIR", "./uploads"),
)

# Ensure uploads directory exists
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
