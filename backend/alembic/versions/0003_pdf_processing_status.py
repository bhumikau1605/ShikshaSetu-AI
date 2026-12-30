"""0003_pdf_processing_status

Revision ID: 0003_pdf_processing_status
Revises: 0002_ai_domain_tables
Create Date: 2026-12-29 15:00:00.000000

"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "0003_pdf_processing_status"
down_revision: Union[str, None] = "0002_ai_domain_tables"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add processing_status to the team's pdfs table so students can
    # determine whether AI ingestion has completed.
    op.add_column(
        "pdfs",
        sa.Column(
            "processing_status",
            sa.String(32),
            nullable=False,
            server_default="pending",
        ),
    )
    op.create_index(
        "idx_pdfs_processing_status", "pdfs", ["processing_status"], unique=False
    )


def downgrade() -> None:
    op.drop_index("idx_pdfs_processing_status", table_name="pdfs")
    op.drop_column("pdfs", "processing_status")
