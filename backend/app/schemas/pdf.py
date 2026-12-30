"""Pydantic request schemas for PDF endpoints."""

from __future__ import annotations

from pydantic import BaseModel, Field


class ExplainRequest(BaseModel):
    selected_text: str = Field(..., min_length=1, max_length=1000)
    page_num: int | None = Field(default=None, ge=1)
    lang: str = Field(default="hinglish", min_length=2, max_length=32)
    reading_level: str = Field(default="simple", min_length=2, max_length=32)
