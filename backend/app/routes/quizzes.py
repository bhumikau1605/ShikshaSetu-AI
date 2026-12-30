"""Quiz generation and evaluation API endpoints.

Connects the existing AI ``QuizService`` and ``QuizEvaluator`` to HTTP.
The frontend receives only the public quiz representation — correct
answers, explanations, and internal option IDs are never exposed.

Quiz submission is evaluated deterministically in Python by the
``QuizEvaluator`` (no Gemini calls). Attempts, answers, and concept
performance are persisted through the existing ``QuizRepository``.
"""

from __future__ import annotations

import hashlib
from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.schemas.ai import (
    QuizAnswerSubmit,
    QuizEvaluationResultOut,
    QuizPublicOut,
    QuizRequest,
    QuizSubmitRequest,
)
from app.services.ai_exception_handler import ai_error_to_http
from app.services.ai_factory import create_quiz_service
from ai.exceptions import AIError
from ai.quizzes.repository import QuizQuestion
from ai.quizzes.schemas import QuizSubmission

router = APIRouter(prefix="/api/quizzes", tags=["ai-quizzes"])


def _quiz_public_to_out(public_quiz) -> QuizPublicOut:
    """Convert an AI QuizPublic to the API response schema."""
    return QuizPublicOut(
        quiz_id=public_quiz.quiz_id,
        session_id=public_quiz.session_id,
        document_id=public_quiz.document_id,
        language=public_quiz.language,
        level=public_quiz.level,
        questions=[
            {
                "question_id": q.question_id,
                "question": q.question,
                "options": [
                    {"option_id": o.option_id, "text": o.text}
                    for o in q.options
                ],
                "difficulty": q.difficulty,
            }
            for q in public_quiz.questions
        ],
    )


def _evaluation_to_out(result) -> QuizEvaluationResultOut:
    """Convert an AI QuizEvaluationResult to the API response schema."""
    return QuizEvaluationResultOut(
        attempt_id=result.attempt_id,
        quiz_id=result.quiz_id,
        session_id=result.session_id,
        document_id=result.document_id,
        score=result.score,
        total_questions=result.total_questions,
        percentage=result.percentage,
        question_results=[
            {
                "question_id": qr.question_id,
                "is_correct": qr.is_correct,
                "correct_option_id": qr.correct_option_id,
                "explanation": qr.explanation,
                "concept_id": qr.concept_id,
                "selected_option_id": qr.selected_option_id,
                "source_references": qr.source_references,
            }
            for qr in result.question_results
        ],
        incorrect_concept_ids=list(result.incorrect_concept_ids),
        created_at=result.created_at,
    )


@router.post("", response_model=QuizPublicOut)
async def generate_quiz(
    payload: QuizRequest,
    session: AsyncSession = Depends(get_session),
) -> QuizPublicOut:
    """Generate a document-grounded quiz.

    Returns only the public quiz representation — correct option IDs,
    explanations, and scoring metadata are deliberately omitted. The
    internal quiz (with answer keys) is persisted server-side for later
    evaluation.

    If a quiz with identical parameters already exists for the
    session-document pair, the existing quiz is returned instead of
    raising a duplicate-key error.
    """
    try:
        service = create_quiz_service(session)
        _internal_quiz, public_quiz = await service.generate_quiz(
            session_id=payload.session_id,
            document_id=payload.document_id,
            language=payload.language,
            level=payload.level,
            question_count=payload.question_count,
            topic=payload.topic,
            concept_ids=payload.concept_ids,
        )
    except IntegrityError:
        # A quiz with the same deterministic quiz_id already exists.
        # Roll back the failed insert and return the existing quiz.
        await session.rollback()
        repo = service._quiz_repository
        # quiz_id is sha256(f"{document_id}:{topic or 'general overview'}:{language}:{level}")[:32]
        # (matches ai/quizzes/service.py line 196: topic = topic or "general overview")
        effective_topic = payload.topic or "general overview"
        raw = f"{payload.document_id}:{effective_topic}:{payload.language}:{payload.level}"
        quiz_id = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]
        existing = await repo.get_quiz(
            quiz_id=quiz_id,
            session_id=payload.session_id,
            document_id=payload.document_id,
        )
        if existing is None:
            raise HTTPException(
                status_code=500,
                detail="Quiz generation failed: duplicate key but existing quiz not found.",
            )
        # Convert existing quiz to public output
        from app.schemas.ai import QuizPublicOut as _QuizPublicOut

        # Fetch questions with question_text and options directly
        q_result = await session.execute(
            select(QuizQuestion).where(QuizQuestion.quiz_id == existing.quiz_id)
        )
        quiz_questions = q_result.scalars().all()
        return _QuizPublicOut(
            quiz_id=existing.quiz_id,
            session_id=existing.session_id,
            document_id=existing.document_id,
            language=existing.language,
            level=existing.level,
            questions=[
                {
                    "question_id": qq.question_id,
                    "question": qq.question_text,
                    "options": [
                        {"option_id": o["option_id"], "text": o["text"]}
                        for o in (qq.options or [])
                    ],
                    "difficulty": qq.difficulty,
                }
                for qq in quiz_questions
            ],
        )
    except AIError as exc:
        raise ai_error_to_http(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _quiz_public_to_out(public_quiz)


@router.post("/{quiz_id}/submit", response_model=QuizEvaluationResultOut)
async def submit_quiz(
    quiz_id: str = Path(..., description="Stable quiz identifier."),
    payload: QuizSubmitRequest = None,
    session: AsyncSession = Depends(get_session),
) -> QuizEvaluationResultOut:
    """Submit quiz answers for deterministic evaluation.

    Evaluates submitted answers against stored correct answers. Persists
    the attempt, individual answers, and concept-level performance.
    Correct answers and explanations are revealed in the response.
    """
    if payload is None:
        raise HTTPException(status_code=400, detail="Request body is required.")

    if payload.quiz_id != quiz_id:
        raise HTTPException(
            status_code=400,
            detail="Quiz ID in path does not match request body.",
        )

    try:
        service = create_quiz_service(session)

        submission_data = {
            "quiz_id": payload.quiz_id,
            "session_id": payload.session_id,
            "document_id": payload.document_id,
            "answers": [
                {
                    "question_id": a.question_id,
                    "selected_option_id": a.selected_option_id,
                }
                for a in payload.answers
            ],
        }

        result = await service.evaluate_submission(
            submission_data=submission_data
        )
    except AIError as exc:
        raise ai_error_to_http(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _evaluation_to_out(result)
