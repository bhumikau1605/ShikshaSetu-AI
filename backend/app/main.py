"""ShikshaSetu AI — FastAPI backend entrypoint."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import db_session, init_db
from app.routes.pdfs import router as pdfs_router
from app.routes.progress import router as progress_router
from app.routes.sessions import router as sessions_router


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    init_db()
    yield


app = FastAPI(
    title="ShikshaSetu AI API",
    description="Accessible Learning backend: PDF parsing, multilingual simplification, RAG tutoring, adaptive pace, and TTS.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CLIENT_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(pdfs_router)
app.include_router(sessions_router)
app.include_router(progress_router)


@app.get("/api/health", tags=["system"])
def health() -> dict[str, object]:
    with db_session() as conn:
        row = conn.execute("SELECT COUNT(*) AS tables FROM sqlite_master WHERE type = 'table'").fetchone()
    return {
        "status": "ok",
        "service": "shikshasetu-ai-backend",
        "db_tables": int(row["tables"]) if row else 0,
        "gemini_configured": bool(settings.GEMINI_API_KEY),
    }
