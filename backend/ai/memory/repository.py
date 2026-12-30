"""SQLAlchemy 2.x models and repositories for conversation memory.

This module defines AI-domain tables for conversation messages and
rolling learning summaries. N owns the `learning_sessions` table and
the shared database engine. B owns these AI-domain models and
receives an existing AsyncSession through dependency injection.

Required database setup:
- PostgreSQL (no pgvector extension needed for these tables).
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    Index,
    delete,
    func,
    select,
    update,
)
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from ai.database import AIBase


class MemoryBase(AIBase):
    """Declarative base for AI-domain memory tables."""

    __abstract__ = True


class ConversationMessage(MemoryBase):
    """Stored conversation message.

    Each row represents one message (user or assistant) in a
    session-document conversation.

    The ``session_id`` references N-owned ``learning_sessions.session_id``.
    N owns the application session table. The ``session_id`` column is
    stored as a plain string here because N owns the ``learning_sessions``
    table definition; B owns this AI-domain table and adds the column
    as a plain identifier that N can later constrain with a foreign key
    once the shared schema is unified.
    """

    __tablename__ = "conversation_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(String(64), nullable=False)
    document_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("documents.document_id"),
        nullable=False,
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        index=True,
    )

    __table_args__ = (
        # Session-scoped retrieval is the most common query pattern.
        Index("ix_conversation_messages_session_id", "session_id"),
        Index("ix_conversation_messages_document_id", "document_id"),
        # Composite index for session+document+time retrieval.
        Index(
            "ix_conversation_messages_session_document_time",
            "session_id",
            "document_id",
            "created_at",
        ),
    )


class LearningSummary(MemoryBase):
    """Rolling learning summary for a session-document pair.

    Each row represents one summary per (session_id, document_id)
    combination.
    """

    __tablename__ = "learning_summaries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    document_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("documents.document_id"),
        nullable=False,
        index=True,
    )
    summary_text: Mapped[str] = mapped_column(Text, nullable=False)
    interaction_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        # One summary per session-document pair.
        Index(
            "ix_learning_summaries_session_document",
            "session_id",
            "document_id",
            unique=True,
        ),
    )


class MessageRepository:
    """Repository for conversation message persistence and retrieval.

    Receives an existing SQLAlchemy AsyncSession through dependency
    injection. Does not create its own engine or manage its own
    transaction lifecycle.
    """

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def add_message(
        self,
        *,
        session_id: str,
        document_id: str,
        role: str,
        content: str,
    ) -> ConversationMessage:
        """Add a new conversation message.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            role: Message role ('user' or 'assistant').
            content: Message content.

        Returns:
            The created ConversationMessage model instance.
        """
        message = ConversationMessage(
            session_id=session_id,
            document_id=document_id,
            role=role,
            content=content,
        )
        self._session.add(message)
        await self._session.flush()
        return message

    async def get_recent_messages(
        self,
        *,
        session_id: str,
        document_id: str,
        limit: int = 8,
    ) -> list[ConversationMessage]:
        """Retrieve the most recent messages for a session-document pair.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            limit: Maximum number of messages to return (default 8).

        Returns:
            List of ConversationMessage instances in chronological
            order (oldest first).
        """
        stmt = (
            select(ConversationMessage)
            .where(
                ConversationMessage.session_id == session_id,
                ConversationMessage.document_id == document_id,
            )
            .order_by(ConversationMessage.created_at.desc())
            .limit(limit)
        )
        result = await self._session.execute(stmt)
        messages = list(result.scalars().all())
        # Return in chronological order (oldest first)
        messages.reverse()
        return messages

    async def count_messages(
        self,
        *,
        session_id: str,
        document_id: str,
    ) -> int:
        """Count total messages for a session-document pair."""
        stmt = (
            select(func.count(ConversationMessage.id))
            .where(
                ConversationMessage.session_id == session_id,
                ConversationMessage.document_id == document_id,
            )
        )
        result = await self._session.execute(stmt)
        return int(result.scalar() or 0)

    async def delete_messages_for_session(
        self,
        *,
        session_id: str,
        document_id: str,
    ) -> int:
        """Delete all messages for a session-document pair.

        Returns the number of messages deleted.
        """
        stmt = delete(ConversationMessage).where(
            ConversationMessage.session_id == session_id,
            ConversationMessage.document_id == document_id,
        )
        result = await self._session.execute(stmt)
        await self._session.flush()
        return result.rowcount or 0

    async def create_all(self) -> None:
        """Create all AI-domain memory tables (for migration/bootstrap use).

        N should integrate this into their Alembic migration setup
        rather than calling this at runtime.
        """
        await self._session.run_sync(MemoryBase.metadata.create_all)


class LearningSummaryRepository:
    """Repository for learning summary persistence and retrieval.

    Receives an existing SQLAlchemy AsyncSession through dependency
    injection. Does not create its own engine or manage its own
    transaction lifecycle.
    """

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_summary(
        self,
        *,
        session_id: str,
        document_id: str,
    ) -> LearningSummary | None:
        """Retrieve the learning summary for a session-document pair.

        Returns None if no summary exists.
        """
        stmt = select(LearningSummary).where(
            LearningSummary.session_id == session_id,
            LearningSummary.document_id == document_id,
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def upsert_summary(
        self,
        *,
        session_id: str,
        document_id: str,
        summary_text: str,
        interaction_count: int,
    ) -> LearningSummary:
        """Create or update the learning summary for a session-document pair.

        Uses an upsert pattern: if a summary exists, update it;
        otherwise, create a new one.
        """
        existing = await self.get_summary(
            session_id=session_id, document_id=document_id
        )

        if existing:
            existing.summary_text = summary_text
            existing.interaction_count = interaction_count
            self._session.add(existing)
            await self._session.flush()
            return existing

        summary = LearningSummary(
            session_id=session_id,
            document_id=document_id,
            summary_text=summary_text,
            interaction_count=interaction_count,
        )
        self._session.add(summary)
        await self._session.flush()
        return summary

    async def delete_summary(
        self,
        *,
        session_id: str,
        document_id: str,
    ) -> int:
        """Delete the learning summary for a session-document pair.

        Returns the number of summaries deleted.
        """
        stmt = delete(LearningSummary).where(
            LearningSummary.session_id == session_id,
            LearningSummary.document_id == document_id,
        )
        result = await self._session.execute(stmt)
        await self._session.flush()
        return result.rowcount or 0

    async def create_all(self) -> None:
        """Create all AI-domain memory tables (for migration/bootstrap use).

        N should integrate this into their Alembic migration setup
        rather than calling this at runtime.
        """
        await self._session.run_sync(MemoryBase.metadata.create_all)