"""Quiz generation service.

Orchestrates personalised quiz generation:

    Topic -> Query Embedding -> Vector Retrieval -> Prompt Construction
    -> Gemini Generation -> JSON Validation -> Source Reference
    Validation -> Quiz Persistence -> Internal + Public Quiz

This service is independent of FastAPI. It receives its dependencies
(context assembler, LLM provider, quiz repository) through the
constructor.
"""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from uuid import uuid4
from typing import Any

from ai.config import AISettings, get_settings
from ai.embeddings import EmbeddingService
from ai.exceptions import (
    AIOutputValidationError,
    InsufficientDocumentContextError,
    QuizServiceError,
    VectorStoreError,
)
from ai.provider.protocol import LLMProvider
from ai.quizzes.duplicate_check import is_duplicate_question
from ai.quizzes.evaluator import QuizEvaluator
from ai.quizzes.prompts import build_quiz_prompt, validate_language, validate_level
from ai.quizzes.repository import QuizRepository
from ai.quizzes.schemas import (
    QuizInternal,
    QuizOptionInternal,
    QuizOptionPublic,
    QuizPublic,
    QuizQuestionInternal,
    QuizQuestionPublic,
)
from ai.vector.protocol import VectorStore
from ai.vector.schemas import RetrievedChunk


def _topic_matches_chunks(topic: str, chunks: list[RetrievedChunk]) -> bool:
    """Check that at least one retrieved chunk shares a content token
    with the requested topic (lexical overlap sanity check).

    Prevents a quiz from being generated from document chunks that are
    unrelated to an explicitly requested topic.
    """
    tokens = {t for t in re.split(r"[^a-z0-9]+", topic.lower()) if len(t) >= 3}
    if not tokens:
        return True
    for chunk in chunks:
        content = (chunk.content or "").lower()
        if any(tok in content for tok in tokens):
            return True
    return False


def _re_fullmatch_placeholder(concept_id: str) -> bool:
    """Detect generated placeholder ids such as ``topic_0`` or ``q12``."""
    if not concept_id:
        return True
    return bool(
        re.fullmatch(r"(topic|concept|q|question|id)_?\d+", concept_id)
    )


