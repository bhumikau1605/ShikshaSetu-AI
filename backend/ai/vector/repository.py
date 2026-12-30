"""pgvector repository implementation of the VectorStore protocol.

Receives an existing SQLAlchemy AsyncSession through dependency
injection. Does not create its own engine or manage its own transaction
lifecycle — the caller owns both.

All retrieval is strictly scoped by document_id to prevent cross-document
leakage. Cosine similarity is computed using pgvector's <-> operator
on L2-normalized vectors (distance = 1 - similarity).
"""

from __future__ import annotations

from typing import Any
from uuid import uuid4

from pgvector.sqlalchemy import Vector
from sqlalchemy import bindparam, delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ai.document.models import Document
from ai.exceptions import VectorStoreError
from ai.vector.models import DocumentChunk
from ai.vector.protocol import VectorStore
from ai.vector.schemas import EmbeddedChunk, IndexingResult, RetrievedChunk


class PgVectorRepository(VectorStore):
    """PostgreSQL + pgvector implementation of VectorStore."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def upsert_chunks(
        self,
        chunks: list[EmbeddedChunk],
        *,
        replace_existing: bool = True,
    ) -> IndexingResult:
        """Store embedded chunks in PostgreSQL with pgvector.

        If replace_existing is True, all existing chunks for the
        affected document_id(s) are deleted first, making re-indexing
        idempotent.
        """
        if not chunks:
            return IndexingResult(
                document_id="",
                chunks_indexed=0,
                embedding_model="unknown",
                embedding_dimension=0,
                replaced=False,
            )

        document_ids = {c.document_id for c in chunks}
        if len(document_ids) != 1:
            raise VectorStoreError(
                "All chunks must belong to the same document_id",
                details={"document_ids": list(document_ids)},
            )

        document_id = next(iter(document_ids))
        embedding_dimension = len(chunks[0].embedding)
        embedding_model = "intfloat/multilingual-e5-small"

        try:
            if replace_existing:
                await self._session.execute(
                    delete(DocumentChunk).where(
                        DocumentChunk.document_id == document_id
                    )
                )
                replaced = True
            else:
                replaced = False

            for chunk in chunks:
                db_chunk = DocumentChunk(
                    chunk_id=chunk.chunk_id,
                    document_id=chunk.document_id,
                    chunk_index=chunk.chunk_index,
                    page_number=chunk.page_number,
                    content=chunk.content,
                    embedding=chunk.embedding,
                    chunk_metadata=chunk.metadata,
                )
                self._session.add(db_chunk)

            await self._session.flush()

            return IndexingResult(
                document_id=document_id,
                chunks_indexed=len(chunks),
                embedding_model=embedding_model,
                embedding_dimension=embedding_dimension,
                replaced=replaced,
            )
        except Exception as exc:
            await self._session.rollback()
            raise VectorStoreError(
                f"Failed to upsert chunks for document {document_id}: {exc}"
            ) from exc

    async def search(
        self,
        *,
        document_id: str,
        query_vector: list[float],
        top_k: int = 5,
    ) -> list[RetrievedChunk]:
        """Search for similar chunks within a single document.

        Uses pgvector cosine distance (<-> operator) with HNSW index.
        Vectors are L2-normalized, so cosine distance ordering equals
        cosine similarity ordering (lower distance = higher similarity).
        """
        try:
            # pgvector <-> operator returns cosine distance for
            # vector_cosine_ops. Lower distance = higher similarity.
            # We convert to similarity: 1 - distance.
            # Use bindparam with Vector type so asyncpg can encode the
            # Python list as a pgvector parameter.
            qv_param = bindparam("qv", type_=Vector(384))
            stmt = (
                select(
                    DocumentChunk.chunk_id,
                    DocumentChunk.document_id,
                    DocumentChunk.chunk_index,
                    DocumentChunk.page_number,
                    DocumentChunk.content,
                    DocumentChunk.chunk_metadata,
                    (1 - DocumentChunk.embedding.cosine_distance(qv_param)).label(
                        "similarity"
                    ),
                )
                .where(DocumentChunk.document_id == document_id)
                .order_by(func.cosine_distance(DocumentChunk.embedding, qv_param).asc())
                .limit(top_k)
            )

            result = await self._session.execute(stmt, {"qv": query_vector})
            rows = result.all()

            retrieved: list[RetrievedChunk] = []
            for row in rows:
                retrieved.append(
                    RetrievedChunk(
                        chunk_id=row.chunk_id,
                        document_id=row.document_id,
                        chunk_index=row.chunk_index,
                        page_number=row.page_number,
                        content=row.content,
                        similarity=float(row.similarity),
                        metadata=dict(row.chunk_metadata or {}),
                    )
                )

            return retrieved
        except Exception as exc:
            raise VectorStoreError(
                f"Vector search failed for document {document_id}: {exc}"
            ) from exc

    async def delete_document(self, *, document_id: str) -> int:
        """Remove all chunks for a document. Returns count deleted."""
        try:
            result = await self._session.execute(
                delete(DocumentChunk).where(
                    DocumentChunk.document_id == document_id
                )
            )
            await self._session.flush()
            return result.rowcount or 0
        except Exception as exc:
            await self._session.rollback()
            raise VectorStoreError(
                f"Failed to delete document {document_id}: {exc}"
            ) from exc

    async def document_exists(self, *, document_id: str) -> bool:
        """Check whether any chunks exist for a document."""
        try:
            stmt = select(DocumentChunk.id).where(
                DocumentChunk.document_id == document_id
            ).limit(1)
            result = await self._session.execute(stmt)
            return result.first() is not None
        except Exception as exc:
            raise VectorStoreError(
                f"Failed to check document existence {document_id}: {exc}"
            ) from exc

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
        """Store document metadata in the documents table."""
        try:
            db_document = Document(
                document_id=document_id,
                session_id=session_id,
                filename=filename,
                file_size_bytes=file_size_bytes,
                file_hash=file_hash,
                page_count=page_count,
                processing_status=processing_status,
            )
            self._session.add(db_document)
            await self._session.flush()
            return db_document
        except Exception as exc:
            await self._session.rollback()
            raise VectorStoreError(
                f"Failed to save document metadata for {document_id}: {exc}"
            ) from exc

    async def create_all(self) -> None:
        """Create all AI-domain tables (for migration/bootstrap use).

        N should integrate this into their Alembic migration setup
        rather than calling this at runtime.
        """
        from sqlalchemy import MetaData

        # Create all tables defined on VectorBase's metadata.
        # Note: In production, N manages schema via Alembic migrations.
        # This is provided for test/bootstrap convenience only.
        await self._session.run_sync(VectorBase.metadata.create_all)
