"""Text chunking package for the AI Backend."""

from ai.chunking.schemas import Chunk, ChunkingResult
from ai.chunking.service import chunk_extraction_result

__version__ = "0.1.0"

__all__ = [
    "Chunk",
    "ChunkingResult",
    "chunk_extraction_result",
]
