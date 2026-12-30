"""Memory service for conversation history and learning summaries.

Provides higher-level business logic for:

- Persisting user and assistant messages.
- Retrieving recent messages (latest 8 individual messages).
- Creating and updating rolling learning summaries.
- Summary update interval (not on every message).

This service is stateless and receives repositories through the
constructor. The SQLAlchemy session is owned by the caller and
passed to the repositories.
"""

from __future__ import annotations

import json
from typing import Any

from ai.config import AISettings, get_settings
from ai.embeddings import EmbeddingService
from ai.exceptions import AIOutputValidationError
from ai.memory.repository import (
    LearningSummaryRepository,
    MessageRepository,
)
from ai.memory.schemas import (
    LearningSummary,
    LearningSummaryUpdate,
    Message,
    MessageCreate,
)
from ai.provider.protocol import LLMProvider

# Update the learning summary every N interactions, not on every message.
SUMMARY_UPDATE_INTERVAL = 4


class MemoryService:
    """Manages conversation history and learning summaries.

    The service is stateless and receives repositories through the
    constructor. The SQLAlchemy session is owned by the caller.
    """

    def __init__(
        self,
        message_repository: MessageRepository,
        summary_repository: LearningSummaryRepository,
        llm_provider: LLMProvider | None = None,
        embedding_service: EmbeddingService | None = None,
        settings: AISettings | None = None,
    ) -> None:
        if settings is None:
            settings = get_settings()

        self._message_repository = message_repository
        self._summary_repository = summary_repository
        self._llm_provider = llm_provider
        self._embedding_service = embedding_service
        self._settings = settings

    async def add_user_message(
        self,
        *,
        session_id: str,
        document_id: str,
        content: str,
    ) -> Message:
        """Add a user message to the conversation history."""
        if not content or not content.strip():
            raise ValueError("User message content must not be blank")

        message = await self._message_repository.add_message(
            session_id=session_id,
            document_id=document_id,
            role="user",
            content=content.strip(),
        )
        return Message(
            role=message.role,
            content=message.content,
            created_at=message.created_at.isoformat(),
        )

    async def add_assistant_message(
        self,
        *,
        session_id: str,
        document_id: str,
        content: str,
    ) -> Message:
        """Add an assistant message to the conversation history."""
        if not content or not content.strip():
            raise ValueError("Assistant message content must not be blank")

        message = await self._message_repository.add_message(
            session_id=session_id,
            document_id=document_id,
            role="assistant",
            content=content.strip(),
        )
        return Message(
            role=message.role,
            content=message.content,
            created_at=message.created_at.isoformat(),
        )

    async def get_recent_messages(
        self,
        *,
        session_id: str,
        document_id: str,
        limit: int = 8,
    ) -> list[Message]:
        """Retrieve the most recent messages for a session-document pair.

        Returns messages in chronological order (oldest first).
        """
        messages = await self._message_repository.get_recent_messages(
            session_id=session_id,
            document_id=document_id,
            limit=limit,
        )
        return [
            Message(
                role=m.role,
                content=m.content,
                created_at=m.created_at.isoformat(),
            )
            for m in messages
        ]

    async def count_messages(
        self,
        *,
        session_id: str,
        document_id: str,
    ) -> int:
        """Count total messages for a session-document pair."""
        return await self._message_repository.count_messages(
            session_id=session_id, document_id=document_id
        )

    async def should_update_summary(
        self,
        *,
        session_id: str,
        document_id: str,
    ) -> bool:
        """Determine whether the learning summary should be updated.

        Returns True if the number of messages since the last summary
        update reaches the update interval.
        """
        existing = await self._summary_repository.get_summary(
            session_id=session_id, document_id=document_id
        )

        if existing is None:
            # No summary yet; create one after the first interval
            total_messages = await self._message_repository.count_messages(
                session_id=session_id, document_id=document_id
            )
            return total_messages >= SUMMARY_UPDATE_INTERVAL

        # Messages since last summary
        messages_since = (
            await self._message_repository.count_messages(
                session_id=session_id, document_id=document_id
            )
            - existing.interaction_count
        )
        return messages_since >= SUMMARY_UPDATE_INTERVAL

    async def update_summary(
        self,
        *,
        session_id: str,
        document_id: str,
        new_info: str,
        llm_provider: LLMProvider,
    ) -> LearningSummary:
        """Update the rolling learning summary.

        Uses the LLM provider to generate an updated summary that
        preserves useful information from the previous summary while
        incorporating new information.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            new_info: New information to incorporate (e.g., recent
                conversation turns, student difficulties).
            llm_provider: LLM provider for summary generation.

        Returns:
            Updated LearningSummary.

        Raises:
            ValueError: If the LLM provider is not available.
        """
        existing = await self._summary_repository.get_summary(
            session_id=session_id, document_id=document_id
        )

        previous_summary = existing.summary_text if existing else ""
        previous_count = existing.interaction_count if existing else 0

        # Build the prompt for summary generation
        system_prompt = (
            "You are an assistant that maintains a rolling learning "
            "summary for a tutoring session. "
            "Given the previous summary and new information from the "
            "conversation, produce an updated JSON summary. "
            "The summary should capture: "
            "1. Topics already explained. "
            "2. Concepts the student struggles with. "
            "3. Explanations and analogies already attempted. "
            "4. Student preferences. "
            "5. Demonstrated understanding. "
            "6. Unresolved questions. "
            "Preserve useful information from the previous summary. "
            "Keep the summary concise and avoid unbounded growth. "
            "Respond with valid JSON only: "
            '{"summary_text": "string", "interaction_count": integer}'
        )

        user_prompt = (
            f"Previous summary: {previous_summary or 'None yet.'}\n"
            f"Previous interaction count: {previous_count}\n"
            f"New information: {new_info}\n"
            f"Produce the updated summary JSON."
        )

        max_repair_attempts = 1
        last_error: Exception | None = None

        for attempt in range(max_repair_attempts + 1):
            try:
                raw_response = await llm_provider.generate(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    temperature=0.3,
                    max_output_tokens=1000,
                )

                try:
                    parsed = json.loads(raw_response)
                except json.JSONDecodeError as exc:
                    raise AIOutputValidationError(
                        "LLM returned invalid JSON for summary",
                        details={"raw_response_preview": raw_response[:200]},
                    ) from exc

                summary_text = str(parsed.get("summary_text", ""))
                interaction_count = int(parsed.get("interaction_count", previous_count + 1))

                updated = await self._summary_repository.upsert_summary(
                    session_id=session_id,
                    document_id=document_id,
                    summary_text=summary_text,
                    interaction_count=interaction_count,
                )

                return LearningSummary(
                    session_id=updated.session_id,
                    document_id=updated.document_id,
                    summary_text=updated.summary_text,
                    interaction_count=updated.interaction_count,
                    updated_at=updated.updated_at.isoformat(),
                )

            except AIOutputValidationError as exc:
                last_error = exc
                if attempt < max_repair_attempts:
                    user_prompt += (
                        f"\n\nREPAIR INSTRUCTION: The previous response had "
                        f"validation errors: {exc.message}. Please correct and "
                        f"return valid JSON matching the schema."
                    )
                    continue
                raise ValueError(
                    f"Failed to generate learning summary after "
                    f"{max_repair_attempts + 1} attempts: {last_error}"
                ) from last_error

            except Exception as exc:
                raise ValueError(
                    f"Unexpected summary generation failure: {exc}"
                ) from exc

        raise ValueError(
            f"Failed to generate learning summary after "
            f"{max_repair_attempts + 1} attempts"
        )

    async def get_summary(
        self,
        *,
        session_id: str,
        document_id: str,
    ) -> LearningSummary | None:
        """Retrieve the learning summary for a session-document pair.

        Returns None if no summary exists.
        """
        existing = await self._summary_repository.get_summary(
            session_id=session_id, document_id=document_id
        )
        if existing is None:
            return None
        return LearningSummary(
            session_id=existing.session_id,
            document_id=existing.document_id,
            summary_text=existing.summary_text,
            interaction_count=existing.interaction_count,
            updated_at=existing.updated_at.isoformat(),
        )