class QuizService:
    """Generates and evaluates document-grounded quizzes using Gemini.

    The service is stateless and receives all dependencies through the
    constructor. The SQLAlchemy session is owned by the caller and
    passed to the quiz repository.
    """

    def __init__(
        self,
        embedding_service: EmbeddingService,
        vector_store: VectorStore,
        llm_provider: LLMProvider,
        quiz_repository: QuizRepository,
        settings: AISettings | None = None,
    ) -> None:
        if settings is None:
            settings = get_settings()

        self._embedding_service = embedding_service
        self._vector_store = vector_store
        self._llm_provider = llm_provider
        self._quiz_repository = quiz_repository
        self._settings = settings

        self._evaluator = QuizEvaluator(
            quiz_repository=quiz_repository,
            settings=settings,
        )

    def _generate_quiz_id(
        self,
        document_id: str,
        topic: str,
        language: str,
        level: str,
    ) -> str:
        """Generate a deterministic quiz ID."""
        raw = f"{document_id}:{topic}:{language}:{level}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]

    def _generate_question_id(
        self,
        quiz_id: str,
        question_index: int,
    ) -> str:
        """Generate a deterministic question ID."""
        raw = f"{quiz_id}:{question_index}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]

    def _generate_option_id(
        self,
        question_id: str,
        option_index: int,
    ) -> str:
        """Generate a deterministic option ID."""
        raw = f"{question_id}:{option_index}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]

    def _generate_concept_id(
        self,
        topic: str,
        concept_index: int,
    ) -> str:
        """Generate a deterministic concept ID."""
        raw = f"{topic}:{concept_index}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]

    def _build_valid_refs(
        self,
        chunks: list[RetrievedChunk],
    ) -> set[tuple[str, int]]:
        """Build the set of valid (chunk_id, page_number) references."""
        valid_refs: set[tuple[str, int]] = set()
        for chunk in chunks:
            valid_refs.add((chunk.chunk_id, chunk.page_number))
        return valid_refs

    def _validate_source_references(
        self,
        source_refs: list[dict],
        valid_refs: set[tuple[str, int]],
    ) -> list[dict]:
        """Validate source references against retrieved chunks.

        Removes references whose (chunk_id, page_number) pair does not
        exist in the retrieved set.

        Args:
            source_refs: Reference dicts from Gemini response.
            valid_refs: Set of valid (chunk_id, page_number) pairs.

        Returns:
            List of valid reference dicts.
        """
        valid_list: list[dict] = []
        for ref in source_refs:
            chunk_id = ref.get("chunk_id")
            page_number = ref.get("page_number")
            if chunk_id and page_number and (chunk_id, page_number) in valid_refs:
                valid_list.append(
                    {"chunk_id": chunk_id, "page_number": int(page_number)}
                )
        return valid_list

    async def generate_quiz(
        self,
        *,
        session_id: str,
        document_id: str,
        language: str,
        level: str,
        question_count: int,
        topic: str | None = None,
        concept_ids: list[str] | None = None,
    ) -> tuple[QuizInternal, QuizPublic]:
        """Generate a personalised, document-grounded quiz.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            language: Quiz language code (hi, en, kn).
            level: Learner level (beginner, intermediate, advanced).
            question_count: Number of questions to generate.
            topic: Optional quiz topic or learning objective.
            concept_ids: Optional list of concept IDs to constrain
                question generation to. When provided, every generated
                question must use one of these concept IDs.

        Returns:
            Tuple of (QuizInternal, QuizPublic). The internal quiz
            contains correct answers and must not be exposed to the
            frontend. The public quiz omits all correctness information.

        Raises:
            ValueError: If language, level, or question_count is invalid.
            InsufficientDocumentContextError: If no relevant chunks
                are found for the topic.
            QuizServiceError: If quiz generation fails after repair.
            InsufficientDocumentContextError: If sufficient valid
                questions cannot be generated matching the concept IDs.
        """
        # Validate inputs
        language = validate_language(language)
        level = validate_level(level)

        if question_count < 1 or question_count > 20:
            raise ValueError(
                f"question_count must be between 1 and 20, got {question_count}"
            )

        topic_explicit = topic is not None
        topic = topic or "general overview"

        # Step 1: Embed the topic for retrieval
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
            raise QuizServiceError(
                f"Vector retrieval failed for document {document_id}: {exc.message}",
                details={"document_id": document_id, "error": exc.details},
            ) from exc

        if not retrieved_chunks:
            raise InsufficientDocumentContextError(
                f"No relevant content found in document {document_id} "
                f"for topic '{topic}'",
                details={"document_id": document_id, "topic": topic},
            )

        if topic_explicit and not _topic_matches_chunks(topic, retrieved_chunks):
            raise InsufficientDocumentContextError(
                f"No relevant content found in document {document_id} "
                f"for topic '{topic}'",
                details={"document_id": document_id, "topic": topic},
            )

        # Step 3: Build valid reference set
        valid_refs = self._build_valid_refs(retrieved_chunks)

        quiz_id = self._generate_quiz_id(document_id, topic, language, level)

        # Repeated generation for the same document/settings: if a
        # quiz with this id already exists, create a new variant id
        # so the new quiz has its own persisted identity.
        existing_quiz = await self._quiz_repository.get_quiz(
            quiz_id=quiz_id, session_id=session_id, document_id=document_id
        )
        if existing_quiz is not None:
            quiz_id = f"{quiz_id}_{uuid4().hex[:8]}"

        # Exclusion context: question texts already generated for
        # this document (across all its quizzes).
        previous_questions = (
            await self._quiz_repository.get_previous_question_texts(
                document_id=document_id
            )
        )

        # Step 4: Build prompts
        system_prompt, user_prompt = build_quiz_prompt(
            language=language,
            level=level,
            question_count=question_count,
            topic=topic,
            chunks=retrieved_chunks,
            concept_ids=concept_ids,
            previous_questions=previous_questions or None,
        )

        # Build internal quiz questions
        internal_questions: list[QuizQuestionInternal] = []
        concept_map: dict[str, str] = {}  # topic keyword -> concept_id

        # Bounded repair state
        max_repair_attempts = 1
        if previous_questions:
            # Duplicate questions are rejected against the
            # document's previous question texts; allow a bounded
            # number of extra repair attempts to find genuinely
            # distinct questions.
            max_repair_attempts = 2
        question_count_attempts = 1

        for attempt in range(max_repair_attempts + 1):
            try:
                # Reset per attempt so that a repair retry does not
                # append duplicate questions (same quiz_id:q_idx → same
                # question_id) to the list from a previous attempt.
                internal_questions = []
                raw_response = await self._llm_provider.generate(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    temperature=0.3,
                    max_output_tokens=3000,
                )

                # Parse JSON
                try:
                    parsed = json.loads(raw_response)
                except json.JSONDecodeError as exc:
                    raise AIOutputValidationError(
                        "Gemini returned invalid JSON",
                        details={"raw_response_preview": raw_response[:200]},
                    ) from exc

                for q_idx, q_data in enumerate(parsed.get("questions", [])):
                    q_id = self._generate_question_id(quiz_id, q_idx)

                    # Determine concept ID: prefer the meaningful
                    # concept_id Gemini generated; fall back to
                    # keyword/hash extraction. Never emit placeholders
                    # like ``topic_0``.
                    question_text = str(q_data.get("question", ""))
                    llm_concept_id = str(q_data.get("concept_id") or "").strip()
                    concept_id_val = self._get_or_create_concept_id(
                        question_text, llm_concept_id, concept_map
                    )

                    # When concept_ids are supplied, enforce that the
                    # question's concept_id is in the allowed set
                    # (comparison is normalised on both sides).
                    if concept_ids is not None:
                        allowed_norm = {
                            self._normalize_concept_id(c) for c in concept_ids
                        }
                        if concept_id_val not in allowed_norm:
                            # Try to map to the closest matching allowed
                            # concept by checking if any allowed concept
                            # keyword appears in the question text.
                            mapped = False
                            question_lower = question_text.lower()
                            for allowed in allowed_norm:
                                if allowed and allowed in question_lower:
                                    concept_id_val = allowed
                                    mapped = True
                                    break
                            if not mapped:
                                # Reject this question - concept not in
                                # the allowed set.
                                continue

                    # Build options with deterministic service-owned IDs.
                    # Gemini must NOT generate option IDs; it only
                    # identifies the correct option by zero-based index.
                    options_data = q_data.get("options", [])
                    if not options_data or len(options_data) != 4:
                        raise AIOutputValidationError(
                            "Question must have exactly four options",
                            details={
                                "question_id": q_id,
                                "option_count": len(options_data),
                            },
                        )

                    # Validate correct_option_index exists and is a
                    # proper integer (not a boolean, not negative, not
                    # out of range).
                    raw_index = q_data.get("correct_option_index")
                    if raw_index is None:
                        raise AIOutputValidationError(
                            "Missing correct_option_index for question",
                            details={"question_id": q_id},
                        )
                    if isinstance(raw_index, bool):
                        raise AIOutputValidationError(
                            "correct_option_index must be an integer, "
                            "not a boolean",
                            details={"question_id": q_id},
                        )
                    if not isinstance(raw_index, int):
                        raise AIOutputValidationError(
                            "correct_option_index must be an integer",
                            details={"question_id": q_id,
                                     "type": type(raw_index).__name__},
                        )
                    if raw_index < 0 or raw_index >= len(options_data):
                        raise AIOutputValidationError(
                            "correct_option_index out of range",
                            details={
                                "question_id": q_id,
                                "correct_option_index": raw_index,
                                "option_count": len(options_data),
                            },
                        )

                    internal_options: list[QuizOptionInternal] = []
                    for opt_idx, opt in enumerate(options_data):
                        opt_id = self._generate_option_id(q_id, opt_idx)
                        internal_options.append(
                            QuizOptionInternal(
                                option_id=opt_id,
                                text=str(opt.get("text", "")),
                                is_correct=(opt_idx == raw_index),
                            )
                        )

                    # Validate exactly one correct option (guaranteed by
                    # index-based mapping, but assert defensively).
                    correct_count = sum(
                        1 for o in internal_options if o.is_correct
                    )
                    if correct_count != 1:
                        # Rebuild options with exactly one correct option
                        # based on the validated index.
                        internal_options = [
                            QuizOptionInternal(
                                option_id=o.option_id,
                                text=o.text,
                                is_correct=(i == raw_index),
                            )
                            for i, o in enumerate(internal_options)
                        ]

                    # The service-owned correct option ID for storage.
                    correct_option_id = internal_options[raw_index].option_id

                    # Validate source references
                    raw_refs = q_data.get("source_references", [])
                    validated_refs = self._validate_source_references(
                        raw_refs, valid_refs
                    )

                    internal_questions.append(
                        QuizQuestionInternal(
                            question_id=q_id,
                            concept_id=concept_id_val,
                            question=str(q_data.get("question", "")),
                            options=internal_options,
                            correct_option_id=correct_option_id,
                            explanation=str(q_data.get("explanation", "")),
                            difficulty=str(q_data.get("difficulty", level)),
                            source_references=validated_refs,
                        )
                    )

                # Semantic duplicate check against previous questions
                # for the same document. Duplicate questions are
                # treated as validation errors so the bounded repair
                # loop regenerates the response.
                if previous_questions:
                    for q in internal_questions:
                        if is_duplicate_question(q.question, previous_questions):
                            raise AIOutputValidationError(
                                "Question duplicates a previous question "
                                "for this document",
                                details={"question": q.question[:120]},
                            )

                # Check if we have enough valid questions when concept_ids supplied
                if concept_ids is not None:
                    if len(internal_questions) < question_count:
                        if question_count_attempts <= 0:
                            raise InsufficientDocumentContextError(
                                f"Only {len(internal_questions)} valid "
                                f"questions generated out of "
                                f"{question_count} requested for "
                                f"document {document_id} on topic "
                                f"'{topic}'",
                                details={
                                    "document_id": document_id,
                                    "topic": topic,
                                    "requested": question_count,
                                    "generated": len(internal_questions),
                                },
                            )
                        # Regenerate with explicit constraint on missing count
                        missing = question_count - len(internal_questions)
                        user_prompt += (
                            f"\n\nREPAIR INSTRUCTION: The previous response "
                            f"produced only {len(internal_questions)} valid "
                            f"questions matching the allowed concept IDs "
                            f"({concept_ids}). Generate exactly {missing} "
                            f"more multiple-choice questions, each with a "
                            f"concept_id from {concept_ids}. Return valid "
                            f"JSON matching the schema."
                        )
                        question_count_attempts -= 1
                        continue
                    # We have enough questions - exit the loop
                    break

                # No concept_ids constraint - we have questions, exit loop
                break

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
                raise QuizServiceError(
                    f"Quiz generation failed after {max_repair_attempts + 1} "
                    f"attempts: {last_error}",
                    details={
                        "document_id": document_id,
                        "topic": topic,
                        "error": str(last_error),
                    },
                ) from last_error

            except InsufficientDocumentContextError:
                raise

            except Exception as exc:
                raise QuizServiceError(
                    f"Unexpected quiz generation failure: {exc}",
                    details={
                        "document_id": document_id,
                        "topic": topic,
                    },
                ) from exc

        # After the loop, check if we have enough questions
        if concept_ids is not None and len(internal_questions) < question_count:
            raise InsufficientDocumentContextError(
                f"Only {len(internal_questions)} valid "
                f"questions generated out of "
                f"{question_count} requested for "
                f"document {document_id} on topic "
                f"'{topic}'",
                details={
                    "document_id": document_id,
                    "topic": topic,
                    "requested": question_count,
                    "generated": len(internal_questions),
                },
            )

        # Cap at question_count
        internal_questions = internal_questions[:question_count]

        internal_quiz = QuizInternal(
            quiz_id=quiz_id,
            session_id=session_id,
            document_id=document_id,
            language=language,
            level=level,
            questions=internal_questions,
            created_at=datetime.now(timezone.utc).isoformat(),
        )

        public_quiz = QuizPublic.from_internal(internal_quiz)

        # Persist the quiz to the database
        await self._quiz_repository.save_quiz(
            quiz_id=quiz_id,
            session_id=session_id,
            document_id=document_id,
            language=language,
            level=level,
        )

        for q in internal_questions:
            await self._quiz_repository.save_question(
                quiz_id=quiz_id,
                question_id=q.question_id,
                concept_id=q.concept_id,
                question_text=q.question,
                options=[
                    {"option_id": o.option_id, "text": o.text}
                    for o in q.options
                ],
                correct_option_id=q.correct_option_id,
                explanation=q.explanation,
                difficulty=q.difficulty,
                source_references=q.source_references,
            )

        return internal_quiz, public_quiz

    _GENERIC_CONCEPT_IDS = frozenset(
        {"", "topic", "concept", "concept_id", "string", "general", "unknown"}
    )
    _KEYWORD_CONCEPTS = (
        "photosynthesis", "cell", "dna", "gene", "protein", "enzyme",
        "revolution", "war", "government", "democracy", "constitution",
        "economy", "market", "force", "energy", "motion", "gravity",
        "light",
    )

    @staticmethod
    def _normalize_concept_id(raw: str | None) -> str:
        """Normalise a concept identifier to a stable snake_case slug.

        Keeps it short, lowercase, alphanumeric+underscore only.
        """
        text = (raw or "").strip().lower()
        text = re.sub(r"[^a-z0-9]+", "_", text).strip("_")
        return text[:48]

    def _get_or_create_concept_id(
        self,
        question_text: str,
        llm_concept_id: str | None,
        concept_map: dict[str, str],
    ) -> str:
        """Resolve a stable, meaningful concept ID for a question.

        Priority:
        1. The concept_id generated by Gemini (meaningful, e.g.
           ``polar_nrz_encoding``), normalised to a slug.
        2. A keyword extracted from the question text.
        3. A deterministic hash slug derived from the question text
           (never a misleading numbered placeholder such as ``topic_0``).
        """
        llm_concept = self._normalize_concept_id(llm_concept_id)
        # Reject placeholder-looking ids (topic_0, topic_1, id, q1, ...).
        is_placeholder = (
            llm_concept in self._GENERIC_CONCEPT_IDS
            or _re_fullmatch_placeholder(llm_concept)
        )
        if llm_concept and not is_placeholder:
            if llm_concept not in concept_map:
                concept_map[llm_concept] = llm_concept
            return concept_map[llm_concept]

        question_lower = question_text.lower()
        concept_key = None
        for kw in self._KEYWORD_CONCEPTS:
            if kw in question_lower:
                concept_key = kw
                break
        if concept_key is None:
            # Deterministic fallback: hash of the question text.
            digest = hashlib.sha256(question_text.encode("utf-8")).hexdigest()[:8]
            concept_key = f"concept_{digest}"

        if concept_key not in concept_map:
            concept_map[concept_key] = concept_key
        return concept_map[concept_key]

    async def evaluate_submission(
        self,
        submission_data: dict[str, Any],
    ) -> Any:
        """Evaluate a quiz submission deterministically.

        This delegates to QuizEvaluator, which never calls Gemini.

        Args:
            submission_data: Raw submission data (quiz_id, session_id,
                document_id, answers).

        Returns:
            QuizEvaluationResult.

        Raises:
            InvalidQuizSubmissionError: If the submission is invalid.
        """
        from ai.quizzes.schemas import QuizSubmission

        submission = QuizSubmission(**submission_data)
        return await self._evaluator.evaluate(submission)