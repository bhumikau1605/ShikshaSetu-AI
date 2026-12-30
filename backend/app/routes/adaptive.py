"""Adaptive learning API endpoints.

Connects the existing AI ``AdaptiveService`` to HTTP. Endpoints expose
weak concept detection, targeted relearning material generation,
targeted quiz generation, and improvement tracking. No adaptive-learning
rules or thresholds are modified — the existing AI service logic is
called unchanged.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.schemas.ai import (
    ImprovementTrackingOut,
    RelearnRequest,
    RelearnResponse,
    TargetedQuizRequest,
    WeakConceptsResponse,
    ConceptAnalysisResponse,
    ConceptPerformanceAnalysisOut,
)
from app.services.ai_exception_handler import ai_error_to_http
from app.services.ai_factory import create_adaptive_service
from ai.exceptions import AIError

router = APIRouter(prefix="/api/adaptive", tags=["ai-adaptive"])


def _weak_concepts_to_out(session_id, document_id, weak_concepts) -> WeakConceptsResponse:
    """Convert AI weak concept results to the API response schema."""
    return WeakConceptsResponse(
        session_id=session_id,
        document_id=document_id,
        weak_concepts=[
            {
                "concept_id": wc.concept_id,
                "concept_title": wc.concept_title,
                "status": wc.status,
                "recent_accuracy": wc.recent_accuracy,
                "total_attempts": wc.total_attempts,
                "priority": wc.priority,
                "tutor_signals": wc.tutor_signals,
                "evidence": wc.evidence,
                "confidence": wc.confidence,
            }
            for wc in weak_concepts
        ],
    )


def _relearn_to_out(material) -> RelearnResponse:
    """Convert AI RelearningMaterial to the API response schema."""
    return RelearnResponse(
        concept_id=material.concept_id,
        concept_title=material.concept_title,
        explanation=material.explanation,
        analogy=material.analogy,
        worked_example=material.worked_example,
        key_points=list(material.key_points),
        source_references=[
            {
                "chunk_id": ref.get("chunk_id", ""),
                "page_number": int(ref.get("page_number", 0)),
            }
            for ref in material.source_references
        ],
        understanding_check=material.understanding_check,
        previous_explanation_summary=material.previous_explanation_summary,
    )


def _improvement_to_out(result: dict) -> ImprovementTrackingOut:
    """Convert AI improvement tracking dict to the API response schema."""
    return ImprovementTrackingOut(
        concept_id=result["concept_id"],
        previous_accuracy=result.get("previous_accuracy"),
        latest_accuracy=result.get("latest_accuracy"),
        attempts_before=result.get("attempts_before", 0),
        attempts_after=result.get("attempts_after", 0),
        improvement_note=result.get("improvement_note", ""),
        status=result.get("status", "insufficient_data"),
    )


def _analyses_to_out(session_id, document_id, analyses) -> ConceptAnalysisResponse:
    """Convert AI concept analyses to the API response schema."""
    return ConceptAnalysisResponse(
        session_id=session_id,
        document_id=document_id,
        analyses=[
            ConceptPerformanceAnalysisOut(
                session_id=a.session_id,
                document_id=a.document_id,
                concept_id=a.concept_id,
                concept_title=a.concept_title,
                total_attempts=a.total_attempts,
                correct_attempts=a.correct_attempts,
                incorrect_attempts=a.incorrect_attempts,
                accuracy=a.accuracy,
                recent_attempts=a.recent_attempts,
                recent_correct=a.recent_correct,
                recent_accuracy=a.recent_accuracy,
                status=a.status,
                most_recent_attempt_at=a.most_recent_attempt_at,
            )
            for a in analyses
        ],
    )


@router.get("/weak-concepts", response_model=WeakConceptsResponse)
async def identify_weak_concepts(
    session_id: str = Query(..., min_length=1, max_length=64),
    document_id: str = Query(..., min_length=1, max_length=64),
    db_session: AsyncSession = Depends(get_session),
) -> WeakConceptsResponse:
    """Identify concepts needing revision for a session-document pair.

    Returns weak concepts sorted by priority (1 = highest priority).
    Uses the existing AI adaptive thresholds (3+ attempts, accuracy <60%,
    5-attempt window).
    """
    try:
        from app.services.learning_signal_service import get_tutor_signal_summary

        service = create_adaptive_service(db_session)
        # Dual-signal adaptive learning: include tutor conversation
        # confusion signals alongside quiz performance.
        tutor_signals = await get_tutor_signal_summary(session_id, document_id)
        weak = await service.identify_weak_concepts(
            session_id=session_id,
            document_id=document_id,
            tutor_signals=tutor_signals,
        )
    except AIError as exc:
        raise ai_error_to_http(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _weak_concepts_to_out(session_id, document_id, weak)


@router.post("/relearn", response_model=RelearnResponse)
async def generate_relearning_material(
    payload: RelearnRequest,
    db_session: AsyncSession = Depends(get_session),
) -> RelearnResponse:
    """Generate targeted relearning material for a weak concept.

    Retrieves relevant document chunks, generates an alternative
    explanation with analogy, worked example, key points, and source
    references. Persists a relearning event for before/after tracking.
    """
    try:
        from app.services.learning_signal_service import get_relearning_context

        service = create_adaptive_service(db_session)
        # Include prior explanations and tutor confusion evidence so the
        # new explanation is genuinely different from what was tried.
        context = await get_relearning_context(
            payload.session_id, payload.document_id, payload.concept_id
        )
        material = await service.generate_relearning_material(
            session_id=payload.session_id,
            document_id=payload.document_id,
            concept_id=payload.concept_id,
            language=payload.language,
            level=payload.level,
            learning_preference=payload.learning_preference,
            previous_explanation=context.get("previous_explanation"),
            confusion_evidence=context.get("confusion_evidence"),
        )
    except AIError as exc:
        raise ai_error_to_http(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _relearn_to_out(material)


@router.post("/targeted-quiz")
async def generate_targeted_quiz(
    payload: TargetedQuizRequest,
    db_session: AsyncSession = Depends(get_session),
):
    """Generate a targeted quiz focused on weak concepts.

    Delegates to the existing QuizService with concept IDs enforced.
    Returns the public quiz representation (no answer keys).
    """
    try:
        service = create_adaptive_service(db_session)
        public_quiz = await service.generate_targeted_quiz(
            session_id=payload.session_id,
            document_id=payload.document_id,
            concept_ids=payload.concept_ids,
            language=payload.language,
            level=payload.level,
            question_count=payload.question_count,
        )
    except AIError as exc:
        raise ai_error_to_http(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    # Convert to public quiz output (no correctness information)
    from app.schemas.ai import QuizPublicOut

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


@router.get("/improvement", response_model=ImprovementTrackingOut)
async def track_improvement(
    session_id: str = Query(..., min_length=1, max_length=64),
    document_id: str = Query(..., min_length=1, max_length=64),
    concept_id: str = Query(..., min_length=1, max_length=64),
    db_session: AsyncSession = Depends(get_session),
) -> ImprovementTrackingOut:
    """Track improvement for a concept before and after relearning.

    Compares performance in two windows separated by the most recent
    relearning event. Returns ``insufficient_data`` if either window
    falls short of the minimum attempt threshold (3 before, 3 after).
    """
    try:
        service = create_adaptive_service(db_session)
        result = await service.track_improvement(
            session_id=session_id,
            document_id=document_id,
            concept_id=concept_id,
        )
    except AIError as exc:
        raise ai_error_to_http(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _improvement_to_out(result)


@router.get("/analyze", response_model=ConceptAnalysisResponse)
async def analyze_concepts(
    session_id: str = Query(..., min_length=1, max_length=64),
    document_id: str = Query(..., min_length=1, max_length=64),
    db_session: AsyncSession = Depends(get_session),
) -> ConceptAnalysisResponse:
    """Retrieve detailed concept-level performance analysis.

    Returns accuracy, attempts, and status for every concept that has
    attempt records in the session-document pair.
    """
    try:
        service = create_adaptive_service(db_session)
        analyses = await service.analyze_concepts(
            session_id=session_id,
            document_id=document_id,
        )
    except AIError as exc:
        raise ai_error_to_http(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _analyses_to_out(session_id, document_id, analyses)
