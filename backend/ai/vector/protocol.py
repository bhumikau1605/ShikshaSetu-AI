"""VectorStore protocol and retrieval result types.

Defines the interface for vector storage and similarity search. The
pgvector PostgreSQL implementation lives in ``repository.py``; test
doubles can implement this protocol for offline unit testing.
"""

from __future__ import annotations

from typing import Protocol, runtime_checkable

from ai.document.models import Document
from ai.vector.schemas import EmbeddedChunk, IndexingResult, RetrievedChunk


@runtime_checkable
class VectorStore(Protocol):
    """Protocol for vector storage and document-scoped similarity search."""

    async def upsert_chunks(
        self,
        chunks: list[EmbeddedChunk],
        *,
        replace_existing: bool = True,
    ) -> IndexingResult:
        """Store embedded chunks.

        Args:
            chunks: Chunks with embeddings to store.
            replace_existing: If True, remove all existing chunks for
                the affected document_id(s) before inserting (idempotent
                re-indexing). If False, append without removing.

        Returns:
            IndexingResult summarizing the operation.
        """
        ...

    async def search(
        self,
        *,
        document_id: str,
        query_vector: list[float],
        top_k: int = 5,
    ) -> list[RetrievedChunk]:
        """Search for similar chunks within a single document.

        Args:
            document_id: Scope the search to this document only.
            query_vector: Embedded query vector.
            top_k: Maximum number of results to return.

        Returns:
            Retrieved chunks in descending similarity order.
        """
        ...

    async def delete_document(self, *, document_id: str) -> int:
        """Remove all chunks for a document.

        Args:
            document_id: Document whose chunks should be removed.

        Returns:
            Number of chunks deleted.
        """
        ...

    async def document_exists(self, *, document_id: str) -> bool:
        """Check whether any chunks exist for a document."""
        ...

    async def save_document(
        self,
        *,
        document_id: str,
        session_id: str,
        filename: str,
        file_size_bytes: int,
        file_hash: str | None = None,
        page_count: int | None = None,
        processing_status: str = "pending",
    ) -> Document:
        """Store document metadata.

        Args:
            document_id: Stable document identifier.
            session_id: Application session identifier.
            filename: Original uploaded filename.
            file_size_bytes: File size in bytes.
            file_hash: Optional SHA-256 hash for duplicate detection.
            page_count: Optional total page count from PDF extraction.
            processing_status: Processing status ('pending', 'completed', 'failed').

        Returns:
            The created Document model instance.
        """
        ...
