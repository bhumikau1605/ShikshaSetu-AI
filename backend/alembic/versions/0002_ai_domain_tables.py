"""0002_ai_domain_tables

Revision ID: 0002_ai_domain_tables
Revises: 0001_initial_app_schema
Create Date: 2026-12-29 14:00:00.000000

"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0002_ai_domain_tables"
down_revision: Union[str, None] = "0001_initial_app_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Ensure pgvector extension is available (idempotent).
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    # --- documents ---
    op.create_table(
        "documents",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("document_id", sa.String(64), nullable=False),
        sa.Column("session_id", sa.String(64), nullable=False),
        sa.Column("filename", sa.String(255), nullable=False),
        sa.Column("file_size_bytes", sa.Integer(), nullable=False),
        sa.Column("file_hash", sa.String(64), nullable=True),
        sa.Column("page_count", sa.Integer(), nullable=True),
        sa.Column(
            "processing_status",
            sa.String(32),
            nullable=False,
            server_default="pending",
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id", name="documents_pkey"),
    )
    op.create_index(
        "ix_documents_document_id", "documents", ["document_id"], unique=True
    )
    op.create_index("ix_documents_session_id", "documents", ["session_id"], unique=False)
    op.create_index(
        "ix_documents_file_hash", "documents", ["file_hash"], unique=False
    )

    # --- document_chunks (pgvector) ---
    op.create_table(
        "document_chunks",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("chunk_id", sa.String(64), nullable=False),
        sa.Column("document_id", sa.String(64), nullable=False),
        sa.Column("chunk_index", sa.Integer(), nullable=False),
        sa.Column("page_number", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("embedding", Vector(384), nullable=False),
        sa.Column(
            "metadata",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="{}",
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.document_id"],
            name="document_chunks_document_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="document_chunks_pkey"),
    )
    op.create_index(
        "ix_document_chunks_chunk_id",
        "document_chunks",
        ["chunk_id"],
        unique=False,
    )
    op.create_index(
        "ix_document_chunks_document_id",
        "document_chunks",
        ["document_id"],
        unique=False,
    )
    op.create_index(
        "ix_document_chunks_document_id_chunk_id",
        "document_chunks",
        ["document_id", "chunk_id"],
        unique=True,
    )
    op.create_index(
        "ix_document_chunks_embedding_cosine",
        "document_chunks",
        ["embedding"],
        unique=False,
        postgresql_using="hnsw",
        postgresql_with={"m": 16, "ef_construction": 64},
        postgresql_ops={"embedding": "vector_cosine_ops"},
    )

    # --- conversation_messages ---
    op.create_table(
        "conversation_messages",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("session_id", sa.String(64), nullable=False),
        sa.Column("document_id", sa.String(64), nullable=False),
        sa.Column("role", sa.String(16), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.document_id"],
            name="conversation_messages_document_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="conversation_messages_pkey"),
    )
    op.create_index(
        "ix_conversation_messages_session_id",
        "conversation_messages",
        ["session_id"],
        unique=False,
    )
    op.create_index(
        "ix_conversation_messages_document_id",
        "conversation_messages",
        ["document_id"],
        unique=False,
    )
    op.create_index(
        "ix_conversation_messages_session_document_time",
        "conversation_messages",
        ["session_id", "document_id", "created_at"],
        unique=False,
    )

    # --- learning_summaries ---
    op.create_table(
        "learning_summaries",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("session_id", sa.String(64), nullable=False),
        sa.Column("document_id", sa.String(64), nullable=False),
        sa.Column("summary_text", sa.Text(), nullable=False),
        sa.Column(
            "interaction_count", sa.Integer(), nullable=False, server_default="0"
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.document_id"],
            name="learning_summaries_document_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="learning_summaries_pkey"),
    )
    op.create_index(
        "ix_learning_summaries_session_id",
        "learning_summaries",
        ["session_id"],
        unique=False,
    )
    op.create_index(
        "ix_learning_summaries_document_id",
        "learning_summaries",
        ["document_id"],
        unique=False,
    )
    op.create_index(
        "ix_learning_summaries_session_document",
        "learning_summaries",
        ["session_id", "document_id"],
        unique=True,
    )

    # --- quizzes ---
    op.create_table(
        "quizzes",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("quiz_id", sa.String(64), nullable=False),
        sa.Column("session_id", sa.String(64), nullable=False),
        sa.Column("document_id", sa.String(64), nullable=False),
        sa.Column("language", sa.String(16), nullable=False),
        sa.Column("level", sa.String(32), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.document_id"],
            name="quizzes_document_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="quizzes_pkey"),
    )
    op.create_index("ix_quizzes_quiz_id", "quizzes", ["quiz_id"], unique=True)
    op.create_index("ix_quizzes_session_id", "quizzes", ["session_id"], unique=False)
    op.create_index(
        "ix_quizzes_document_id", "quizzes", ["document_id"], unique=False
    )
    op.create_index(
        "ix_quizzes_session_document",
        "quizzes",
        ["session_id", "document_id"],
        unique=False,
    )

    # --- quiz_questions ---
    op.create_table(
        "quiz_questions",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("quiz_id", sa.String(64), nullable=False),
        sa.Column("question_id", sa.String(64), nullable=False),
        sa.Column("concept_id", sa.String(64), nullable=False),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column(
            "options",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column("correct_option_id", sa.String(64), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("difficulty", sa.String(32), nullable=False),
        sa.Column(
            "source_references",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.ForeignKeyConstraint(
            ["quiz_id"],
            ["quizzes.quiz_id"],
            name="quiz_questions_quiz_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="quiz_questions_pkey"),
    )
    op.create_index(
        "ix_quiz_questions_question_id", "quiz_questions", ["question_id"], unique=True
    )
    op.create_index(
        "ix_quiz_questions_quiz_id", "quiz_questions", ["quiz_id"], unique=False
    )
    op.create_index(
        "ix_quiz_questions_quiz_question",
        "quiz_questions",
        ["quiz_id", "question_id"],
        unique=True,
    )
    op.create_index(
        "ix_quiz_questions_concept_id",
        "quiz_questions",
        ["concept_id"],
        unique=False,
    )

    # --- quiz_attempts ---
    op.create_table(
        "quiz_attempts",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("attempt_id", sa.String(64), nullable=False),
        sa.Column("quiz_id", sa.String(64), nullable=False),
        sa.Column("session_id", sa.String(64), nullable=False),
        sa.Column("document_id", sa.String(64), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("total_questions", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(
            ["quiz_id"],
            ["quizzes.quiz_id"],
            name="quiz_attempts_quiz_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.document_id"],
            name="quiz_attempts_document_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="quiz_attempts_pkey"),
    )
    op.create_index(
        "ix_quiz_attempts_attempt_id", "quiz_attempts", ["attempt_id"], unique=True
    )
    op.create_index(
        "ix_quiz_attempts_quiz_id", "quiz_attempts", ["quiz_id"], unique=False
    )
    op.create_index(
        "ix_quiz_attempts_session_id", "quiz_attempts", ["session_id"], unique=False
    )
    op.create_index(
        "ix_quiz_attempts_document_id",
        "quiz_attempts",
        ["document_id"],
        unique=False,
    )
    op.create_index(
        "ix_quiz_attempts_quiz_session",
        "quiz_attempts",
        ["quiz_id", "session_id"],
        unique=False,
    )

    # --- quiz_answers ---
    op.create_table(
        "quiz_answers",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("attempt_id", sa.String(64), nullable=False),
        sa.Column("question_id", sa.String(64), nullable=False),
        sa.Column("selected_option_id", sa.String(64), nullable=False),
        sa.Column("is_correct", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["attempt_id"],
            ["quiz_attempts.attempt_id"],
            name="quiz_answers_attempt_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["question_id"],
            ["quiz_questions.question_id"],
            name="quiz_answers_question_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="quiz_answers_pkey"),
    )
    op.create_index(
        "ix_quiz_answers_attempt_id",
        "quiz_answers",
        ["attempt_id"],
        unique=False,
    )
    op.create_index(
        "ix_quiz_answers_question_id",
        "quiz_answers",
        ["question_id"],
        unique=False,
    )
    op.create_index(
        "ix_quiz_answers_attempt_question",
        "quiz_answers",
        ["attempt_id", "question_id"],
        unique=False,
    )

    # --- concept_performance ---
    op.create_table(
        "concept_performance",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("session_id", sa.String(64), nullable=False),
        sa.Column("document_id", sa.String(64), nullable=False),
        sa.Column("concept_id", sa.String(64), nullable=False),
        sa.Column("quiz_id", sa.String(64), nullable=False),
        sa.Column("attempt_id", sa.String(64), nullable=False),
        sa.Column("is_correct", sa.Boolean(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.document_id"],
            name="concept_performance_document_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["quiz_id"],
            ["quizzes.quiz_id"],
            name="concept_performance_quiz_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["attempt_id"],
            ["quiz_attempts.attempt_id"],
            name="concept_performance_attempt_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="concept_performance_pkey"),
    )
    op.create_index(
        "ix_concept_performance_session_id",
        "concept_performance",
        ["session_id"],
        unique=False,
    )
    op.create_index(
        "ix_concept_performance_document_id",
        "concept_performance",
        ["document_id"],
        unique=False,
    )
    op.create_index(
        "ix_concept_performance_concept_id",
        "concept_performance",
        ["concept_id"],
        unique=False,
    )
    op.create_index(
        "ix_concept_performance_quiz_id",
        "concept_performance",
        ["quiz_id"],
        unique=False,
    )
    op.create_index(
        "ix_concept_performance_attempt_id",
        "concept_performance",
        ["attempt_id"],
        unique=False,
    )
    op.create_index(
        "ix_concept_performance_session_concept",
        "concept_performance",
        ["session_id", "concept_id"],
        unique=False,
    )

    # --- relearning_events ---
    op.create_table(
        "relearning_events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("event_id", sa.String(64), nullable=False),
        sa.Column("session_id", sa.String(64), nullable=False),
        sa.Column("document_id", sa.String(64), nullable=False),
        sa.Column("concept_id", sa.String(64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.document_id"],
            name="relearning_events_document_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="relearning_events_pkey"),
    )
    op.create_index(
        "ix_relearning_events_event_id",
        "relearning_events",
        ["event_id"],
        unique=True,
    )
    op.create_index(
        "ix_relearning_events_session_id",
        "relearning_events",
        ["session_id"],
        unique=False,
    )
    op.create_index(
        "ix_relearning_events_document_id",
        "relearning_events",
        ["document_id"],
        unique=False,
    )
    op.create_index(
        "ix_relearning_events_concept_id",
        "relearning_events",
        ["concept_id"],
        unique=False,
    )
    op.create_index(
        "ix_relearning_events_session_concept",
        "relearning_events",
        ["session_id", "concept_id"],
        unique=False,
    )


def downgrade() -> None:
    # Drop AI tables in reverse dependency order.
    op.drop_index("ix_relearning_events_session_concept", table_name="relearning_events")
    op.drop_index("ix_relearning_events_concept_id", table_name="relearning_events")
    op.drop_index("ix_relearning_events_document_id", table_name="relearning_events")
    op.drop_index("ix_relearning_events_session_id", table_name="relearning_events")
    op.drop_index("ix_relearning_events_event_id", table_name="relearning_events")
    op.drop_table("relearning_events")

    op.drop_index("ix_concept_performance_session_concept", table_name="concept_performance")
    op.drop_index("ix_concept_performance_attempt_id", table_name="concept_performance")
    op.drop_index("ix_concept_performance_quiz_id", table_name="concept_performance")
    op.drop_index("ix_concept_performance_concept_id", table_name="concept_performance")
    op.drop_index("ix_concept_performance_document_id", table_name="concept_performance")
    op.drop_index("ix_concept_performance_session_id", table_name="concept_performance")
    op.drop_table("concept_performance")

    op.drop_index("ix_quiz_answers_attempt_question", table_name="quiz_answers")
    op.drop_index("ix_quiz_answers_question_id", table_name="quiz_answers")
    op.drop_index("ix_quiz_answers_attempt_id", table_name="quiz_answers")
    op.drop_table("quiz_answers")

    op.drop_index("ix_quiz_attempts_quiz_session", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_document_id", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_session_id", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_quiz_id", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_attempt_id", table_name="quiz_attempts")
    op.drop_table("quiz_attempts")

    op.drop_index("ix_quiz_questions_concept_id", table_name="quiz_questions")
    op.drop_index("ix_quiz_questions_quiz_question", table_name="quiz_questions")
    op.drop_index("ix_quiz_questions_quiz_id", table_name="quiz_questions")
    op.drop_index("ix_quiz_questions_question_id", table_name="quiz_questions")
    op.drop_table("quiz_questions")

    op.drop_index("ix_quizzes_session_document", table_name="quizzes")
    op.drop_index("ix_quizzes_document_id", table_name="quizzes")
    op.drop_index("ix_quizzes_session_id", table_name="quizzes")
    op.drop_index("ix_quizzes_quiz_id", table_name="quizzes")
    op.drop_table("quizzes")

    op.drop_index("ix_learning_summaries_session_document", table_name="learning_summaries")
    op.drop_index("ix_learning_summaries_document_id", table_name="learning_summaries")
    op.drop_index("ix_learning_summaries_session_id", table_name="learning_summaries")
    op.drop_table("learning_summaries")

    op.drop_index("ix_conversation_messages_session_document_time", table_name="conversation_messages")
    op.drop_index("ix_conversation_messages_document_id", table_name="conversation_messages")
    op.drop_index("ix_conversation_messages_session_id", table_name="conversation_messages")
    op.drop_table("conversation_messages")

    op.drop_index("ix_document_chunks_embedding_cosine", table_name="document_chunks")
    op.drop_index("ix_document_chunks_document_id_chunk_id", table_name="document_chunks")
    op.drop_index("ix_document_chunks_document_id", table_name="document_chunks")
    op.drop_index("ix_document_chunks_chunk_id", table_name="document_chunks")
    op.drop_table("document_chunks")

    op.drop_index("ix_documents_file_hash", table_name="documents")
    op.drop_index("ix_documents_session_id", table_name="documents")
    op.drop_index("ix_documents_document_id", table_name="documents")
    op.drop_table("documents")

    op.execute("DROP EXTENSION IF EXISTS vector")
