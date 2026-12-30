"""Pydantic v2 schemas for quiz generation and evaluation.

This module defines clearly separated internal and public quiz
representations:

- **Internal** (`QuizInternal`, `QuizQuestionInternal`): Contains correct
  option IDs, explanations, concept IDs, and source references. Never
  exposed to the frontend.
- **Public** (`QuizPublic`, `QuizQuestionPublic`): Contains only what the
  student needs to take the quiz — question text, options, difficulty,
  language. Correct answers are omitted.

Serialising a public quiz response cannot expose the answer key.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


# ---------------------------------------------------------------------------
# Option schemas
# ---------------------------------------------------------------------------


class QuizOptionInternal(BaseModel):
    """Internal option representation including whether it is correct."""

    model_config = ConfigDict(frozen=True)

    option_id: str = Field(
        ...,
        description="Stable option identifier.",
    )
    text: str = Field(
        ...,
        description="Option text.",
    )
    is_correct: bool = Field(
        ...,
        description="Whether this option is the correct answer.",
    )


class QuizOptionPublic(BaseModel):
    """Public option representation without correctness information."""

    model_config = ConfigDict(frozen=True)

    option_id: str = Field(
        ...,
        description="Stable option identifier.",
    )
    text: str = Field(
        ...,
        description="Option text.",
    )


# ---------------------------------------------------------------------------
# Question schemas
# ---------------------------------------------------------------------------


class QuizQuestionInternal(BaseModel):
    """Internal question representation with correct answer info."""

    model_config = ConfigDict(frozen=True)

    question_id: str = Field(
        ...,
        description="Stable question identifier.",
    )
    concept_id: str = Field(
        ...,
        description="Concept identifier for adaptive learning (Phase 7).",
    )
    question: str = Field(
        ...,
        description="Question text.",
    )
    options: list[QuizOptionInternal] = Field(
        ...,
        min_length=4,
        max_length=4,
        description="Exactly four options.",
    )
    correct_option_id: str = Field(
        ...,
        description="ID of the correct option.",
    )
    explanation: str = Field(
        ...,
        description="Explanation of the correct answer.",
    )
    difficulty: str = Field(
        ...,
        description="Question difficulty (beginner, intermediate, advanced).",
    )
    source_references: list[dict] = Field(
        default_factory=list,
        description="Validated source references (chunk_id + page_number).",
    )


class QuizQuestionPublic(BaseModel):
    """Public question representation without correctness information."""

    model_config = ConfigDict(frozen=True)

    question_id: str = Field(
        ...,
        description="Stable question identifier.",
    )
    question: str = Field(
        ...,
        description="Question text.",
    )
    options: list[QuizOptionPublic] = Field(
        ...,
        min_length=4,
        max_length=4,
        description="Exactly four options.",
    )
    difficulty: str = Field(
        ...,
        description="Question difficulty (beginner, intermediate, advanced).",
    )

    @classmethod
    def from_internal(cls, internal: QuizQuestionInternal) -> "QuizQuestionPublic":
        """Create a public question from an internal question.

        Correctness information is deliberately omitted.
        """
        return cls(
            question_id=internal.question_id,
            question=internal.question,
            options=[
                QuizOptionPublic(option_id=o.option_id, text=o.text)
                for o in internal.options
            ],
            difficulty=internal.difficulty,
        )


# ---------------------------------------------------------------------------
# Quiz schemas
# ---------------------------------------------------------------------------


class QuizInternal(BaseModel):
    """Internal quiz representation with answer key.

    Must never be exposed to the frontend.
    """

    model_config = ConfigDict(frozen=True)

    quiz_id: str = Field(
        ...,
        description="Stable quiz identifier.",
    )
    session_id: str = Field(
        ...,
        description="Application session identifier.",
    )
    document_id: str = Field(
        ...,
        description="Source document identifier.",
    )
    language: str = Field(
        ...,
        description="Quiz language code (hi, en, kn).",
    )
    level: str = Field(
        ...,
        description="Learner level (beginner, intermediate, advanced).",
    )
    questions: list[QuizQuestionInternal] = Field(
        ...,
        description="Generated questions with correct answers.",
    )
    created_at: str = Field(
        ...,
        description="ISO-8601 timestamp when the quiz was generated.",
    )


class QuizPublic(BaseModel):
    """Public quiz representation without answer key.

    Safe to expose to the frontend — contains no correct option IDs,
    explanations, or hidden scoring metadata.
    """

    model_config = ConfigDict(frozen=True)

    quiz_id: str = Field(
        ...,
        description="Stable quiz identifier.",
    )
    session_id: str = Field(
        ...,
        description="Application session identifier.",
    )
    document_id: str = Field(
        ...,
        description="Source document identifier.",
    )
    language: str = Field(
        ...,
        description="Quiz language code (hi, en, kn).",
    )
    level: str = Field(
        ...,
        description="Learner level (beginner, intermediate, advanced).",
    )
    questions: list[QuizQuestionPublic] = Field(
        ...,
        description="Questions without correctness information.",
    )

    @classmethod
    def from_internal(cls, internal: QuizInternal) -> "QuizPublic":
        """Create a public quiz from an internal quiz.

        Correct option IDs, explanations, and scoring metadata are
        deliberately omitted.
        """
        return cls(
            quiz_id=internal.quiz_id,
            session_id=internal.session_id,
            document_id=internal.document_id,
            language=internal.language,
            level=internal.level,
            questions=[
                QuizQuestionPublic.from_internal(q)
                for q in internal.questions
            ],
        )


# ---------------------------------------------------------------------------
# Evaluation schemas
# ---------------------------------------------------------------------------


class QuizAnswerSubmit(BaseModel):
    """A single submitted answer."""

    model_config = ConfigDict(frozen=True)

    question_id: str = Field(
        ...,
        description="ID of the question being answered.",
    )
    selected_option_id: str = Field(
        ...,
        description="ID of the selected option.",
    )


class QuizSubmission(BaseModel):
    """A complete quiz submission."""

    model_config = ConfigDict(frozen=True)

    quiz_id: str = Field(
        ...,
        description="ID of the quiz being submitted.",
    )
    session_id: str = Field(
        ...,
        description="Application session identifier.",
    )
    document_id: str = Field(
        ...,
        description="Source document identifier.",
    )
    answers: list[QuizAnswerSubmit] = Field(
        ...,
        description="Submitted answers.",
    )


class QuizQuestionResult(BaseModel):
    """Result for a single evaluated question."""

    model_config = ConfigDict(frozen=True)

    question_id: str = Field(
        ...,
        description="ID of the question.",
    )
    is_correct: bool = Field(
        ...,
        description="Whether the submitted answer was correct.",
    )
    correct_option_id: str = Field(
        ...,
        description="The correct option ID (revealed after submission).",
    )
    explanation: str = Field(
        ...,
        description="Explanation of the correct answer.",
    )
    concept_id: str = Field(
        ...,
        description="Concept identifier for the question.",
    )
    selected_option_id: str = Field(
        ...,
        description="The option ID the student selected.",
    )
    source_references: list[dict] = Field(
        default_factory=list,
        description="Source references for this question.",
    )


class QuizEvaluationResult(BaseModel):
    """Complete quiz evaluation result."""

    model_config = ConfigDict(frozen=True)

    attempt_id: str = Field(
        ...,
        description="Stable attempt identifier.",
    )
    quiz_id: str = Field(
        ...,
        description="ID of the evaluated quiz.",
    )
    session_id: str = Field(
        ...,
        description="Application session identifier.",
    )
    document_id: str = Field(
        ...,
        description="Source document identifier.",
    )
    score: int = Field(
        ...,
        ge=0,
        description="Number of correct answers.",
    )
    total_questions: int = Field(
        ...,
        ge=1,
        description="Total number of questions in the quiz.",
    )
    percentage: float = Field(
        ...,
        ge=0.0,
        le=100.0,
        description="Percentage score (0-100).",
    )
    question_results: list[QuizQuestionResult] = Field(
        ...,
        description="Per-question evaluation results.",
    )
    incorrect_concept_ids: list[str] = Field(
        default_factory=list,
        description="Concept IDs for incorrectly answered questions.",
    )
    created_at: str = Field(
        ...,
        description="ISO-8601 timestamp when the evaluation was performed.",
    )
