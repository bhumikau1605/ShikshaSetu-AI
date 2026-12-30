"""Tutor service orchestration.

Connects context assembly, prompt construction, Gemini generation,
JSON validation, and source reference validation to produce a
grounded tutor response.

This service is independent of FastAPI. It receives its dependencies
(context assembler, LLM provider) through the constructor.
"""

from __future__ import annotations

import json
from typing import Any

from ai.config import AISettings, get_settings
from ai.exceptions import (
    AIOutputValidationError,
    InsufficientDocumentContextError,
    TutorServiceError,
    VectorStoreError,
)
from ai.lessons.prompts import validate_language, validate_level
from ai.provider.protocol import LLMProvider
from ai.tutor.context import ContextAssembler, TutorContext
from ai.tutor.prompts import build_tutor_prompt, validate_preference
from ai.tutor.schemas import TutorRequest, TutorResponse, TutorSourceReference


class TutorService:
    """Generates grounded tutor responses using Gemini.

    The service is stateless and receives all dependencies through the
    constructor. Memory persistence is handled by the memory service,
    which is injected separately.
    """

    def __init__(
        self,
        context_assembler: ContextAssembler,
        llm_provider: LLMProvider,
        settings: AISettings | None = None,
    ) -> None:
        if settings is None:
            settings = get_settings()

        self._context_assembler = context_assembler
        self._llm_provider = llm_provider
        self._settings = settings

    def _validate_source_references(
        self,
        source_references: list[TutorSourceReference],
        valid_refs: set[tuple[str, int]],
    ) -> list[TutorSourceReference]:
        """Validate all source references against retrieved chunks.

        Removes any source_references entries whose (chunk_id,
        page_number) pair does not exist in the retrieved set.

        Args:
            source_references: References from Gemini response.
            valid_refs: Set of valid (chunk_id, page_number) pairs.

        Returns:
            List of valid source references.
        """
        if not source_references:
            return []

        valid_refs_list: list[TutorSourceReference] = []
        invalid_count = 0

        for ref in source_references:
            if (ref.chunk_id, ref.page_number) in valid_refs:
                valid_refs_list.append(ref)
            else:
                invalid_count += 1

        # If more than half the references are invalid, treat as
        # potential hallucination and return empty (safer than
        # returning fabricated references).
        total_refs = len(source_references)
        if invalid_count > 0 and invalid_count >= total_refs / 2:
            return []

        return valid_refs_list

    async def answer_question(
        self,
        request: TutorRequest,
        context: TutorContext,
    ) -> TutorResponse:
        """Generate a grounded tutor response.

        Args:
            request: Validated tutor request.
            context: Assembled tutor context with retrieved chunks.

        Returns:
            Validated TutorResponse.

        Raises:
            InsufficientDocumentContextError: If no relevant chunks
                are found.
            TutorServiceError: If generation fails after repair.
        """
        # Validate inputs
        language = validate_language(request.language)
        level = validate_level(request.level)
        learning_preference = validate_preference(request.learning_preference)

        question = request.question.strip()
        if not question:
            raise ValueError("Question must not be blank")

        if not context.has_context:
            raise InsufficientDocumentContextError(
                f"No relevant content found in document {context.chunks and context.chunks[0].document_id or request.document_id} "
                f"for question: {question[:100]}",
                details={"document_id": request.document_id, "question": question[:100]},
            )

        # Build prompts
        system_prompt, user_prompt = build_tutor_prompt(
            language=language,
            level=level,
            learning_preference=learning_preference,
            question=question,
            chunks=context.chunks,
            messages=context.messages,
            learning_summary=context.learning_summary,
        )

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

                # Build TutorResponse with validated fields
                response = TutorResponse(
                    answer=str(parsed.get("answer", "")),
                    language=language,
                    source_references=self._validate_source_references(
                        [
                            TutorSourceReference(
                                chunk_id=str(ref.get("chunk_id", "")),
                                page_number=int(ref.get("page_number", 0)),
                            )
                            for ref in parsed.get("source_references", [])
                            if ref.get("chunk_id") and ref.get("page_number")
                        ],
                        context.valid_refs,
                    ),
                    follow_up_question=parsed.get("follow_up_question"),
                    concept_check=parsed.get("concept_check"),
                )

                return response

            except AIOutputValidationError as exc:
                last_error = exc
                if attempt < max_repair_attempts:
                    user_prompt += (
                        f"\n\nREPAIR INSTRUCTION: The previous response had "
                        f"validation errors: {exc.message}. Please correct and "
                        f"return valid JSON matching the schema. Ensure all "
                        f"chunk_ids and page_numbers reference only the "
                        f"SOURCE MATERIAL provided."
                    )
                    continue
                raise TutorServiceError(
                    f"Tutor response generation failed after "
                    f"{max_repair_attempts + 1} attempts: {last_error}",
                    details={
                        "document_id": request.document_id,
                        "question": question[:100],
                        "error": str(last_error),
                    },
                ) from last_error

            except Exception as exc:
                raise TutorServiceError(
                    f"Unexpected tutor response failure: {exc}",
                    details={
                        "document_id": request.document_id,
                        "question": question[:100],
                    },
                ) from exc

        raise TutorServiceError(
            f"Tutor response generation failed after "
            f"{max_repair_attempts + 1} attempts",
            details={"document_id": request.document_id, "question": question[:100]},
        )
