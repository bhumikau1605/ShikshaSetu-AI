"""Shared SQLAlchemy declarative base for AI-domain tables.

All AI-owned tables inherit from this single base so that foreign key
constraints work across AI-domain tables and N can integrate all AI
migration revisions into the shared Alembic setup.
"""

from sqlalchemy.orm import DeclarativeBase


class AIBase(DeclarativeBase):
    """Declarative base for all AI-domain tables.

    All AI-owned tables (document_chunks, conversation_messages,
    learning_summaries, quizzes, quiz_questions, quiz_attempts,
    quiz_answers, concept_performance, relearning_events, documents)
    inherit from this base so that foreign key constraints work across
    the AI domain and N can integrate all AI migration revisions into
    the shared Alembic setup.
    """

    pass
