"""Pydantic v2 schemas for tutor request and response."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, field_validator


class TutorSourceReference(BaseModel):
    """A validated source reference linking to a retrieved chunk."""

    model_config = ConfigDict(frozen=True)

    chunk_id: str = Field(
        ...,
        description="Stable chunk identifier from the retrieval phase.",
    )
    page_number: int = Field(
        ...,
        ge=1,
        description="1-indexed page number where this content originates.",
    )


SUPPORTED_LANGUAGES = frozenset({"hi", "en", "kn"})
SUPPORTED_LEVELS = frozenset({"beginner", "intermediate", "advanced"})
SUPPORTED_PREFERENCES = frozenset({"text", "audio", "examples"})


class TutorRequest(BaseModel):
    """Request to the AI tutor for a contextual answer."""

    model_config = ConfigDict(frozen=True)

    session_id: str = Field(
        ...,
        description="Application session identifier.",
    )
    document_id: str = Field(
        ...,
        description="Source document identifier.",
    )
    question: str = Field(
        ...,
        description="The student's question.",
    )
    language: str = Field(
        default="en",
        description="Lesson language code (hi, en, kn).",
    )
    level: str = Field(
        default="beginner",
        description="Learner level (beginner, intermediate, advanced).",
    )
    learning_preference: str | None = Field(
        default=None,
        description="Optional learning preference (text, audio, examples).",
    )

    @field_validator("question")
    @classmethod
    def _validate_question_not_blank(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Question must not be blank")
        return v.strip()

    @field_validator("language")
    @classmethod
    def _validate_language(cls, v: str) -> str:
        code = v.strip().lower()
        if code not in SUPPORTED_LANGUAGES:
            raise ValueError(
                f"Unsupported language '{v}'. "
                f"Supported: {', '.join(sorted(SUPPORTED_LANGUAGES))}"
            )
        return code

    @field_validator("level")
    @classmethod
    def _validate_level(cls, v: str) -> str:
        code = v.strip().lower()
        if code not in SUPPORTED_LEVELS:
            raise ValueError(
                f"Unsupported level '{v}'. "
                f"Supported: {', '.join(sorted(SUPPORTED_LEVELS))}"
            )
        return code

    @field_validator("learning_preference")
    @classmethod
    def _validate_preference(cls, v: str | None) -> str | None:
        if v is None:
            return None
        code = v.strip().lower()
        if code not in SUPPORTED_PREFERENCES:
            raise ValueError(
                f"Unsupported learning preference '{v}'. "
                f"Supported: {', '.join(sorted(SUPPORTED_PREFERENCES))}"
            )
        return code


class TutorResponse(BaseModel):
    """Response from the AI tutor."""

    model_config = ConfigDict(frozen=True)

    answer: str = Field(
        ...,
        description="The tutor's answer to the student's question.",
    )
    language: str = Field(
        ...,
        description="Response language code (hi, en, kn).",
    )
    source_references: list[TutorSourceReference] = Field(
        default_factory=list,
        description="Validated source references (chunk ID + page number).",
    )
    follow_up_question: str | None = Field(
        default=None,
        description="Optional follow-up concept-check question.",
    )
    concept_check: str | None = Field(
        default=None,
        description="Optional concept-check prompt for the student.",
    )
