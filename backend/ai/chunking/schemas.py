"""Pydantic schemas for text chunking results."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class Chunk(BaseModel):
    """A single text chunk with document and page metadata."""

    model_config = ConfigDict(frozen=True)

    chunk_id: str = Field(
        ...,
        description="Stable, deterministic chunk identifier.",
    )
    document_id: str = Field(
        ...,
        description="ID of the source document.",
    )
    chunk_index: int = Field(
        ...,
        ge=0,
        description="Zero-based index of this chunk within the document.",
    )
    page_number: int = Field(
        ...,
        ge=1,
        description="1-indexed page number where this chunk originates.",
    )
    content: str = Field(
        ...,
        description="Chunk text content.",
    )
    start_char: int = Field(
        ...,
        ge=0,
        description="Start character offset within the page text.",
    )
    end_char: int = Field(
        ...,
        ge=0,
        description="End character offset within the page text.",
    )
    metadata: dict = Field(
        default_factory=dict,
        description="Additional chunk-level metadata.",
    )


class ChunkingResult(BaseModel):
    """Result of chunking an extraction result."""

    model_config = ConfigDict(frozen=True)

    document_id: str = Field(
        ...,
        description="ID of the source document.",
    )
    filename: str = Field(
        ...,
        description="Original uploaded filename.",
    )
    chunks: list[Chunk] = Field(
        default_factory=list,
        description="Generated chunks in document order.",
    )
    total_chunks: int = Field(
        ...,
        ge=0,
        description="Total number of chunks generated.",
    )
    chunk_size: int = Field(
        ...,
        ge=1,
        description="Configured maximum chunk size in characters.",
    )
    chunk_overlap: int = Field(
        ...,
        ge=0,
        description="Configured overlap between consecutive chunks in characters.",
    )
