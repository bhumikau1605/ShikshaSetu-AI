"""initial_app_schema

Revision ID: 0001_initial_app_schema
Revises: 
Create Date: 2026-12-29 13:30:00.000000

"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0001_initial_app_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Enable pgvector extension (required by AI document_chunks table later).
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    # --- learners ---
    op.create_table(
        "learners",
        sa.Column("id", sa.String(64), nullable=False),
        sa.Column("name", sa.String(), nullable=False, server_default="Learner"),
        sa.Column("lang", sa.String(), nullable=False, server_default="hi"),
        sa.Column("script", sa.String(), nullable=False, server_default="devanagari"),
        sa.Column("reading_level", sa.String(), nullable=False, server_default="simple"),
        sa.Column("tts_friendly", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("short_sentences", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("no_jargon", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("goal", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id", name="learners_pkey"),
    )

    # --- pdfs ---
    op.create_table(
        "pdfs",
        sa.Column("id", sa.String(64), nullable=False),
        sa.Column("learner_id", sa.String(64), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("filename", sa.String(), nullable=False),
        sa.Column("file_path", sa.String(), nullable=False),
        sa.Column("page_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("source_lang", sa.String(), nullable=False, server_default="en"),
        sa.Column("summary", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"], name="pdfs_learner_id_fkey", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pdfs_pkey"),
    )

    # --- pdf_pages ---
    op.create_table(
        "pdf_pages",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("pdf_id", sa.String(64), nullable=False),
        sa.Column("page_num", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(["pdf_id"], ["pdfs.id"], name="pdf_pages_pdf_id_fkey", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pdf_pages_pkey"),
        sa.UniqueConstraint("pdf_id", "page_num", name="uq_pdf_pages_pdf_id_page_num"),
    )
    op.create_index("idx_pdf_pages_pdf_id", "pdf_pages", ["pdf_id"], unique=False)

    # --- chunks ---
    op.create_table(
        "chunks",
        sa.Column("id", sa.String(64), nullable=False),
        sa.Column("pdf_id", sa.String(64), nullable=False),
        sa.Column("page_num", sa.Integer(), nullable=False),
        sa.Column("section", sa.String(), nullable=False, server_default=""),
        sa.Column("topic_id", sa.String(), nullable=False, server_default=""),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("embedding", sa.LargeBinary(), nullable=True),
        sa.ForeignKeyConstraint(["pdf_id"], ["pdfs.id"], name="chunks_pdf_id_fkey", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="chunks_pkey"),
    )
    op.create_index("idx_chunks_pdf_page", "chunks", ["pdf_id", "page_num"], unique=False)
    op.create_index("idx_chunks_pdf_id", "chunks", ["pdf_id"], unique=False)

    # --- chunks_fts (PostgreSQL TSVECTOR replacement for SQLite FTS5) ---
    op.create_table(
        "chunks_fts",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("chunk_id", sa.String(64), nullable=False),
        sa.Column("search_vector", postgresql.TSVECTOR(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="chunks_fts_pkey"),
    )
    op.create_index("idx_chunks_fts_search_vector", "chunks_fts", ["search_vector"], unique=False, postgresql_using="gin")
    op.create_index("idx_chunks_fts_chunk_id", "chunks_fts", ["chunk_id"], unique=False)

    # --- lesson_steps ---
    op.create_table(
        "lesson_steps",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("pdf_id", sa.String(64), nullable=False),
        sa.Column("step_order", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("start_page", sa.Integer(), nullable=False),
        sa.Column("end_page", sa.Integer(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False, server_default=""),
        sa.ForeignKeyConstraint(["pdf_id"], ["pdfs.id"], name="lesson_steps_pdf_id_fkey", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="lesson_steps_pkey"),
        sa.UniqueConstraint("pdf_id", "step_order", name="uq_lesson_steps_pdf_id_step_order"),
    )

    # --- page_transforms ---
    op.create_table(
        "page_transforms",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("pdf_id", sa.String(64), nullable=False),
        sa.Column("page_num", sa.Integer(), nullable=False),
        sa.Column("lang", sa.String(), nullable=False),
        sa.Column("reading_level", sa.String(), nullable=False),
        sa.Column("transformed_text", sa.Text(), nullable=False),
        sa.Column("speak_text", sa.String(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["pdf_id"], ["pdfs.id"], name="page_transforms_pdf_id_fkey", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="page_transforms_pkey"),
        sa.UniqueConstraint("pdf_id", "page_num", "lang", "reading_level", name="uq_page_transforms_pdf_page_lang_level"),
    )

    # --- explain_cache ---
    op.create_table(
        "explain_cache",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("pdf_id", sa.String(64), nullable=False),
        sa.Column("selected_text", sa.Text(), nullable=False),
        sa.Column("lang", sa.String(), nullable=False),
        sa.Column("reading_level", sa.String(), nullable=False),
        sa.Column("result_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["pdf_id"], ["pdfs.id"], name="explain_cache_pdf_id_fkey", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="explain_cache_pkey"),
        sa.UniqueConstraint("pdf_id", "selected_text", "lang", "reading_level", name="uq_explain_cache_pdf_selected_lang_level"),
    )

    # --- sessions (canonical session table; id compatible with AI String(64) session_id) ---
    op.create_table(
        "sessions",
        sa.Column("id", sa.String(64), nullable=False),
        sa.Column("learner_id", sa.String(64), nullable=False),
        sa.Column("pdf_id", sa.String(64), nullable=True),
        sa.Column("title", sa.String(), nullable=False, server_default="New Study Session"),
        sa.Column("current_step", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("summary_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"], name="sessions_learner_id_fkey", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["pdf_id"], ["pdfs.id"], name="sessions_pdf_id_fkey", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="sessions_pkey"),
    )

    # --- messages ---
    op.create_table(
        "messages",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("session_id", sa.String(64), nullable=False),
        sa.Column("role", sa.String(16), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("speak_text", sa.String(), nullable=False, server_default=""),
        sa.Column("citations_json", sa.String(), nullable=False, server_default="[]"),
        sa.Column("move", sa.String(), nullable=False, server_default=""),
        sa.Column("summarized", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["session_id"], ["sessions.id"], name="messages_session_id_fkey", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="messages_pkey"),
        sa.CheckConstraint("role IN ('user', 'assistant')", name="chk_messages_role"),
    )
    op.create_index("idx_messages_session", "messages", ["session_id", "id"], unique=False)

    # --- mastery (composite PK: learner_id + topic_id) ---
    op.create_table(
        "mastery",
        sa.Column("learner_id", sa.String(64), nullable=False),
        sa.Column("topic_id", sa.String(64), nullable=False),
        sa.Column("score", sa.Float(), nullable=False, server_default="0.2"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("hints_avg", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("misconceptions_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("last_seen", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"], name="mastery_learner_id_fkey", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("learner_id", "topic_id", name="mastery_pkey"),
    )

    # --- events ---
    op.create_table(
        "events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("learner_id", sa.String(64), nullable=False),
        sa.Column("session_id", sa.String(64), nullable=True),
        sa.Column("topic_id", sa.String(), nullable=False, server_default=""),
        sa.Column("event_type", sa.String(), nullable=False),
        sa.Column("is_correct", sa.Boolean(), nullable=True),
        sa.Column("hints_used", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("misconception_id", sa.String(), nullable=True),
        sa.Column("meta_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"], name="events_learner_id_fkey", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="events_pkey"),
    )
    op.create_index("idx_events_learner_session", "events", ["learner_id", "session_id", "id"], unique=False)

    # --- cards ---
    op.create_table(
        "cards",
        sa.Column("id", sa.String(64), nullable=False),
        sa.Column("learner_id", sa.String(64), nullable=False),
        sa.Column("pdf_id", sa.String(64), nullable=True),
        sa.Column("topic_id", sa.String(), nullable=False),
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("answer", sa.Text(), nullable=False),
        sa.Column("fsrs_state_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("due_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"], name="cards_learner_id_fkey", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["pdf_id"], ["pdfs.id"], name="cards_pdf_id_fkey", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="cards_pkey"),
    )
    op.create_index("idx_cards_due", "cards", ["learner_id", "due_at"], unique=False)


def downgrade() -> None:
    op.drop_index("idx_cards_due", table_name="cards")
    op.drop_table("cards")
    op.drop_index("idx_events_learner_session", table_name="events")
    op.drop_table("events")
    op.drop_table("mastery")
    op.drop_index("idx_messages_session", table_name="messages")
    op.drop_table("messages")
    op.drop_table("sessions")
    op.drop_table("explain_cache")
    op.drop_table("page_transforms")
    op.drop_table("lesson_steps")
    op.drop_index("idx_chunks_fts_chunk_id", table_name="chunks_fts")
    op.drop_index("idx_chunks_fts_search_vector", table_name="chunks_fts")
    op.drop_table("chunks_fts")
    op.drop_index("idx_chunks_pdf_id", table_name="chunks")
    op.drop_index("idx_chunks_pdf_page", table_name="chunks")
    op.drop_table("chunks")
    op.drop_table("pdf_pages")
    op.drop_table("pdfs")
    op.drop_table("learners")
    op.execute("DROP EXTENSION IF EXISTS vector")
