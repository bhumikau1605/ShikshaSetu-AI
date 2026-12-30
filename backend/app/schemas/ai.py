"""Pydantic request and response schemas for AI endpoints.

These schemas define the HTTP contract between the frontend and the AI
services. They are independent of the internal AI SQLAlchemy models and
never expose correct answers, explanations, or internal provider details.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Lesson generation
# ---------------------------------------------------------------------------

class LessonRequest(BaseModel):
    """Request to generate a personalised lesson from a document."""

    document_id: str = Field(..., min_length=1, max_length=64)
    language: str = Field(default="en", min_length=2, max_length=16)
    level: str = Field(default="beginner", min_length=2, max_length=32)
    learning_preference: str = Field(default="text", min_length=2, max_length=32)
    topic: str | None = Field(default=None, max_length=200)


class LessonSectionOut(BaseModel):
    """A single lesson section in the API response."""

    heading: str
    explanation: str
    page_numbers: list[int] = Field(default_factory=list)


class GlossaryEntryOut(BaseModel):
    """A single glossary entry in the API response."""

    term: str
    meaning: str
    original_term: str | None = None


class SourceReferenceOut(BaseModel):
    """A validated source reference in the API response."""

    chunk_id: str
    page_number: int = Field(ge=1)


class LessonResponseOut(BaseModel):
    """Lesson generation API response."""

    lesson_id: str
    document_id: str
    language: str
    level: str
    learning_preference: str
    title: str
    introduction: str
    sections: list[LessonSectionOut] = Field(default_factory=list)
    examples: list[str] = Field(default_factory=list)
    key_points: list[str] = Field(default_factory=list)
    glossary: list[GlossaryEntryOut] = Field(default_factory=list)
    summary: str
    source_references: list[SourceReferenceOut] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Tutor Q&A
# ---------------------------------------------------------------------------

class TutorRequestSchema(BaseModel):
    """Request to ask the AI tutor a document-grounded question."""

    session_id: str = Field(..., min_length=1, max_length=64)
    document_id: str = Field(..., min_length=1, max_length=64)
    question: str = Field(..., min_length=1, max_length=4000)
    language: str = Field(default="en", min_length=2, max_length=16)
    level: str = Field(default="beginner", min_length=2, max_length=32)
    learning_preference: str | None = Field(
        default=None, min_length=2, max_length=32
    )


class TutorSourceReferenceOut(BaseModel):
    """A tutor source reference in the API response."""

    chunk_id: str
    page_number: int = Field(ge=1)


class TutorResponseOut(BaseModel):
    """Tutor Q&A API response."""

    answer: str
    language: str
    source_references: list[TutorSourceReferenceOut] = Field(default_factory=list)
    follow_up_question: str | None = None
    concept_check: str | None = None


# ---------------------------------------------------------------------------
# Quiz generation
# ---------------------------------------------------------------------------

class QuizRequest(BaseModel):
    """Request to generate a document-grounded quiz."""

    session_id: str = Field(..., min_length=1, max_length=64)
    document_id: str = Field(..., min_length=1, max_length=64)
    language: str = Field(default="en", min_length=2, max_length=16)
    level: str = Field(default="beginner", min_length=2, max_length=32)
    question_count: int = Field(default=5, ge=1, le=20)
    topic: str | None = Field(default=None, max_length=200)
    concept_ids: list[str] | None = Field(default=None, max_length=20)


class QuizQuestionPublicOut(BaseModel):
    """A public quiz question (no correctness information)."""

    question_id: str
    question: str
    options: list[dict[str, str]]
    difficulty: str


class QuizPublicOut(BaseModel):
    """Public quiz API response — safe to expose to the frontend."""

    quiz_id: str
    session_id: str
    document_id: str
    language: str
    level: str
    questions: list[QuizQuestionPublicOut]


# ---------------------------------------------------------------------------
# Quiz submission and evaluation
# ---------------------------------------------------------------------------

class QuizAnswerSubmit(BaseModel):
    """A single submitted answer."""

    question_id: str
    selected_option_id: str


class QuizSubmitRequest(BaseModel):
    """Quiz submission API request."""

    quiz_id: str
    session_id: str
    document_id: str
    answers: list[QuizAnswerSubmit]


class QuizQuestionResultOut(BaseModel):
    """Per-question evaluation result."""

    question_id: str
    is_correct: bool
    correct_option_id: str
    explanation: str
    concept_id: str
    selected_option_id: str
    source_references: list[dict[str, Any]] = Field(default_factory=list)


class QuizEvaluationResultOut(BaseModel):
    """Quiz evaluation API response."""

    attempt_id: str
    quiz_id: str
    session_id: str
    document_id: str
    score: int
    total_questions: int
    percentage: float
    question_results: list[QuizQuestionResultOut]
    incorrect_concept_ids: list[str]
    created_at: str


# ---------------------------------------------------------------------------
# Adaptive learning — weak concepts
# ---------------------------------------------------------------------------

class WeakConceptOut(BaseModel):
    """A weak concept identified for revision."""

    concept_id: str
    concept_title: str
    status: str
    recent_accuracy: float
    total_attempts: int
    priority: int
    tutor_signals: int = 0
    evidence: list[str] = Field(default_factory=list)
    confidence: str = "medium"


class WeakConceptsResponse(BaseModel):
    """Weak concepts API response."""

    session_id: str
    document_id: str
    weak_concepts: list[WeakConceptOut]


# ---------------------------------------------------------------------------
# Adaptive learning — relearning material
# ---------------------------------------------------------------------------

class RelearnRequest(BaseModel):
    """Request to generate targeted relearning material."""

    session_id: str = Field(..., min_length=1, max_length=64)
    document_id: str = Field(..., min_length=1, max_length=64)
    concept_id: str = Field(..., min_length=1, max_length=64)
    language: str = Field(default="en", min_length=2, max_length=16)
    level: str = Field(default="beginner", min_length=2, max_length=32)
    learning_preference: str | None = Field(
        default=None, min_length=2, max_length=32
    )


class RelearnResponse(BaseModel):
    """Relearning material API response."""

    concept_id: str
    concept_title: str
    explanation: str
    analogy: str
    worked_example: str
    key_points: list[str] = Field(default_factory=list)
    source_references: list[SourceReferenceOut] = Field(default_factory=list)
    understanding_check: str
    previous_explanation_summary: str | None = None


# ---------------------------------------------------------------------------
# Adaptive learning — targeted quiz
# ---------------------------------------------------------------------------

class TargetedQuizRequest(BaseModel):
    """Request to generate a targeted quiz for weak concepts."""

    session_id: str = Field(..., min_length=1, max_length=64)
    document_id: str = Field(..., min_length=1, max_length=64)
    concept_ids: list[str] = Field(..., min_length=1, max_length=20)
    language: str = Field(default="en", min_length=2, max_length=16)
    level: str = Field(default="beginner", min_length=2, max_length=32)
    question_count: int | None = Field(default=None, ge=1, le=20)


# ---------------------------------------------------------------------------
# Adaptive learning — improvement tracking
# ---------------------------------------------------------------------------

class ImprovementTrackingOut(BaseModel):
    """Concept improvement tracking API response."""

    concept_id: str
    previous_accuracy: float | None = None
    latest_accuracy: float | None = None
    attempts_before: int
    attempts_after: int
    improvement_note: str
    status: Literal["improved", "declined", "unchanged", "insufficient_data"]


# ---------------------------------------------------------------------------
# Concept analysis
# ---------------------------------------------------------------------------

class ConceptPerformanceAnalysisOut(BaseModel):
    """Detailed concept performance analysis."""

    session_id: str
    document_id: str
    concept_id: str
    concept_title: str = ""
    total_attempts: int
    correct_attempts: int
    incorrect_attempts: int
    accuracy: float
    recent_attempts: int
    recent_correct: int
    recent_accuracy: float
    status: str
    most_recent_attempt_at: str | None = None


class ConceptAnalysisResponse(BaseModel):
    """Full concept analysis API response."""

    session_id: str
    document_id: str
    analyses: list[ConceptPerformanceAnalysisOut]


__all__ = [
    "LessonRequest",
    "LessonResponseOut",
    "TutorRequestSchema",
    "TutorResponseOut",
    "QuizRequest",
    "QuizPublicOut",
    "QuizAnswerSubmit",
    "QuizSubmitRequest",
    "QuizEvaluationResultOut",
    "WeakConceptsResponse",
    "RelearnRequest",
    "RelearnResponse",
    "TargetedQuizRequest",
    "ImprovementTrackingOut",
    "ConceptAnalysisResponse",
    "ConceptPerformanceAnalysisOut",
]
