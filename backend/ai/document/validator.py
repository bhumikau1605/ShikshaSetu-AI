"""PDF file validation.

Validates file signatures, size limits, page-count limits, password
protection, and basic readability before text extraction begins.
"""

from __future__ import annotations

from pathlib import Path

import pymupdf  # PyMuPDF (fitz alias is deprecated)

from ai.config import get_settings
from ai.exceptions import (
    InvalidPDFError,
    OCRRequiredError,
    PasswordProtectedPDFError,
    PDFPageLimitExceededError,
    PDFSizeLimitExceededError,
    PDFValidationError,
)

# PDF magic bytes signature: %PDF-
_PDF_SIGNATURE = b"%PDF-"


def validate_pdf_file(file_path: str | Path) -> None:
    """Validate a PDF file before extraction.

    Performs the following checks in order:
    1. File exists and is readable.
    2. File size does not exceed MAX_PDF_SIZE_MB.
    3. File begins with the %PDF- magic signature.
    4. PyMuPDF can open the file (not corrupt/malformed).
    5. File is not password-protected.
    6. Page count does not exceed MAX_PDF_PAGES.

    Args:
        file_path: Path to the temporary uploaded PDF file.

    Raises:
        PDFSizeLimitExceededError: File is too large.
        InvalidPDFError: Invalid signature or unreadable/corrupt PDF.
        PasswordProtectedPDFError: PDF requires a password.
        PDFPageLimitExceededError: Too many pages.
    """
    path = Path(file_path)

    if not path.is_file():
        raise InvalidPDFError(f"File not found: {path}")

    # File size check
    settings = get_settings()
    max_size_bytes = settings.MAX_PDF_SIZE_MB * 1024 * 1024
    file_size = path.stat().st_size
    if file_size > max_size_bytes:
        raise PDFSizeLimitExceededError(
            f"PDF size {file_size / (1024 * 1024):.1f} MB exceeds "
            f"maximum {settings.MAX_PDF_SIZE_MB} MB",
            details={"file_size_bytes": file_size, "max_size_mb": settings.MAX_PDF_SIZE_MB},
        )

    # File signature check
    with path.open("rb") as f:
        signature = f.read(len(_PDF_SIGNATURE))
    if signature != _PDF_SIGNATURE:
        raise InvalidPDFError(
            f"File does not have a valid PDF signature: {path}",
            details={"signature": signature.decode("latin-1", errors="replace")},
        )

    # Open with PyMuPDF to check readability and password protection
    try:
        doc = pymupdf.open(str(path))
    except Exception as exc:
        raise InvalidPDFError(
            f"Cannot open PDF file: {path}",
            details={"error": str(exc)},
        ) from exc

    try:
        # Password protection check
        if doc.needs_pass:
            raise PasswordProtectedPDFError(
                f"PDF is password-protected: {path}",
            )

        # Page count check
        page_count = doc.page_count
        if page_count > settings.MAX_PDF_PAGES:
            raise PDFPageLimitExceededError(
                f"PDF has {page_count} pages, exceeding maximum of "
                f"{settings.MAX_PDF_PAGES} pages",
                details={"page_count": page_count, "max_pages": settings.MAX_PDF_PAGES},
            )
    finally:
        doc.close()
