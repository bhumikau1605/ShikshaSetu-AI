"""Application (non-AI) SQLAlchemy models for the ShikshaSetu backend.

These models convert the original 13-table SQLite schema
(``app/db.py`` ``SCHEMA_SQL``) into PostgreSQL-compatible SQLAlchemy 2.x
models registered on the shared ``Base`` metadata.

SQLite-specific constructs are translated as follows:
- ``TEXT`` primary keys (UUID hex) -> ``String(64)``
- ``INTEGER PRIMARY KEY AUTOINCREMENT`` -> ``Integer`` with autoincrement
- ``REAL`` -> ``Float``
- ``BLOB`` (embedding bytes) -> ``LargeBinary``
- ``datetime('now')`` -> ``func.now()`` with ``DateTime(timezone=True)``
- FTS5 virtual table -> ``TSVECTOR`` column with GIN index
- ``CHECK(role IN (...))`` -> SQLAlchemy ``CheckConstraint``
"""

from __future__ import annotations

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import TSVECTOR
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class Learner(Base):
    """Learner profile and accessibility preferences."""

    __tablename__ = "learners"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False, default="Learner")
    lang: Mapped[str] = mapped_column(String, nullable=False, default="hi")
    script: Mapped[str] = mapped_column(
        String, nullable=False, default="devanagari"
    )
    reading_level: Mapped[str] = mapped_column(
        String, nullable=False, default="simple"
    )
    tts_friendly: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    short_sentences: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    no_jargon: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    goal: Mapped[str] = mapped_column(String, nullable=False, default="")
    created_at: Mapped[str] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[str] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class Pdf(Base):
    """Uploaded PDF document metadata."""

    __tablename__ = "pdfs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    learner_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("learners.id", ondelete="CASCADE"),
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String, nullable=False)
    filename: Mapped[str] = mapped_column(String, nullable=False)
    file_path: Mapped[str] = mapped_column(String, nullable=False)
    page_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    source_lang: Mapped[str] = mapped_column(String, nullable=False, default="en")
    summary: Mapped[str] = mapped_column(String, nullable=False, default="")
    created_at: Mapped[str] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class PdfPage(Base):
    """Extracted text per PDF page."""

    __tablename__ = "pdf_pages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    pdf_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("pdfs.id", ondelete="CASCADE"),
        nullable=False,
    )
    page_num: Mapped[int] = mapped_column(Integer, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)

    __table_args__ = (
        UniqueConstraint("pdf_id", "page_num", name="uq_pdf_pages_pdf_id_page_num"),
        Index("idx_pdf_pages_pdf_id", "pdf_id"),
    )


class Chunk(Base):
    """RAG chunk extracted from a PDF page."""

    __tablename__ = "chunks"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    pdf_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("pdfs.id", ondelete="CASCADE"),
        nullable=False,
    )
    page_num: Mapped[int] = mapped_column(Integer, nullable=False)
    section: Mapped[str] = mapped_column(String, nullable=False, default="")
    topic_id: Mapped[str] = mapped_column(String, nullable=False, default="")
    text: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)

    __table_args__ = (
        Index("idx_chunks_pdf_page", "pdf_id", "page_num"),
        Index("idx_chunks_pdf_id", "pdf_id"),
    )


class ChunkFts(Base):
    """PostgreSQL full-text search index for RAG chunks (replaces SQLite FTS5)."""

    __tablename__ = "chunks_fts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    chunk_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    search_vector: Mapped[str] = mapped_column(TSVECTOR, nullable=False)

    __table_args__ = (
        Index(
            "idx_chunks_fts_search_vector",
            "search_vector",
            postgresql_using="gin",
        ),
    )


class LessonStep(Base):
    """Structured lesson outline step per PDF."""

    __tablename__ = "lesson_steps"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    pdf_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("pdfs.id", ondelete="CASCADE"),
        nullable=False,
    )
    step_order: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String, nullable=False)
    start_page: Mapped[int] = mapped_column(Integer, nullable=False)
    end_page: Mapped[int] = mapped_column(Integer, nullable=False)
    summary: Mapped[str] = mapped_column(String, nullable=False, default="")

    __table_args__ = (
        UniqueConstraint(
            "pdf_id", "step_order", name="uq_lesson_steps_pdf_id_step_order"
        ),
    )


