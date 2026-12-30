"""Document ingestion orchestration package for the AI Backend."""

from ai.ingestion.service import DocumentIngestionService, IngestionSummary

__version__ = "0.1.0"

__all__ = [
    "DocumentIngestionService",
    "IngestionSummary",
]
