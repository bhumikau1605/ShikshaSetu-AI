"""Vector persistence package for the AI Backend."""

from ai.vector.models import DocumentChunk
from ai.vector.protocol import VectorStore, RetrievedChunk
from ai.vector.repository import PgVectorRepository

__version__ = "0.1.0"

__all__ = [
    "DocumentChunk",
    "VectorStore",
    "RetrievedChunk",
    "PgVectorRepository",
]
