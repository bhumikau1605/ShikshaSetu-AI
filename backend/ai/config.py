"""AI subsystem configuration.

All settings are read from environment variables. Defaults are
placeholders only; real values must be supplied through the environment
and never committed to version control.

The ``.env`` file is resolved relative to this module's backend directory
so configuration is discovered reliably regardless of the current working
directory.
"""

from __future__ import annotations

from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parent.parent


class AISettings(BaseSettings):
    """Configuration for the AI Backend subsystem."""

    model_config = SettingsConfigDict(
        env_file=str(_BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Gemini LLM configuration
    GEMINI_API_KEY: str = Field(default="")
    GEMINI_MODEL_ID: str = Field(default="gemini-3.8-flash")

    # Embedding configuration
    EMBEDDING_MODEL_ID: str = Field(default="intfloat/multilingual-e5-small")
    AI_DEVICE: str = Field(default="cpu")
    AI_TOP_K: int = Field(default=5)

    # Provider behaviour
    GEMINI_TIMEOUT_SECONDS: float = Field(default=30.0)
    GEMINI_MAX_RETRIES: int = Field(default=2)

    # PDF processing limits
    MAX_PDF_SIZE_MB: int = Field(default=15)
    MAX_PDF_PAGES: int = Field(default=500)

    # Chunking configuration
    CHUNK_SIZE: int = Field(default=500)
    CHUNK_OVERLAP: int = Field(default=75)


def get_settings() -> AISettings:
    """Return the AI subsystem settings instance."""
    return AISettings()


__all__ = ["AISettings", "get_settings"]
