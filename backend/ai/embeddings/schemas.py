"""Pydantic schemas for embedding results."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class EmbeddingResult(BaseModel):
    """Result of embedding a single text."""

    model_config = ConfigDict(frozen=True)

    text: str = Field(..., description="The input text that was embedded.")
    embedding: list[float] = Field(
        ...,
        description="The embedding vector.",
    )
    dimension: int = Field(
        ...,
        ge=1,
        description="Embedding vector dimension.",
    )
    model_id: str = Field(..., description="Embedding model identifier.")
    prefix: str = Field(
        ...,
        description="E5 prefix applied ('passage:' or 'query:').",
    )
