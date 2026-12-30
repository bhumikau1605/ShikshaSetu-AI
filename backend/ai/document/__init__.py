"""PDF document ingestion package for the AI Backend."""

from ai.document.schemas import ExtractionResult, PageContent
from ai.document.extractor import extract_pdf_text
from ai.document.validator import validate_pdf_file
from ai.document.models import Document

__version__ = "0.1.0"

__all__ = [
    "ExtractionResult",
    "PageContent",
    "extract_pdf_text",
    "validate_pdf_file",
    "Document",
]
