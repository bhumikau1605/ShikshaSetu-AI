"""ShikshaSetu AI — FastAPI backend entrypoint (PostgreSQL + SQLAlchemy async)."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import dispose_engine, get_session, init_db
from app.routes.adaptive import router as adaptive_router
from app.routes.lessons import router as lessons_router
from app.routes.pdfs import router as pdfs_router
from app.routes.progress import router as progress_router
from app.routes.quizzes import router as quizzes_router
from app.routes.sessions import router as sessions_router
from app.routes.tutor import router as tutor_router


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    await init_db()
    yield
    await dispose_engine()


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
app.include_router(lessons_router)
app.include_router(sessions_router)
app.include_router(tutor_router)
app.include_router(quizzes_router)
app.include_router(adaptive_router)
app.include_router(progress_router)


@app.get("/api/health", tags=["system"])
async def health(session=Depends(get_session)) -> dict[str, object]:
    result = await session.execute(
        text("SELECT COUNT(*) AS tables FROM pg_tables WHERE schemaname = 'public'")
    )
    row = result.fetchone()
    return {
        "status": "ok",
        "service": "shikshasetu-ai-backend",
        "db_tables": int(row[0]) if row else 0,
        "gemini_configured": bool(settings.GEMINI_API_KEY),
    }
