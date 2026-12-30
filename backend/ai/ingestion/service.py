"""Document ingestion orchestration service.

Connects the completed phases:

    ExtractionResult -> Chunking -> Embeddings -> Vector Persistence

This service is independent of FastAPI and Gemini. It receives an
injected SQLAlchemy session and VectorStore implementation from the
caller (Team Member N's App Backend).
"""

from __future__ import annotations

from dataclasses import dataclass

from ai.chunking import chunk_extraction_result
from ai.config import get_settings
from ai.document.models import Document
from ai.document.schemas import ExtractionResult
from ai.embeddings import EmbeddingService
from ai.exceptions import EmptyDocumentError, VectorStoreError
from ai.vector.protocol import VectorStore
from ai.vector.schemas import EmbeddedChunk


@dataclass(frozen=True)
class IngestionSummary:
    """Summary of a document ingestion operation."""

    document_id: str
    filename: str
    pages_extracted: int
    pages_with_text: int
    chunks_created: int
    chunks_indexed: int
    embedding_model: str
    embedding_dimension: int
    replaced_existing: bool
    status: str  # "success", "partial", "empty"


class DocumentIngestionService:
    """Orchestrates PDF ingestion: chunk, embed, and persist to vector store.

    The service is stateless and receives its dependencies (embedding
    service, vector store) through the constructor. The SQLAlchemy
    session is owned by the caller and passed to the vector store.
    """

    def __init__(
        self,
        embedding_service: EmbeddingService,
        vector_store: VectorStore,
    ) -> None:
        self._embedding_service = embedding_service
        self._vector_store = vector_store

    async def ingest(
        self,
        *,
        document_id: str,
        extraction_result: ExtractionResult,
        session_id: str,
        replace_existing: bool = True,
    ) -> IngestionSummary:
        """Ingest a document through the full pipeline.

        Args:
            document_id: Stable document identifier.
            extraction_result: Phase 2 extraction result.
            session_id: Application session identifier for document
                metadata persistence.
            replace_existing: If True, replace any existing chunks for
                this document (idempotent re-indexing).

        Returns:
            IngestionSummary with counts and status.

        Raises:
            EmptyDocumentError: If the document has no extractable text.
            VectorStoreError: If persistence fails.
        """
        settings = get_settings()

        pages_extracted = extraction_result.page_count
        pages_with_text = extraction_result.pages_with_text

        if pages_with_text == 0:
            raise EmptyDocumentError(
                f"Document {document_id} has no extractable text chunks to index",
                details={
                    "document_id": document_id,
                    "filename": extraction_result.filename,
                },
            )

        # Step 0: Persist document metadata.
        await self._vector_store.save_document(
            document_id=document_id,
            session_id=session_id,
            filename=extraction_result.filename,
            file_size_bytes=extraction_result.metadata.get(
                "file_size_bytes", 0
            ),
            file_hash=extraction_result.metadata.get("file_hash"),
            page_count=extraction_result.page_count,
            processing_status="pending",
        )

        # Step 1: Chunk the extracted text.
        chunking_result = chunk_extraction_result(
            extraction_result,
            document_id=document_id,
            chunk_size=settings.CHUNK_SIZE,
            chunk_overlap=settings.CHUNK_OVERLAP,
        )

        chunks = chunking_result.chunks
        if not chunks:
            raise EmptyDocumentError(
                f"Document {document_id} produced no chunks after chunking",
                details={"document_id": document_id},
            )

        # Step 2: Generate passage embeddings for all chunks.
        embedded_chunks: list[EmbeddedChunk] = []
        for chunk in chunks:
            embedding_result = self._embedding_service.embed_passage(chunk.content)
            embedded_chunks.append(
                EmbeddedChunk(
                    chunk_id=chunk.chunk_id,
                    document_id=chunk.document_id,
                    chunk_index=chunk.chunk_index,
                    page_number=chunk.page_number,
                    content=chunk.content,
                    embedding=embedding_result.embedding,
                    metadata=dict(chunk.metadata),
                )
            )

        # Step 3: Persist chunks and vectors to pgvector.
        from ai.vector.schemas import IndexingResult

        indexing_result: IndexingResult = await self._vector_store.upsert_chunks(
            embedded_chunks,
            replace_existing=replace_existing,
        )

        # Determine overall status.
        if extraction_result.status == "partial":
            status = "partial"
        else:
            status = "success"

        return IngestionSummary(
            document_id=document_id,
            filename=extraction_result.filename,
            pages_extracted=pages_extracted,
            pages_with_text=pages_with_text,
            chunks_created=len(chunks),
            chunks_indexed=indexing_result.chunks_indexed,
            embedding_model=indexing_result.embedding_model,
            embedding_dimension=indexing_result.embedding_dimension,
            replaced_existing=indexing_result.replaced,
            status=status,
        )
