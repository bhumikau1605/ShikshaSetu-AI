"""PDF text extraction service.

Extracts page-wise text from PDFs using PyMuPDF, preserves 1-indexed
page numbers, normalizes text, and detects scanned/image-only PDFs.
"""

from __future__ import annotations

import re
from pathlib import Path

import pymupdf  # PyMuPDF (fitz alias is deprecated)

from ai.config import get_settings
from ai.document.schemas import ExtractionResult, PageContent
from ai.document.validator import validate_pdf_file
from ai.exceptions import InvalidPDFError, OCRRequiredError

# Threshold: fraction of pages that must have extractable text before
# the document is considered usable rather than scanned/image-only.
_MIN_TEXT_PAGE_FRACTION = 0.5

# Whitespace normalization: collapse horizontal whitespace within a line.
_COLLAPSE_SPACES = re.compile(r"[ \t\u00a0]+")
# Normalize line endings.
_NORMALIZE_LINE_ENDINGS = re.compile(r"\r\n|\r")


def _normalize_text(text: str) -> str:
    """Normalize extracted text without destroying paragraph boundaries.

    - Normalizes line endings to ``\\n``.
    - Collapses horizontal whitespace (spaces, tabs, non-breaking spaces)
      within each line.
    - Preserves paragraph breaks (one or more blank lines).
    - Strips leading/trailing whitespace from each line and the document.
    """
    if not text:
        return ""

    text = _NORMALIZE_LINE_ENDINGS.sub("\n", text)

    lines = text.split("\n")
    normalized_lines = []
    for line in lines:
        collapsed = _COLLAPSE_SPACES.sub(" ", line).strip()
        normalized_lines.append(collapsed)

    # Rejoin, then collapse multiple blank lines into a single paragraph break.
    normalized = "\n".join(normalized_lines)
    normalized = re.sub(r"\n{3,}", "\n\n", normalized)
    return normalized.strip()


def _is_blank(text: str) -> bool:
    """Return True if text is empty or whitespace-only."""
    return not text or not text.strip()


def extract_pdf_text(file_path: str | Path) -> ExtractionResult:
    """Extract text from a PDF file page by page.

    Args:
        file_path: Path to the temporary uploaded PDF file.

    Returns:
        ExtractionResult with per-page content, 1-indexed page numbers,
        and document-level metadata.

    Raises:
        InvalidPDFError: If the PDF is corrupt or unreadable.
        OCRRequiredError: If the PDF appears scanned/image-only (no
            extractable text on a majority of pages).
    """
    path = Path(file_path)

    # Validate before extraction (size, signature, password, page count).
    validate_pdf_file(path)

    settings = get_settings()

    try:
        doc = pymupdf.open(str(path))
    except Exception as exc:
        raise InvalidPDFError(
            f"Cannot open PDF file for extraction: {path}",
            details={"error": str(exc)},
        ) from exc

    try:
        page_contents: list[PageContent] = []
        text_page_count = 0

        for index in range(doc.page_count):
            page_number = index + 1  # 1-indexed
            page = doc[index]

            # Extract text with reading-order sorting.
            raw_text = page.get_text(sort=True) or ""
            text = _normalize_text(raw_text)
            has_text = not _is_blank(text)

            if has_text:
                text_page_count += 1

            page_contents.append(
                PageContent(
                    page_number=page_number,
                    text=text,
                    has_text=has_text,
                )
            )

        # Determine overall status.
        total_pages = doc.page_count
        if total_pages == 0:
            status = "failed"
        elif text_page_count == 0:
            # No extractable text at all: likely scanned/image-only.
            raise OCRRequiredError(
                f"PDF appears scanned or image-only: {path.name}. "
                f"No extractable text found on any of {total_pages} page(s). "
                f"OCR support is not part of the MVP.",
                details={"page_count": total_pages, "filename": path.name},
            )
        elif text_page_count / total_pages < _MIN_TEXT_PAGE_FRACTION:
            status = "partial"
        else:
            status = "success"

        # Build metadata.
        metadata = doc.metadata or {}
        metadata["file_size_bytes"] = path.stat().st_size
        metadata["file_name"] = path.name

        return ExtractionResult(
            filename=path.name,
            page_count=total_pages,
            pages=page_contents,
            status=status,
            metadata=metadata,
        )
    finally:
        doc.close()
