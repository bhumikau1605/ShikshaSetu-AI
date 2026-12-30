"""SQLAlchemy 2.x model for document chunks with pgvector embeddings.

This table is owned by the AI Backend (Team Member B). The App Backend
(Team Member N) integrates it into the shared database runtime and
provides the SQLAlchemy session through dependency injection.

Required database setup:
- PostgreSQL with the pgvector extension installed:
    CREATE EXTENSION IF NOT EXISTS vector;
- The vector column uses type ``vector(384)`` matching e5-small.
"""

from __future__ import annotations

from datetime import datetime, timezone

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    Index,
)
from sqlalchemy.orm import Mapped, mapped_column

from ai.database import AIBase


class DocumentChunk(AIBase):
    """Stored document chunk with its embedding vector.

    Each row represents one text chunk from a document, with its
    384-dimensional embedding for semantic retrieval.

    The ``document_id`` foreign key references ``documents.document_id``,
    which is owned by the AI Backend.
    """

    __tablename__ = "document_chunks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    chunk_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    document_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("documents.document_id"),
        nullable=False,
    )
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    page_number: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(Vector(384), nullable=False)
    chunk_metadata: Mapped[dict] = mapped_column(
        "metadata",
        JSON,
        nullable=False,
        default=dict,
        server_default="{}",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        # Document-scoped retrieval is the most common query pattern.
        Index("ix_document_chunks_document_id", "document_id"),
        # Ensure chunk_id uniqueness within a document.
        Index(
            "ix_document_chunks_document_id_chunk_id",
            "document_id",
            "chunk_id",
            unique=True,
        ),
        # pgvector index for cosine similarity search.
        Index(
            "ix_document_chunks_embedding_cosine",
            "embedding",
            postgresql_using="hnsw",
            postgresql_with={"m": 16, "ef_construction": 64},
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )
