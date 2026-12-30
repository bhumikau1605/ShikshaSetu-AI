"""Multilingual embeddings package for the AI Backend."""

from ai.embeddings.service import (
    EmbeddingService,
    EmbeddingResult,
    PASSAGE_PREFIX,
    QUERY_PREFIX,
)

__version__ = "0.1.0"

__all__ = [
    "EmbeddingService",
    "EmbeddingResult",
    "PASSAGE_PREFIX",
    "QUERY_PREFIX",
]
