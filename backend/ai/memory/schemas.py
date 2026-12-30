"""Pydantic v2 schemas for conversation memory."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class Message(BaseModel):
    """A conversation message (user or assistant)."""

    model_config = ConfigDict(frozen=True)

    role: str = Field(
        ...,
        description="Message role: 'user' or 'assistant'.",
    )
    content: str = Field(
        ...,
        description="Message content.",
    )
    created_at: str | None = Field(
        default=None,
        description="ISO-8601 timestamp when the message was created.",
    )


class MessageCreate(BaseModel):
    """Input for creating a new message."""

    model_config = ConfigDict(frozen=True)

    session_id: str = Field(
        ...,
        description="Application session identifier.",
    )
    document_id: str = Field(
        ...,
        description="Source document identifier.",
    )
    role: str = Field(
        ...,
        description="Message role: 'user' or 'assistant'.",
    )
    content: str = Field(
        ...,
        min_length=1,
        description="Message content.",
    )


class MessageSummary(BaseModel):
    """Summary info for a message returned from the repository."""

    model_config = ConfigDict(frozen=True)

    id: int
    session_id: str
    document_id: str
    role: str
    content: str
    created_at: str


class LearningSummary(BaseModel):
    """Rolling learning summary for a session-document pair."""

    model_config = ConfigDict(frozen=True)

    session_id: str = Field(
        ...,
        description="Application session identifier.",
    )
    document_id: str = Field(
        ...,
        description="Source document identifier.",
    )
    summary_text: str = Field(
        ...,
        description="Summary text.",
    )
    interaction_count: int = Field(
        default=0,
        ge=0,
        description="Number of interactions summarized.",
    )
    updated_at: str | None = Field(
        default=None,
        description="ISO-8601 timestamp when the summary was last updated.",
    )


class LearningSummaryUpdate(BaseModel):
    """Input for updating a learning summary."""

    model_config = ConfigDict(frozen=True)

    session_id: str
    document_id: str
    summary_text: str
    interaction_count: int
