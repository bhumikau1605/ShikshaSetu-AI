"""Repository for adaptive learning persistence (Phase 7).

Reuses Phase 6's QuizRepository for concept performance retrieval.
Does not create a new database engine or session factory.
"""

from __future__ import annotations

from typing import Any

from ai.quizzes.repository import QuizRepository


class AdaptiveRepository:
    """Repository for adaptive learning data access.

    Wraps Phase 6's QuizRepository to retrieve concept performance
    records. Does not create its own engine or manage its own
    transaction lifecycle.
    """

    def __init__(self, quiz_repository: QuizRepository) -> None:
        self._quiz_repository = quiz_repository

    async def get_concept_performance(
        self,
        *,
        session_id: str,
        document_id: str,
        concept_id: str | None = None,
        limit: int = 5,
    ) -> list[Any]:
        """Retrieve concept performance records scoped by session and document.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            concept_id: Optional concept identifier to filter by.
            limit: Maximum number of records to return, ordered by
                created_at descending (most recent first).

        Returns:
            List of ConceptPerformance model instances.
        """
        return await self._quiz_repository.get_concept_performance(
            session_id=session_id,
            document_id=document_id,
            concept_id=concept_id,
            limit=limit,
        )

    async def get_all_concepts_performance(
        self,
        *,
        session_id: str,
        document_id: str,
        limit: int = 5,
    ) -> dict[str, list[Any]]:
        """Retrieve performance records for all concepts in a session-document.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            limit: Maximum number of records per concept.

        Returns:
            A mapping of concept_id → list of performance records
            (most recent first).
        """
        # Retrieve all records for the session-document without
        # concept filtering, then group by concept_id.
        records = await self._quiz_repository.get_concept_performance(
            session_id=session_id,
            document_id=document_id,
            concept_id=None,
            limit=limit * 50,  # generous limit to capture all concepts
        )

        grouped: dict[str, list[Any]] = {}
        for record in records:
            grouped.setdefault(record.concept_id, []).append(record)

        # Trim each concept's records to the requested limit
        for concept_id in grouped:
            grouped[concept_id] = grouped[concept_id][:limit]

        return grouped
