"""Pydantic v2 schemas for adaptive learning (Phase 7).

Defines structured contracts for:

- Concept performance analysis (weak concept detection).
- Adaptive relearning explanation generation.
- Targeted quiz generation for weak concepts.
- Improvement tracking before and after relearning.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


# ---------------------------------------------------------------------------
# Concept performance analysis
# ---------------------------------------------------------------------------


class ConceptPerformanceRecord(BaseModel):
    """A single concept performance record from the database."""

    model_config = ConfigDict(frozen=True)

    attempt_id: str = Field(
        ...,
        description="ID of the quiz attempt this record belongs to.",
    )
    concept_id: str = Field(
        ...,
        description="Concept identifier.",
    )
    is_correct: bool = Field(
        ...,
        description="Whether the answer was correct.",
    )
    created_at: str = Field(
        ...,
        description="ISO-8601 timestamp when the record was created.",
    )


class ConceptPerformanceAnalysis(BaseModel):
    """Analysis of a student's performance on a single concept."""

    model_config = ConfigDict(frozen=True)

    session_id: str = Field(
        ...,
        description="Application session identifier.",
    )
    document_id: str = Field(
        ...,
        description="Source document identifier.",
    )
    concept_id: str = Field(
        ...,
        description="Concept identifier.",
    )
    concept_title: str = Field(
        default="",
        description="Human-readable, student-facing concept title.",
    )
    total_attempts: int = Field(
        ...,
        ge=0,
        description="Total number of attempts on this concept.",
    )
    correct_attempts: int = Field(
        ...,
        ge=0,
        description="Number of correct attempts.",
    )
    incorrect_attempts: int = Field(
        ...,
        ge=0,
        description="Number of incorrect attempts.",
    )
    accuracy: float = Field(
        ...,
        ge=0.0,
        le=100.0,
        description="Overall accuracy percentage (0-100).",
    )
    recent_attempts: int = Field(
        ...,
        ge=0,
        description="Number of attempts in the recent window.",
    )
    recent_correct: int = Field(
        ...,
        ge=0,
        description="Number of correct attempts in the recent window.",
    )
    recent_accuracy: float = Field(
        ...,
        ge=0.0,
        le=100.0,
        description="Recent accuracy percentage (0-100).",
    )
    status: str = Field(
        ...,
        description="Classification: insufficient_data, needs_revision, satisfactory.",
    )
    most_recent_attempt_at: str | None = Field(
        default=None,
        description="ISO-8601 timestamp of the most recent attempt.",
    )


class WeakConcept(BaseModel):
    """A concept identified as needing revision."""

    model_config = ConfigDict(frozen=True)

    concept_id: str = Field(
        ...,
        description="Concept identifier.",
    )
    concept_title: str = Field(
        ...,
        description="Human-readable concept title.",
    )
    status: str = Field(
        ...,
        description="Classification status (needs_revision).",
    )
    recent_accuracy: float = Field(
        ...,
        ge=0.0,
        le=100.0,
        description="Recent quiz accuracy percentage (0 if no quiz attempts).",
    )
    total_attempts: int = Field(
        ...,
        ge=0,
        description="Total number of quiz attempts.",
    )
    priority: int = Field(
        ...,
        ge=1,
        description="Revision priority (1 = highest).",
    )
    tutor_signals: int = Field(
        default=0,
        ge=0,
        description="Number of tutor conversation confusion signals for this concept.",
    )
    evidence: list[str] = Field(
        default_factory=list,
        description="Human-readable evidence supporting the recommendation.",
    )
    confidence: str = Field(
        default="medium",
        description="Confidence of the weak-concept classification (low/medium/high).",
    )


# ---------------------------------------------------------------------------
# Adaptive explanation / relearning
# ---------------------------------------------------------------------------


class RelearningMaterial(BaseModel):
    """Structured relearning material for a weak concept."""

    model_config = ConfigDict(frozen=True)

    concept_id: str = Field(
        ...,
        description="Concept identifier.",
    )
    concept_title: str = Field(
        ...,
        description="Human-readable concept title.",
    )
    explanation: str = Field(
        ...,
        description="Alternative explanation using a different approach.",
    )
    analogy: str = Field(
        ...,
        description="Alternative analogy to aid understanding.",
    )
    worked_example: str = Field(
        ...,
        description="Worked example illustrating the concept.",
    )
    key_points: list[str] = Field(
        default_factory=list,
        description="Key takeaway points.",
    )
    source_references: list[dict] = Field(
        default_factory=list,
        description="Validated source references (chunk_id + page_number).",
    )
    understanding_check: str = Field(
        ...,
        description="Short concept-check question for the student.",
    )
    previous_explanation_summary: str | None = Field(
        default=None,
        description="Summary of the previous explanation that was ineffective.",
    )
