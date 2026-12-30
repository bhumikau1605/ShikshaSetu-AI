"""Lesson generation API endpoints.

Connects the existing AI ``LessonService`` to HTTP. Routes act as thin
adapters — they translate HTTP requests into AI service calls and
convert AI domain responses into API response schemas. No AI business
logic is implemented here.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.schemas.ai import LessonRequest, LessonResponseOut
from app.services.ai_exception_handler import ai_error_to_http
from app.services.ai_factory import create_lesson_service
from ai.exceptions import AIError

router = APIRouter(prefix="/api/lessons", tags=["ai-lessons"])


def _lesson_to_out(lesson) -> LessonResponseOut:
    """Convert an AI LessonResponse to the API response schema."""
    return LessonResponseOut(
        lesson_id=lesson.lesson_id,
        document_id=lesson.document_id,
        language=lesson.language,
        level=lesson.level,
        learning_preference=lesson.learning_preference,
        title=lesson.title,
        introduction=lesson.introduction,
        sections=[
            LessonSectionOut(
                heading=s.heading,
                explanation=s.explanation,
                page_numbers=list(s.page_numbers),
            )
            for s in lesson.sections
        ],
        examples=list(lesson.examples),
        key_points=list(lesson.key_points),
        glossary=[
            GlossaryEntryOut(
                term=g.term,
                meaning=g.meaning,
                original_term=g.original_term,
            )
            for g in lesson.glossary
        ],
        summary=lesson.summary,
        source_references=[
            SourceReferenceOut(
                chunk_id=r.chunk_id,
                page_number=r.page_number,
            )
            for r in lesson.source_references
        ],
    )


# Imported lazily to avoid circular import issues with pydantic models
from app.schemas.ai import (  # noqa: E402
    GlossaryEntryOut,
    LessonSectionOut,
    SourceReferenceOut,
)


@router.post("", response_model=LessonResponseOut)
async def generate_lesson(
    payload: LessonRequest,
    session: AsyncSession = Depends(get_session),
) -> LessonResponseOut:
    """Generate a personalised, document-grounded lesson.

    Accepts a document ID, language, level, learning preference, and
    optional topic. Returns a structured lesson with sections, examples,
    key points, glossary, and validated source references.
    """
    try:
        service = create_lesson_service(session)
        lesson = await service.generate_lesson(
            document_id=payload.document_id,
            language=payload.language,
            level=payload.level,
            learning_preference=payload.learning_preference,
            topic=payload.topic,
        )
    except AIError as exc:
        raise ai_error_to_http(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _lesson_to_out(lesson)
