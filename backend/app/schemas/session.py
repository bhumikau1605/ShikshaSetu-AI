"""Pydantic request and response schemas for chat sessions."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class SessionCreate(BaseModel):
    title: str = Field(default="New Chat", min_length=1, max_length=120)
    pdf_id: str | None = None
    learner_id: str = Field(default="default", min_length=1, max_length=64)


class SessionUpdate(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)


class MessageCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=4000)
    mode: Literal["memory", "stateless"] = "memory"
    model_tier: Literal["fast", "smart"] = "fast"


class CitationOut(BaseModel):
    page: int
    section: str = ""


class PaceOut(BaseModel):
    topic_id: str
    score: float
    pace: Literal["slow", "medium", "fast"]
    attempts: int = 0
    misconceptions: list[dict[str, Any]] = Field(default_factory=list)


class MessageOut(BaseModel):
    id: int
    session_id: str
    role: str
    content: str
    citations: list[CitationOut] = Field(default_factory=list)
    created_at: str


class SessionOut(BaseModel):
    id: str
    learner_id: str
    pdf_id: str | None = None
    title: str
    message_count: int = 0
    created_at: str
    updated_at: str


class SessionDetailOut(SessionOut):
    summary_json: dict[str, Any] = Field(default_factory=dict)
    pace: PaceOut | None = None
    messages: list[MessageOut] = []


class SendMessageResponse(BaseModel):
    session_id: str
    session_title: str
    user_message: MessageOut
    assistant_message: MessageOut
    citations: list[CitationOut] = Field(default_factory=list)
    pace: PaceOut | None = None
    mode: Literal["memory", "stateless"] = "memory"
    model_tier_used: Literal["fast", "smart"] = "fast"
