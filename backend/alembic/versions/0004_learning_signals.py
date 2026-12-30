"""0004_learning_signals

Adds the ``learning_signals`` table used by dual-signal adaptive
learning: per-concept tutor conversation confusion evidence (explicit
confusion statements, clarification requests, failed concept checks)
stored alongside quiz concept performance.

Revision ID: 0004_learning_signals
Revises: 0003_pdf_processing_status
Create Date: 2026-12-30 04:30:00.000000

"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0004_learning_signals"
down_revision: Union[str, None] = "0003_pdf_processing_status"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Idempotent DDL (CREATE ... IF NOT EXISTS) so the migration is safe
    # to run on databases where the runtime bootstrap in
    # app.services.learning_signal_service already created the table.
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS learning_signals (
            id SERIAL PRIMARY KEY,
            learner_id VARCHAR(64) NOT NULL DEFAULT 'default',
            session_id VARCHAR(64) NOT NULL,
            document_id VARCHAR(64) NOT NULL DEFAULT '',
            concept_id VARCHAR(128) NOT NULL,
            source VARCHAR(32) NOT NULL DEFAULT 'tutor',
            signal_type VARCHAR(48) NOT NULL,
            strength DOUBLE PRECISION NOT NULL DEFAULT 1.0,
            evidence TEXT NOT NULL DEFAULT '',
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
        """
    )
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS idx_learning_signals_lookup
        ON learning_signals (session_id, document_id, concept_id)
        """
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS idx_learning_signals_lookup")
    op.execute("DROP TABLE IF EXISTS learning_signals")
