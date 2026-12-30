"""Pydantic-compatible schemas for vector store operations."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class EmbeddedChunk(BaseModel):
    """A chunk with its embedding, ready for vector storage."""

    model_config = ConfigDict(frozen=True)

    chunk_id: str = Field(..., description="Stable chunk identifier.")
    document_id: str = Field(..., description="Source document ID.")
    chunk_index: int = Field(..., ge=0, description="Chunk index within document.")
    page_number: int = Field(..., ge=1, description="1-indexed page number.")
    content: str = Field(..., description="Chunk text content.")
    embedding: list[float] = Field(
        ...,
        description="Embedding vector (384-dimensional for e5-small).",
    )
    metadata: dict = Field(
        default_factory=dict,
        description="Additional chunk metadata.",
    )


class RetrievedChunk(BaseModel):
    """A chunk returned from vector similarity search."""

    model_config = ConfigDict(frozen=True)

    chunk_id: str = Field(..., description="Chunk identifier.")
    document_id: str = Field(..., description="Source document ID.")
    chunk_index: int = Field(..., ge=0, description="Chunk index within document.")
    page_number: int = Field(..., ge=1, description="1-indexed page number.")
    content: str = Field(..., description="Chunk text content.")
    similarity: float = Field(
        ...,
        description="Cosine similarity score (higher = more similar).",
    )
    metadata: dict = Field(
        default_factory=dict,
        description="Additional chunk metadata.",
    )


class IndexingResult(BaseModel):
    """Result of indexing a document's chunks."""

    model_config = ConfigDict(frozen=True)

    document_id: str = Field(..., description="Indexed document ID.")
    chunks_indexed: int = Field(..., ge=0, description="Number of chunks stored.")
    embedding_model: str = Field(..., description="Embedding model identifier.")
    embedding_dimension: int = Field(
        ...,
        ge=0,
        description="Embedding vector dimension (0 if no chunks indexed).",
    )
    replaced: bool = Field(
        default=False,
        description="Whether existing chunks for this document were replaced.",
    )
