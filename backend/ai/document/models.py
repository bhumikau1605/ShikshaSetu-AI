"""SQLAlchemy 2.x model for document metadata.

This table is owned by the AI Backend (Team Member B). The App Backend
(Team Member N) owns the ``learning_sessions`` table and its
``session_id`` column; this table references it as a foreign key.

Required database setup:
- PostgreSQL with the pgvector extension installed:
    CREATE EXTENSION IF NOT EXISTS vector;
"""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    Index,
)
from sqlalchemy.orm import Mapped, mapped_column

from ai.database import AIBase


class Document(AIBase):
    """Stored document metadata.

    Each row represents one uploaded PDF document that has been or will
    be ingested into the AI pipeline. Document metadata is stored here
    rather than inside ``document_chunks.metadata`` so that document
    lifecycle (upload, extraction status, deletion) can be tracked
    independently of individual chunks.

    The ``session_id`` references N-owned ``learning_sessions.session_id``.
    N owns the ``learning_sessions`` table; this table only references
    it as a plain foreign key column. B cannot create a SQLAlchemy
    ``ForeignKey`` to N's table because N owns its schema definition.
    """

    __tablename__ = "documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    document_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    session_id: Mapped[str] = mapped_column(String(64), nullable=False)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    file_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    page_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    processing_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="pending",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        # Session-scoped retrieval is the most common pattern.
        Index("ix_documents_session_id", "session_id"),
        # File hash lookup for duplicate detection.
        Index("ix_documents_file_hash", "file_hash"),
    )