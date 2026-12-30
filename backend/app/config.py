"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_TUTOR_MODEL: str = os.getenv("GEMINI_TUTOR_MODEL", "gemini-3.5-flash-lite").strip()
    GEMINI_HELPER_MODEL: str = os.getenv("GEMINI_HELPER_MODEL", "gemini-3.5-flash-lite").strip()
    GEMINI_SMART_MODEL: str = os.getenv("GEMINI_SMART_MODEL", "gemini-3.5-flash").strip()
    GEMINI_FALLBACK_MODEL: str = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.1-flash-lite").strip()
    GEMINI_EMBED_MODEL: str = os.getenv("GEMINI_EMBED_MODEL", "gemini-embedding-001").strip()

    # PostgreSQL database URL (asyncpg driver). Required; no default.
    DATABASE_URL: str = os.getenv("DATABASE_URL", "").strip()

    # Legacy SQLite path (kept for reference; no longer used at runtime).
    DATABASE_PATH: Path = (BASE_DIR / os.getenv("DATABASE_PATH", "data/shikshasetu.db")).resolve()
    UPLOAD_DIR: Path = (BASE_DIR / os.getenv("UPLOAD_DIR", "data/uploads")).resolve()

    CLIENT_ORIGINS: list[str] = [
        o.strip().rstrip("/")
        for o in os.getenv("CLIENT_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if o.strip()
    ]

    SARVAM_API_KEY: str = os.getenv("SARVAM_API_KEY", "").strip()

    # PDF binary storage: "minio" (S3-compatible) or "local"
    STORAGE_DRIVER: str = os.getenv("STORAGE_DRIVER", "local").strip().lower()
    MINIO_ENDPOINT: str = os.getenv("MINIO_ENDPOINT", "http://127.0.0.1:9000").strip()
    MINIO_BUCKET: str = os.getenv("MINIO_BUCKET", "shikshasetu-pdfs").strip()
    MINIO_ACCESS_KEY: str = os.getenv("MINIO_ACCESS_KEY", "minioadmin").strip()
    MINIO_SECRET_KEY: str = os.getenv("MINIO_SECRET_KEY", "minioadmin123").strip()
    MINIO_REGION: str = os.getenv("MINIO_REGION", "us-east-1").strip()


settings = Settings()
