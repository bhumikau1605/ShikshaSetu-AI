"""Lesson generation service.

Orchestrates personalised lesson generation:

    Topic -> Query Embedding -> Vector Retrieval -> Prompt Construction
    -> Gemini Generation -> JSON Validation -> Source Reference
    Validation -> Structured Lesson Response

This service is independent of FastAPI. It receives its dependencies
(embedding service, vector store, LLM provider) through the constructor.
"""

from __future__ import annotations

import hashlib
import json
from typing import Any

from ai.config import AISettings, get_settings
from ai.embeddings import EmbeddingService
from ai.exceptions import (
    AIOutputValidationError,
    InsufficientDocumentContextError,
    LessonGenerationError,
    LessonSourceReferenceError,
    VectorStoreError,
)
from ai.lessons.prompts import (
    build_lesson_prompt,
    validate_language,
    validate_level,
    validate_preference,
)
from ai.lessons.schemas import (
    GlossaryEntry,
    LessonResponse,
    LessonSection,
    SourceReference,
)
from ai.provider.protocol import LLMProvider
from ai.vector.protocol import VectorStore
from ai.vector.schemas import RetrievedChunk


class LessonService:
    """Generates personalised, document-grounded lessons using Gemini.

    The service is stateless and receives all dependencies through the
    constructor. The SQLAlchemy session is owned by the caller and
    passed to the vector store.
    """

    def __init__(
        self,
        embedding_service: EmbeddingService,
        vector_store: VectorStore,
        llm_provider: LLMProvider,
        settings: AISettings | None = None,
    ) -> None:
        if settings is None:
            settings = get_settings()

        self._embedding_service = embedding_service
        self._vector_store = vector_store
        self._llm_provider = llm_provider
        self._settings = settings

    def _generate_lesson_id(
        self,
        document_id: str,
        topic: str,
        language: str,
        level: str,
    ) -> str:
        """Generate a deterministic lesson ID."""
        raw = f"{document_id}:{topic}:{language}:{level}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]

    def _build_retrieval_context(
        self,
        chunks: list[RetrievedChunk],
    ) -> tuple[str, set[tuple[str, int]]]:
        """Build retrieval context string and valid reference set.

        Returns:
            Tuple of (formatted context string, set of valid
            (chunk_id, page_number) pairs).
        """
        valid_refs: set[tuple[str, int]] = set()
        lines: list[str] = []

        for chunk in chunks:
            valid_refs.add((chunk.chunk_id, chunk.page_number))
            lines.append(f"[CHUNK_ID: {chunk.chunk_id}]")
            lines.append(f"[PAGE: {chunk.page_number}]")
            lines.append(chunk.content)
            lines.append("---")

        return "\n".join(lines), valid_refs

    def _validate_source_references(
        self,
        lesson: LessonResponse,
        valid_refs: set[tuple[str, int]],
    ) -> LessonResponse:
        """Validate all source references against retrieved chunks.

        Removes any source_references entries whose (chunk_id,
        page_number) pair does not exist in the retrieved set. Also
        validates that section page_numbers reference valid pages.

        Args:
            lesson: The parsed lesson response.
            valid_refs: Set of valid (chunk_id, page_number) pairs.

        Returns:
            Lesson with invalid source references removed.

        Raises:
            LessonSourceReferenceError: If too many references are
                invalid (indicating hallucination).
        """
        total_refs = len(lesson.source_references)
        if total_refs == 0:
            return lesson

        valid_refs_list: list[SourceReference] = []
        invalid_count = 0

        for ref in lesson.source_references:
            if (ref.chunk_id, ref.page_number) in valid_refs:
                valid_refs_list.append(ref)
            else:
                invalid_count += 1

        # If at least 2 references are invalid and they constitute half
        # or more of the total, treat as potential hallucination.
        if invalid_count >= 2 and invalid_count >= total_refs / 2:
            raise LessonSourceReferenceError(
                f"{invalid_count} of {total_refs} source references "
                "do not match retrieved chunks",
                details={
                    "invalid_count": invalid_count,
                    "total_count": total_refs,
                },
            )

        # Validate section page_numbers reference known pages
        valid_pages = {page_number for _, page_number in valid_refs}
        cleaned_sections: list[LessonSection] = []
        for section in lesson.sections:
            valid_pages_in_section = [
                pn for pn in section.page_numbers if pn in valid_pages
            ]
            cleaned_sections.append(
                LessonSection(
                    heading=section.heading,
                    explanation=section.explanation,
                    page_numbers=valid_pages_in_section,
                )
            )

        return LessonResponse(
            lesson_id=lesson.lesson_id,
            document_id=lesson.document_id,
            language=lesson.language,
            level=lesson.level,
            learning_preference=lesson.learning_preference,
            title=lesson.title,
            introduction=lesson.introduction,
            sections=cleaned_sections,
            examples=lesson.examples,
            key_points=lesson.key_points,
            glossary=lesson.glossary,
            summary=lesson.summary,
            source_references=valid_refs_list,
        )

    async def generate_lesson(
        self,
        *,
        document_id: str,
        language: str,
        level: str,
        learning_preference: str,
        topic: str | None = None,
    ) -> LessonResponse:
        """Generate a personalised lesson grounded in document content.

        Args:
            document_id: Stable document identifier.
            language: Lesson language code (hi, en, kn).
            level: Learner level (beginner, intermediate, advanced).
            learning_preference: Learning preference (text, audio, examples).
            topic: Optional lesson topic or learning objective.

        Returns:
            Validated LessonResponse.

        Raises:
            ValueError: If language, level, or preference is invalid.
            InsufficientDocumentContextError: If no relevant chunks
                are found for the topic.
            LessonGenerationError: If lesson generation fails after
                repair attempts.
            LessonSourceReferenceError: If source references are
                extensively invalid.
        """
        # Validate inputs
        language = validate_language(language)
        level = validate_level(level)
        learning_preference = validate_preference(learning_preference)

        topic = topic or "general overview"

        # Step 1: Embed the topic/query for retrieval
        query_embedding_result = self._embedding_service.embed_query(topic)
        query_vector = query_embedding_result.embedding

        # Step 2: Retrieve relevant chunks from the vector store
        try:
            retrieved_chunks = await self._vector_store.search(
                document_id=document_id,
                query_vector=query_vector,
                top_k=self._settings.AI_TOP_K,
            )
        except VectorStoreError as exc:
            raise LessonGenerationError(
                f"Vector retrieval failed for document {document_id}: {exc.message}",
                details={"document_id": document_id, "error": exc.details},
            ) from exc

        if not retrieved_chunks:
            raise InsufficientDocumentContextError(
                f"No relevant content found in document {document_id} "
                f"for topic '{topic}'",
                details={"document_id": document_id, "topic": topic},
            )

        # Step 3: Build retrieval context and valid reference set
        _, valid_refs = self._build_retrieval_context(retrieved_chunks)

        # Step 4: Build prompts
        system_prompt, user_prompt = build_lesson_prompt(
            language=language,
            level=level,
            learning_preference=learning_preference,
            topic=topic,
            chunks=retrieved_chunks,
        )

        lesson_id = self._generate_lesson_id(document_id, topic, language, level)

        # Step 5: Call Gemini with bounded repair for malformed output
        max_repair_attempts = 1
        last_error: Exception | None = None

        for attempt in range(max_repair_attempts + 1):
            try:
                raw_response = await self._llm_provider.generate(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    temperature=0.3,
                    max_output_tokens=2000,
                )

                # Parse JSON
                try:
                    parsed = json.loads(raw_response)
                except json.JSONDecodeError as exc:
                    raise AIOutputValidationError(
                        "Gemini returned invalid JSON",
                        details={"raw_response_preview": raw_response[:200]},
                    ) from exc

                # Validate with Pydantic
                # Remove fields we set explicitly to avoid duplicates with **parsed
                parsed.pop("lesson_id", None)
                parsed.pop("document_id", None)
                parsed.pop("language", None)
                parsed.pop("level", None)
                parsed.pop("learning_preference", None)
                lesson = LessonResponse(
                    lesson_id=lesson_id,
                    document_id=document_id,
                    language=language,
                    level=level,
                    learning_preference=learning_preference,
                    **parsed,
                )

                # Validate source references
                lesson = self._validate_source_references(lesson, valid_refs)

                return lesson

            except AIOutputValidationError as exc:
                last_error = exc
                if attempt < max_repair_attempts:
                    # Append repair instruction to user prompt
                    user_prompt += (
                        f"\n\nREPAIR INSTRUCTION: The previous response had "
                        f"validation errors: {exc.message}. Please correct and "
                        f"return valid JSON matching the schema. Ensure all "
                        f"chunk_ids and page_numbers reference only the "
                        f"SOURCE MATERIAL provided."
                    )
                    continue
                raise LessonGenerationError(
                    f"Lesson generation failed after {max_repair_attempts + 1} "
                    f"attempts: {last_error}",
                    details={
                        "document_id": document_id,
                        "topic": topic,
                        "error": str(last_error),
                    },
                ) from last_error

            except LessonSourceReferenceError:
                # Source reference validation failure — do not retry,
                # propagate as-is.
                raise

            except Exception as exc:
                # Unexpected errors are not retried
                raise LessonGenerationError(
                    f"Unexpected lesson generation failure: {exc}",
                    details={"document_id": document_id, "topic": topic},
                ) from exc

        raise LessonGenerationError(
            f"Lesson generation failed after {max_repair_attempts + 1} attempts",
            details={"document_id": document_id, "topic": topic},
        )
