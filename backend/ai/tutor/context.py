"""Context assembly for tutor responses.

Assembles the context needed for a tutor response:

1. Current question.
2. Relevant PDF chunks (document-scoped retrieval).
3. Latest conversation messages.
4. Rolling learning summary.
5. Language, difficulty level, and learning preference.

This component is independent of FastAPI and Gemini. It receives its
dependencies (embedding service, vector store) through the constructor.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from ai.config import AISettings, get_settings
from ai.embeddings import EmbeddingService
from ai.exceptions import VectorStoreError
from ai.vector.protocol import VectorStore
from ai.vector.schemas import RetrievedChunk


@dataclass(frozen=True)
class TutorContext:
    """Assembled context for a tutor response."""

    question: str
    chunks: list[RetrievedChunk]
    valid_refs: set[tuple[str, int]]
    messages: list[dict[str, Any]]
    learning_summary: str | None
    language: str
    level: str
    learning_preference: str | None

    @property
    def has_context(self) -> bool:
        """Return True if there is at least one retrieved chunk."""
        return len(self.chunks) > 0

    @property
    def valid_pages(self) -> set[int]:
        """Return the set of valid page numbers from retrieved chunks."""
        return {page_number for _, page_number in self.valid_refs}


class ContextAssembler:
    """Assembles tutor context from document, question, and history.

    Uses the existing EmbeddingService and VectorStore to perform
    document-scoped similarity search. Does not create its own database
    engine or session.
    """

    def __init__(
        self,
        embedding_service: EmbeddingService,
        vector_store: VectorStore,
        settings: AISettings | None = None,
    ) -> None:
        if settings is None:
            settings = get_settings()

        self._embedding_service = embedding_service
        self._vector_store = vector_store
        self._settings = settings

    async def assemble(
        self,
        *,
        document_id: str,
        question: str,
        language: str,
        level: str,
        learning_preference: str | None,
        messages: list[dict[str, Any]],
        learning_summary: str | None,
    ) -> TutorContext:
        """Assemble context for a tutor response.

        Args:
            document_id: Source document identifier (scopes retrieval).
            question: The student's question.
            language: Response language code.
            level: Learner level.
            learning_preference: Optional learning preference.
            messages: Recent conversation messages.
            learning_summary: Rolling learning summary or None.

        Returns:
            TutorContext with retrieved chunks and valid reference set.

        Raises:
            VectorStoreError: If vector retrieval fails.
        """
        # Step 1: Embed the question for retrieval
        query_embedding_result = self.embed_query(question)
        query_vector = query_embedding_result.embedding

        # Step 2: Retrieve relevant chunks from the vector store
        try:
            retrieved_chunks = await self.search(
                document_id=document_id,
                query_vector=query_vector,
                top_k=self._settings.AI_TOP_K,
            )
        except VectorStoreError as exc:
            raise VectorStoreError(
                f"Vector retrieval failed for document {document_id}: {exc.message}",
                details={"document_id": document_id, "error": exc.details},
            ) from exc

        # Step 3: Build valid reference set
        valid_refs: set[tuple[str, int]] = set()
        for chunk in retrieved_chunks:
            valid_refs.add((chunk.chunk_id, chunk.page_number))

        return TutorContext(
            question=question,
            chunks=retrieved_chunks,
            valid_refs=valid_refs,
            messages=list(messages),
            learning_summary=learning_summary,
            language=language,
            level=level,
            learning_preference=learning_preference,
        )

    def embed_query(self, text: str):
        """Embed a search query using the configured embedding service.

        Delegates to ``EmbeddingService.embed_query`` with the
        ``query:`` E5 prefix applied.
        """
        return self._embedding_service.embed_query(text)

    async def search(
        self,
        *,
        document_id: str,
        query_vector: list[float],
        top_k: int = 5,
    ) -> list[RetrievedChunk]:
        """Search for document chunks using the configured vector store.

        Delegates to ``VectorStore.search`` with document scoping.
        """
        return await self._vector_store.search(
            document_id=document_id,
            query_vector=query_vector,
            top_k=top_k,
        )
