"""SQLAlchemy 2.x models and repositories for quiz persistence.

This module defines AI-domain tables for quizzes, questions, attempts,
answers, and concept-level performance. N owns the shared database
engine and session lifecycle. B owns these AI-domain models and
receives an existing AsyncSession through dependency injection.

Required database setup:
- PostgreSQL (no pgvector extension needed for these tables).
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    Index,
    delete,
    func,
    select,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from ai.database import AIBase
from ai.document.models import Document


# Common technical acronyms that should stay uppercase in student-facing
# concept titles (e.g. "nrz" -> "NRZ", "osi" -> "OSI").
_ACRONYMS = {
    "nrz", "osi", "tcp", "udp", "ip", "dns", "http", "https", "lan",
    "wan", "man", "mac", "arp", "icmp", "ftp", "smtp", "gpu", "cpu",
    "ram", "rom", "sql", "dna", "rna", "atp", "ac", "dc", "led",
    "css", "html", "api", "url", "io",
}

_PLACEHOLDER_CONCEPT_RE = re.compile(r"^(topic|concept|q|question|id)_?\d+$")
_HASH_CONCEPT_RE = re.compile(r"^concept_[0-9a-f]{8}$")


def prettify_concept_id(concept_id: str | None) -> str:
    """Convert a snake_case concept id into a student-facing title.

    Examples:
        ``polar_nrz_encoding`` -> ``Polar NRZ Encoding``
        ``osi_model_layers`` -> ``OSI Model Layers``
        ``topic_0`` / ``concept_ab12cd34`` -> ``Unclassified concept``
    """
    raw = (concept_id or "").strip()
    if not raw or _PLACEHOLDER_CONCEPT_RE.match(raw) or _HASH_CONCEPT_RE.match(raw):
        return "Unclassified concept"
    words = [w for w in re.split(r"[_\- ]+", raw.lower()) if w]
    if not words:
        return "Unclassified concept"
    pretty = " ".join(
        w.upper() if w in _ACRONYMS else w.capitalize() for w in words
    )
    return pretty[:64]


class QuizBase(AIBase):
    """Declarative base for AI-domain quiz tables."""

    __abstract__ = True


class Quiz(QuizBase):
    """Stored quiz metadata.

    Each row represents one generated quiz for a session-document pair.

    The ``document_id`` and ``session_id`` columns reference the
    AI-domain ``documents`` table and N-owned ``learning_sessions`` table
    respectively. ``session_id`` references N-owned ``learning_sessions``
    and cannot have a SQLAlchemy ForeignKey because N owns that table's
    schema. ``document_id`` references the AI-owned ``documents`` table.
    """

    __tablename__ = "quizzes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    quiz_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    session_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    document_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("documents.document_id"),
        nullable=False,
        index=True,
    )
    language: Mapped[str] = mapped_column(String(16), nullable=False)
    level: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        # Session-document scoped retrieval is the most common pattern.
        Index("ix_quizzes_session_document", "session_id", "document_id"),
    )


class QuizQuestion(QuizBase):
    """Stored quiz question with options and correct answer.

    Each row represents one question within a quiz, including its
    four options, the correct option ID, explanation, and source
    references.
    """

    __tablename__ = "quiz_questions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    quiz_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("quizzes.quiz_id"),
        nullable=False,
        index=True,
    )
    question_id: Mapped[str] = mapped_column(
        String(64), nullable=False, unique=True, index=True
    )
    concept_id: Mapped[str] = mapped_column(String(64), nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[list[dict]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default="[]",
    )
    correct_option_id: Mapped[str] = mapped_column(String(64), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    difficulty: Mapped[str] = mapped_column(String(32), nullable=False)
    source_references: Mapped[list[dict]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default="[]",
    )

    __table_args__ = (
        # One question_id per quiz.
        Index(
            "ix_quiz_questions_quiz_question",
            "quiz_id",
            "question_id",
            unique=True,
        ),
        # Concept-level lookups for Phase 7 adaptive learning.
        Index("ix_quiz_questions_concept_id", "concept_id"),
    )


class QuizAttempt(QuizBase):
    """Stored quiz attempt (evaluation result summary).

    Each row represents one attempt at a quiz by a student.
    """

    __tablename__ = "quiz_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    attempt_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    quiz_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("quizzes.quiz_id"),
        nullable=False,
        index=True,
    )
    session_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    document_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("documents.document_id"),
        nullable=False,
        index=True,
    )
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        Index("ix_quiz_attempts_quiz_session", "quiz_id", "session_id"),
    )


class QuizAnswer(QuizBase):
    """Stored individual answer within an attempt.

    Each row represents one question's answer within an attempt.
    """

    __tablename__ = "quiz_answers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    attempt_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("quiz_attempts.attempt_id"),
        nullable=False,
        index=True,
    )
    question_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("quiz_questions.question_id"),
        nullable=False,
        index=True,
    )
    selected_option_id: Mapped[str] = mapped_column(String(64), nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)

    __table_args__ = (
        Index("ix_quiz_answers_attempt_question", "attempt_id", "question_id"),
    )


class ConceptPerformance(QuizBase):
    """Concept-level performance records for Phase 7 adaptive learning.

    Each row records whether a student answered correctly for a
    specific concept within a quiz attempt. This enables later
    analysis of performance by concept without implementing mastery
    scoring or weak-concept classification yet.
    """

    __tablename__ = "concept_performance"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    document_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("documents.document_id"),
        nullable=False,
        index=True,
    )
    concept_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    quiz_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("quizzes.quiz_id"),
        nullable=False,
        index=True,
    )
    attempt_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("quiz_attempts.attempt_id"),
        nullable=False,
        index=True,
    )
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        Index(
            "ix_concept_performance_session_concept",
            "session_id",
            "concept_id",
        ),
    )


class RelearningEvent(QuizBase):
    """Relearning event records for Phase 7 adaptive learning.

    Each row records when adaptive relearning material was generated
    for a specific concept. This enables tracking performance before
    and after relearning interventions.
    """

    __tablename__ = "relearning_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    event_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    session_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    document_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("documents.document_id"),
        nullable=False,
        index=True,
    )
    concept_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        Index(
            "ix_relearning_events_session_concept",
            "session_id",
            "concept_id",
        ),
    )


class QuizRepository:
    """Repository for quiz persistence and retrieval.

    Receives an existing SQLAlchemy AsyncSession through dependency
    injection. Does not create its own engine or manage its own
    transaction lifecycle.
    """

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    # ------------------------------------------------------------------
    # Document persistence
    # ------------------------------------------------------------------

    async def save_document(
        self,
        *,
        document_id: str,
        session_id: str,
        filename: str,
        file_size_bytes: int,
        file_hash: str | None = None,
        page_count: int | None = None,
        processing_status: str = "pending",
    ) -> Document:
        """Save document metadata.

        Args:
            document_id: Stable document identifier.
            session_id: Application session identifier.
            filename: Original uploaded filename.
            file_size_bytes: File size in bytes.
            file_hash: Optional SHA-256 hash for duplicate detection.
            page_count: Optional total page count from PDF extraction.
            processing_status: Processing status ('pending', 'completed', 'failed').

        Returns:
            The created Document model instance.
        """
        document = Document(
            document_id=document_id,
            session_id=session_id,
            filename=filename,
            file_size_bytes=file_size_bytes,
            file_hash=file_hash,
            page_count=page_count,
            processing_status=processing_status,
        )
        self._session.add(document)
        await self._session.flush()
        return document

    # ------------------------------------------------------------------
    # Quiz persistence
    # ------------------------------------------------------------------

    async def save_quiz(
        self,
        *,
        quiz_id: str,
        session_id: str,
        document_id: str,
        language: str,
        level: str,
    ) -> Quiz:
        """Save quiz metadata.

        Args:
            quiz_id: Stable quiz identifier.
            session_id: Application session identifier.
            document_id: Source document identifier.
            language: Quiz language code.
            level: Learner level.

        Returns:
            The created Quiz model instance.
        """
        existing = (
            await self._session.execute(
                select(Quiz).where(Quiz.quiz_id == quiz_id)
            )
        ).scalars().first()
        if existing is not None:
            return existing
        quiz = Quiz(
            quiz_id=quiz_id,
            session_id=session_id,
            document_id=document_id,
            language=language,
            level=level,
        )
        self._session.add(quiz)
        await self._session.flush()
        return quiz

    async def save_question(
        self,
        *,
        quiz_id: str,
        question_id: str,
        concept_id: str,
        question_text: str,
        options: list[dict],
        correct_option_id: str,
        explanation: str,
        difficulty: str,
        source_references: list[dict],
    ) -> QuizQuestion:
        """Save a quiz question with its options and correct answer.

        Args:
            quiz_id: ID of the parent quiz.
            question_id: Stable question identifier.
            concept_id: Concept identifier for adaptive learning.
            question_text: The question text.
            options: List of option dicts (option_id + text).
            correct_option_id: ID of the correct option.
            explanation: Explanation of the correct answer.
            difficulty: Question difficulty level.
            source_references: Validated source references.

        Returns:
            The created QuizQuestion model instance.
        """
        existing = (
            await self._session.execute(
                select(QuizQuestion).where(
                    QuizQuestion.quiz_id == quiz_id,
                    QuizQuestion.question_id == question_id,
                )
            )
        ).scalars().first()
        if existing is not None:
            return existing
        question = QuizQuestion(
            quiz_id=quiz_id,
            question_id=question_id,
            concept_id=concept_id,
            question_text=question_text,
            options=options,
            correct_option_id=correct_option_id,
            explanation=explanation,
            difficulty=difficulty,
            source_references=source_references,
        )
        self._session.add(question)
        await self._session.flush()
        return question

    # ------------------------------------------------------------------
    # Quiz retrieval
    # ------------------------------------------------------------------

    async def get_quiz(
        self,
        *,
        quiz_id: str,
        session_id: str,
        document_id: str,
    ) -> Quiz | None:
        """Retrieve a quiz by ID, scoped to session and document."""
        stmt = select(Quiz).where(
            Quiz.quiz_id == quiz_id,
            Quiz.session_id == session_id,
            Quiz.document_id == document_id,
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_quiz_questions(
        self,
        *,
        quiz_id: str,
    ) -> list[dict[str, Any]]:
        """Retrieve all questions for a quiz.

        Returns a list of dicts with question_id, correct_option_id,
        explanation, concept_id, difficulty, and source_references.
        """
        stmt = select(QuizQuestion).where(QuizQuestion.quiz_id == quiz_id)
        result = await self._session.execute(stmt)
        questions = result.scalars().all()
        return [
            {
                "question_id": q.question_id,
                "correct_option_id": q.correct_option_id,
                "explanation": q.explanation,
                "concept_id": q.concept_id,
                "difficulty": q.difficulty,
                "source_references": q.source_references or [],
            }
            for q in questions
        ]

    async def get_previous_question_texts(
        self,
        *,
        document_id: str,
    ) -> list[str]:
        """Retrieve question texts for all quizzes of a document.

        Used to exclude already-generated questions from a new quiz
        generation, so repeated generation attempts produce genuinely
        different questions.
        """
        stmt = text(
            """
            SELECT q.question_text
            FROM quiz_questions q
            JOIN quizzes z ON z.quiz_id = q.quiz_id
            WHERE z.document_id = :doc
            ORDER BY q.question_id
            """
        )
        result = await self._session.execute(stmt, {"doc": document_id})
        return [row[0] for row in result]

    async def get_quizzes_for_session_document(
        self,
        *,
        session_id: str,
        document_id: str,
    ) -> list[Quiz]:
        """Retrieve all quizzes for a session-document pair."""
        stmt = select(Quiz).where(
            Quiz.session_id == session_id,
            Quiz.document_id == document_id,
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    # ------------------------------------------------------------------
    # Attempt persistence
    # ------------------------------------------------------------------

    async def save_attempt(
        self,
        *,
        attempt_id: str,
        quiz_id: str,
        session_id: str,
        document_id: str,
        score: int,
        total_questions: int,
    ) -> QuizAttempt:
        """Save a quiz attempt (evaluation result summary)."""
        attempt = QuizAttempt(
            attempt_id=attempt_id,
            quiz_id=quiz_id,
            session_id=session_id,
            document_id=document_id,
            score=score,
            total_questions=total_questions,
        )
        self._session.add(attempt)
        await self._session.flush()
        return attempt

    async def save_answer(
        self,
        *,
        attempt_id: str,
        question_id: str,
        selected_option_id: str,
        is_correct: bool,
    ) -> QuizAnswer:
        """Save an individual answer within an attempt."""
        answer = QuizAnswer(
            attempt_id=attempt_id,
            question_id=question_id,
            selected_option_id=selected_option_id,
            is_correct=is_correct,
        )
        self._session.add(answer)
        await self._session.flush()
        return answer

    async def save_concept_performance(
        self,
        *,
        session_id: str,
        document_id: str,
        concept_id: str,
        quiz_id: str,
        attempt_id: str,
        is_correct: bool,
    ) -> ConceptPerformance:
        """Save a concept-level performance record."""
        perf = ConceptPerformance(
            session_id=session_id,
            document_id=document_id,
            concept_id=concept_id,
            quiz_id=quiz_id,
            attempt_id=attempt_id,
            is_correct=is_correct,
        )
        self._session.add(perf)
        await self._session.flush()
        return perf

    async def get_concept_performance(
        self,
        *,
        session_id: str,
        document_id: str,
        concept_id: str | None = None,
        limit: int = 5,
    ) -> list[ConceptPerformance]:
        """Retrieve concept performance records scoped by session and document.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            concept_id: Optional concept identifier to filter by.
            limit: Maximum number of records to return, ordered by
                created_at descending (most recent first).

        Returns:
            List of ConceptPerformance model instances, most recent first.
        """
        stmt = select(ConceptPerformance).where(
            ConceptPerformance.session_id == session_id,
            ConceptPerformance.document_id == document_id,
        )
        if concept_id is not None:
            stmt = stmt.where(ConceptPerformance.concept_id == concept_id)
        stmt = stmt.order_by(ConceptPerformance.created_at.desc()).limit(limit)
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def get_concept_titles(
        self,
        *,
        concept_ids: list[str],
    ) -> dict[str, str]:
        """Retrieve human-readable titles for given concept IDs.

        Queries ``quiz_questions`` for the first question text associated
        with each concept ID. This is used to display meaningful titles
        instead of raw concept IDs in UI.

        Args:
            concept_ids: List of concept identifiers.

        Returns:
            Mapping of concept_id -> question_text (title). Concepts
            with no associated questions map to the concept ID itself.
        """
        if not concept_ids:
            return {}
        # Student-facing titles are derived from the concept id itself
        # (e.g. ``polar_nrz_encoding`` -> ``Polar NRZ Encoding``).
        # Placeholder ids (``topic_0``) resolve to ``Unclassified
        # concept`` instead of a misleading numbered label.
        return {cid: prettify_concept_id(cid) for cid in concept_ids}

    # ------------------------------------------------------------------
    # Relearning event persistence
    # ------------------------------------------------------------------

    async def save_relearning_event(
        self,
        *,
        event_id: str,
        session_id: str,
        document_id: str,
        concept_id: str,
    ) -> RelearningEvent:
        """Save a relearning event when adaptive material is generated.

        Args:
            event_id: Stable event identifier.
            session_id: Application session identifier.
            document_id: Source document identifier.
            concept_id: Concept identifier for which relearning was
                generated.

        Returns:
            The created RelearningEvent model instance.
        """
        event = RelearningEvent(
            event_id=event_id,
            session_id=session_id,
            document_id=document_id,
            concept_id=concept_id,
        )
        self._session.add(event)
        await self._session.flush()
        return event

    async def get_relearning_event(
        self,
        *,
        session_id: str,
        document_id: str,
        concept_id: str,
    ) -> RelearningEvent | None:
        """Retrieve the most recent relearning event for a concept.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            concept_id: Concept identifier.

        Returns:
            The most recent RelearningEvent, or None if none exists.
        """
        stmt = select(RelearningEvent).where(
            RelearningEvent.session_id == session_id,
            RelearningEvent.document_id == document_id,
            RelearningEvent.concept_id == concept_id,
        ).order_by(RelearningEvent.created_at.desc()).limit(1)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    # ------------------------------------------------------------------
    # Table creation (migration/bootstrap support)
    # ------------------------------------------------------------------

    async def create_all(self) -> None:
        """Create all AI-domain quiz tables (for migration/bootstrap use).

        N should integrate this into their Alembic migration setup
        rather than calling this at runtime.
        """
        await self._session.run_sync(QuizBase.metadata.create_all)