class PageTransform(Base):
    """Cached full-page simplify/translate output."""

    __tablename__ = "page_transforms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    pdf_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("pdfs.id", ondelete="CASCADE"),
        nullable=False,
    )
    page_num: Mapped[int] = mapped_column(Integer, nullable=False)
    lang: Mapped[str] = mapped_column(String, nullable=False)
    reading_level: Mapped[str] = mapped_column(String, nullable=False)
    transformed_text: Mapped[str] = mapped_column(Text, nullable=False)
    speak_text: Mapped[str] = mapped_column(String, nullable=False, default="")
    created_at: Mapped[str] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "pdf_id",
            "page_num",
            "lang",
            "reading_level",
            name="uq_page_transforms_pdf_page_lang_level",
        ),
    )


class ExplainCache(Base):
    """Cached select-to-explain lookups."""

    __tablename__ = "explain_cache"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    pdf_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("pdfs.id", ondelete="CASCADE"),
        nullable=False,
    )
    selected_text: Mapped[str] = mapped_column(Text, nullable=False)
    lang: Mapped[str] = mapped_column(String, nullable=False)
    reading_level: Mapped[str] = mapped_column(String, nullable=False)
    result_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    created_at: Mapped[str] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "pdf_id",
            "selected_text",
            "lang",
            "reading_level",
            name="uq_explain_cache_pdf_selected_lang_level",
        ),
    )


class Session(Base):
    """Multi-session chat — canonical session table.

    The ``id`` is a String(64) UUID hex value, compatible with the AI
    module's ``String(64)`` ``session_id`` fields. This table is the
    single source of truth for application sessions; no second session
    table is created.
    """

    __tablename__ = "sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    learner_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("learners.id", ondelete="CASCADE"),
        nullable=False,
    )
    pdf_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("pdfs.id", ondelete="CASCADE"), nullable=True
    )
    title: Mapped[str] = mapped_column(
        String, nullable=False, default="New Study Session"
    )
    current_step: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    summary_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    created_at: Mapped[str] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[str] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class Message(Base):
    """Chat message within a session."""

    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    speak_text: Mapped[str] = mapped_column(String, nullable=False, default="")
    citations_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    move: Mapped[str] = mapped_column(String, nullable=False, default="")
    summarized: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[str] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        CheckConstraint(
            "role IN ('user', 'assistant')", name="chk_messages_role"
        ),
        Index("idx_messages_session", "session_id", "id"),
    )


class Mastery(Base):
    """Per-topic adaptive mastery and pace."""

    __tablename__ = "mastery"

    learner_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("learners.id", ondelete="CASCADE"),
        nullable=False,
        primary_key=True,
    )
    topic_id: Mapped[str] = mapped_column(String(64), nullable=False, primary_key=True)
    score: Mapped[float] = mapped_column(Float, nullable=False, default=0.2)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    hints_avg: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    misconceptions_json: Mapped[str] = mapped_column(
        Text, nullable=False, default="[]"
    )
    last_seen: Mapped[str | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class Event(Base):
    """Append-only learning event log."""

    __tablename__ = "events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    learner_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("learners.id", ondelete="CASCADE"),
        nullable=False,
    )
    session_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    topic_id: Mapped[str] = mapped_column(String, nullable=False, default="")
    event_type: Mapped[str] = mapped_column(String, nullable=False)
    is_correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    hints_used: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    misconception_id: Mapped[str | None] = mapped_column(String, nullable=True)
    meta_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    created_at: Mapped[str] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        Index("idx_events_learner_session", "learner_id", "session_id", "id"),
    )


class Card(Base):
    """Spaced-repetition review card (FSRS state)."""

    __tablename__ = "cards"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    learner_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("learners.id", ondelete="CASCADE"),
        nullable=False,
    )
    pdf_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("pdfs.id", ondelete="CASCADE"), nullable=True
    )
    topic_id: Mapped[str] = mapped_column(String, nullable=False)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    answer: Mapped[str] = mapped_column(Text, nullable=False)
    fsrs_state_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    due_at: Mapped[str] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    created_at: Mapped[str] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        Index("idx_cards_due", "learner_id", "due_at"),
    )


__all__ = [
    "Learner",
    "Pdf",
    "PdfPage",
    "Chunk",
    "ChunkFts",
    "LessonStep",
    "PageTransform",
    "ExplainCache",
    "Session",
    "Message",
    "Mastery",
    "Event",
    "Card",
]
