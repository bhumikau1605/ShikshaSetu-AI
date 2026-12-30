"""Pydantic schemas for PDF extraction results.

These schemas define the structured output of the document-ingestion
service. They are deliberately independent of FastAPI, SQLAlchemy, and
any database concerns so they can be reused across phases.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class PageContent(BaseModel):
    """Content extracted from a single PDF page."""

    model_config = ConfigDict(frozen=True)

    page_number: int = Field(
        ...,
        ge=1,
        description="1-indexed page number from the original PDF.",
    )
    text: str = Field(
        default="",
        description="Extracted page text (may be empty for scanned pages).",
    )
    has_text: bool = Field(
        default=False,
        description="Whether the page contains extractable text.",
    )


class ExtractionResult(BaseModel):
    """Result of ingesting and extracting text from a PDF document."""

    model_config = ConfigDict(frozen=True)

    filename: str = Field(..., description="Original uploaded filename.")
    page_count: int = Field(..., ge=0, description="Total number of pages in the PDF.")
    pages: list[PageContent] = Field(
        default_factory=list,
        description="Per-page extracted content, in document order.",
    )
    status: str = Field(
        default="success",
        description="Extraction status: success, partial, ocr_required, or failed.",
    )
    metadata: dict = Field(
        default_factory=dict,
        description="Document-level metadata (file size, producer, etc.).",
    )

    @property
    def pages_with_text(self) -> int:
        """Number of pages that contain extractable text."""
        return sum(1 for page in self.pages if page.has_text)

    @property
    def text_pages(self) -> list[PageContent]:
        """Pages that contain extractable text."""
        return [page for page in self.pages if page.has_text]
