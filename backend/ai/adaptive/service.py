"""Adaptive learning orchestration service (Phase 7).

Connects concept performance analysis, adaptive explanation generation,
targeted quiz generation, and improvement tracking.

This service is independent of FastAPI. It receives its dependencies
(analyzer, repository, context assembler, LLM provider, quiz service)
through the constructor.
"""

from __future__ import annotations

from typing import Any
from uuid import uuid4

from app.services.learning_signal_service import canonicalize_concept_id
from ai.config import AISettings, get_settings
from ai.adaptive.analyzer import ConceptPerformanceAnalyzer
from ai.adaptive.prompts import build_relearning_prompt
from ai.adaptive.repository import AdaptiveRepository
from ai.adaptive.schemas import (
    ConceptPerformanceAnalysis,
    ConceptPerformanceRecord,
    RelearningMaterial,
    WeakConcept,
)
from ai.exceptions import (
    AIOutputValidationError,
    InsufficientDocumentContextError,
    QuizServiceError,
    VectorStoreError,
)
from ai.provider.protocol import LLMProvider
from ai.quizzes.repository import QuizRepository
from ai.quizzes.service import QuizService
from ai.tutor.context import ContextAssembler, TutorContext


class AdaptiveServiceError(Exception):
    """Base exception for adaptive service failures."""

    def __init__(self, message: str, details: dict | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details or {}


class AdaptiveService:
    """Orchestrates adaptive learning: weak concept detection, adaptive
    explanations, targeted quizzes, and improvement tracking.

    The service is stateless and receives all dependencies through the
    constructor.
    """

    def __init__(
        self,
        analyzer: ConceptPerformanceAnalyzer,
        repository: AdaptiveRepository,
        context_assembler: ContextAssembler,
        llm_provider: LLMProvider,
        quiz_service: QuizService,
        quiz_repository: QuizRepository,
        settings: AISettings | None = None,
    ) -> None:
        if settings is None:
            settings = get_settings()

        self._analyzer = analyzer
        self._repository = repository
        self._context_assembler = context_assembler
        self._llm_provider = llm_provider
        self._quiz_service = quiz_service
        self._quiz_repository = quiz_repository
        self._settings = settings

    # ------------------------------------------------------------------
    # Weak concept detection
    # ------------------------------------------------------------------

    async def identify_weak_concepts(
        self,
        *,
        session_id: str,
        document_id: str,
        tutor_signals: dict[str, dict[str, Any]] | None = None,
    ) -> list[WeakConcept]:
        """Identify concepts needing revision for a session-document pair.

        Combines two independent evidence sources (dual-signal adaptive):

        1. Quiz performance (existing thresholds: >=3 distinct attempts,
           recent accuracy <60%, 5-attempt window).
        2. Tutor conversation confusion signals (explicit confusion,
           clarification requests, failed concept checks) passed in via
           ``tutor_signals``.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            tutor_signals: Aggregated tutor signals per concept
                (see ``app.services.learning_signal_service``). Optional.

        Returns:
            A list of WeakConcept objects, sorted by priority
            (1 = highest priority).
        """
        from ai.adaptive.dual_signal import combine_weak_concepts

        # Retrieve all concept performance records for this session-document
        grouped_raw = await self._repository.get_all_concepts_performance(
            session_id=session_id,
            document_id=document_id,
        )
        # Merge concept ids that are known aliases of the same concept
        # (e.g. "simple_machines_levers" and "lever_classes").
        grouped: dict[str, list[Any]] = {}
        for cid, records in grouped_raw.items():
            cid = canonicalize_concept_id(cid)
            grouped.setdefault(cid, []).extend(records)

        # Convert model records to dicts for the analyzer
        concept_records: dict[str, list[dict]] = {}
        for concept_id, records in grouped.items():
            concept_records[concept_id] = [
                {
                    "attempt_id": r.attempt_id,
                    "is_correct": r.is_correct,
                    "created_at": r.created_at.isoformat(),
                }
                for r in records
            ]

        weak = self._analyzer.identify_weak_concepts(
            session_id=session_id,
            document_id=document_id,
            concept_records=concept_records,
        )

        # Analyses for every concept that has quiz records (used to enrich
        # tutor-signal concepts with quiz accuracy/attempts).
        analyses: dict[str, dict[str, Any]] = {}
        for concept_id, records in concept_records.items():
            analyses[concept_id] = self._analyzer.analyze_concept(
                session_id=session_id,
                document_id=document_id,
                concept_id=concept_id,
                records=records,
            )

        combined = combine_weak_concepts(
            quiz_weak=weak,
            tutor_signals=tutor_signals or {},
            analyses=analyses,
        )

        # Resolve human-readable concept titles.
        title_map = await self._quiz_repository.get_concept_titles(
            concept_ids=[c["concept_id"] for c in combined],
        )

        return [
            WeakConcept(
                concept_id=c["concept_id"],
                concept_title=title_map.get(c["concept_id"], c["concept_id"]),
                status=c["status"],
                recent_accuracy=c["recent_accuracy"],
                total_attempts=c["total_attempts"],
                priority=c["priority"],
                tutor_signals=c.get("tutor_signals", 0),
                evidence=c.get("evidence", []),
                confidence=c.get("confidence", "medium"),
            )
            for c in combined
        ]

    # ------------------------------------------------------------------
    # Adaptive explanation generation
    # ------------------------------------------------------------------

    async def generate_relearning_material(
        self,
        *,
        session_id: str,
        document_id: str,
        concept_id: str,
        language: str,
        level: str,
        learning_preference: str | None = None,
        previous_explanation: str | None = None,
        confusion_evidence: list[str] | None = None,
    ) -> RelearningMaterial:
        """Generate adaptive relearning material for a weak concept.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            concept_id: Concept identifier for the weak concept.
            language: Response language code (hi, en, kn).
            level: Learner level (beginner, intermediate, advanced).
            learning_preference: Optional learning preference.
            previous_explanation: Summary of explanations/examples already
                given to the student for this concept (so the new
                explanation is genuinely different).
            confusion_evidence: Student confusion statements collected
                from tutor chat (explicit confusion, clarification
                requests, failed checks).

        Returns:
            A RelearningMaterial object with alternative explanation,
            analogy, worked example, key points, source references,
            and understanding check.

        Raises:
            InsufficientDocumentContextError: If no relevant chunks
                are found for the concept.
            AdaptiveServiceError: If generation fails after repair.
        """
        from ai.quizzes.repository import prettify_concept_id
        from ai.tutor.prompts import validate_language, validate_level

        language = validate_language(language)
        level = validate_level(level)

        # Student-facing concept title for the prompt + retrieval query
        # (prettified: ``polar_nrz_comparison`` -> ``Polar NRZ Comparison``).
        concept_title = prettify_concept_id(concept_id)

        # Step 1: Retrieve relevant chunks for the concept
        # Use the readable concept title as a query to find relevant
        # textbook content.
        query_text = concept_title
        query_embedding_result = self._context_assembler.embed_query(query_text)
        query_vector = query_embedding_result.embedding

        try:
            retrieved_chunks = await self._context_assembler.search(
                document_id=document_id,
                query_vector=query_vector,
                top_k=self._settings.AI_TOP_K,
            )
        except VectorStoreError as exc:
            raise AdaptiveServiceError(
                f"Vector retrieval failed for document {document_id}: {exc.message}",
                details={"document_id": document_id, "error": exc.details},
            ) from exc

        if not retrieved_chunks:
            raise InsufficientDocumentContextError(
                f"No relevant content found in document {document_id} "
                f"for concept '{concept_id}'",
                details={"document_id": document_id, "concept_id": concept_id},
            )

        # Step 2: Build prompts — include any previous explanations and
        # tutor confusion evidence so the new explanation differs.
        system_prompt, user_prompt = build_relearning_prompt(
            language=language,
            level=level,
            concept_title=concept_title,
            chunks=retrieved_chunks,
            previous_explanation=previous_explanation,
            confusion_evidence=confusion_evidence,
        )

        # Step 4: Call Gemini with bounded repair
        max_repair_attempts = 1
        last_error: Exception | None = None

        for attempt in range(max_repair_attempts + 1):
            try:
                raw_response = await self._llm_provider.generate(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    temperature=0.3,
                    max_output_tokens=2500,
                )

                # Parse JSON
                try:
                    import json

                    parsed = json.loads(raw_response)
                except json.JSONDecodeError as exc:
                    raise AIOutputValidationError(
                        "Gemini returned invalid JSON",
                        details={"raw_response_preview": raw_response[:200]},
                    ) from exc

                # Validate source references
                valid_refs = {
                    (c.chunk_id, c.page_number) for c in retrieved_chunks
                }
                raw_refs = parsed.get("source_references", [])
                validated_refs = [
                    {"chunk_id": r.get("chunk_id"), "page_number": r.get("page_number")}
                    for r in raw_refs
                    if r.get("chunk_id")
                    and r.get("page_number")
                    and (r.get("chunk_id"), r.get("page_number")) in valid_refs
                ]

                # M2: If no valid references remain, regenerate once
                if not validated_refs and attempt < max_repair_attempts:
                    user_prompt += (
                        f"\n\nREPAIR INSTRUCTION: The previous response had no "
                        f"valid source references. All source references must "
                        f"use chunk IDs and page numbers from the SOURCE "
                        f"MATERIAL provided. Correct and return valid JSON."
                    )
                    continue

                material = RelearningMaterial(
                    concept_id=concept_id,
                    concept_title=parsed.get("concept_title", concept_id),
                    explanation=str(parsed.get("explanation", "")),
                    analogy=str(parsed.get("analogy", "")),
                    worked_example=str(parsed.get("worked_example", "")),
                    key_points=list(parsed.get("key_points", [])),
                    source_references=validated_refs,
                    understanding_check=str(
                        parsed.get("understanding_check", "")
                    ),
                    previous_explanation_summary=parsed.get(
                        "previous_explanation_summary"
                    ),
                )

                # Persist relearning event for before/after tracking
                await self._quiz_repository.save_relearning_event(
                    event_id=str(uuid4()),
                    session_id=session_id,
                    document_id=document_id,
                    concept_id=concept_id,
                )

                return material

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
                raise AdaptiveServiceError(
                    f"Relearning material generation failed after "
                    f"{max_repair_attempts + 1} attempts: {last_error}",
                    details={
                        "document_id": document_id,
                        "concept_id": concept_id,
                        "error": str(last_error),
                    },
                ) from last_error

            except Exception as exc:
                raise AdaptiveServiceError(
                    f"Unexpected relearning generation failure: {exc}",
                    details={
                        "document_id": document_id,
                        "concept_id": concept_id,
                    },
                ) from exc

        raise AdaptiveServiceError(
            f"Relearning material generation failed after "
            f"{max_repair_attempts + 1} attempts",
            details={"document_id": document_id, "concept_id": concept_id},
        )

    # ------------------------------------------------------------------
    # Targeted quiz generation
    # ------------------------------------------------------------------

    async def generate_targeted_quiz(
        self,
        *,
        session_id: str,
        document_id: str,
        concept_ids: list[str],
        language: str,
        level: str,
        question_count: int | None = None,
    ) -> Any:
        """Generate a targeted quiz focused on weak concepts.

        Delegates to Phase 6's QuizService with concept IDs enforced.
        Returns the public quiz representation (without answer keys).

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            concept_ids: List of concept IDs to focus on.
            language: Quiz language code (hi, en, kn).
            level: Learner level (beginner, intermediate, advanced).
            question_count: Number of questions (defaults based on
                concept count).

        Returns:
            A QuizPublic object (no answer keys exposed).
        """
        if not concept_ids:
            raise ValueError("At least one concept_id is required")

        if question_count is None:
            question_count = max(2, len(concept_ids) * 2)

        # Construct a topic focused on the weak concepts for retrieval
        topic = "Revision: " + ", ".join(concept_ids)

        internal, public = await self._quiz_service.generate_quiz(
            session_id=session_id,
            document_id=document_id,
            language=language,
            level=level,
            question_count=question_count,
            topic=topic,
            concept_ids=concept_ids,
        )

        return public

    # ------------------------------------------------------------------
    # Improvement tracking
    # ------------------------------------------------------------------

    async def track_improvement(
        self,
        *,
        session_id: str,
        document_id: str,
        concept_id: str,
    ) -> dict[str, Any]:
        """Track improvement for a concept before and after relearning.

        Compares performance in two windows separated by the most recent
        relearning event:

        - Before: attempts prior to the relearning event timestamp
        - After: attempts after the relearning event timestamp

        Records are grouped by distinct ``attempt_id`` so that a single
        quiz with multiple questions about the same concept counts as one
        attempt in both windows.

        Requires at least ``MIN_ATTEMPTS_BEFORE`` (3) distinct attempts
        before relearning and ``MIN_ATTEMPTS_AFTER`` (3) after relearning
        for a valid comparison. If either window falls short, returns
        an ``insufficient_data`` status.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            concept_id: Concept identifier.

        Returns:
            A dict with previous_accuracy, latest_accuracy,
            attempts_before, attempts_after, improvement_note, and status.

        Does not claim that relearning caused any observed improvement.
        """
        MIN_ATTEMPTS_BEFORE = 3
        MIN_ATTEMPTS_AFTER = 3

        # Step 1: Retrieve the most recent relearning event
        event = await self._quiz_repository.get_relearning_event(
            session_id=session_id,
            document_id=document_id,
            concept_id=concept_id,
        )

        # Step 2: Retrieve concept performance records
        records = await self._quiz_repository.get_concept_performance(
            session_id=session_id,
            document_id=document_id,
            concept_id=concept_id,
            limit=50,
        )

        if not records:
            return {
                "concept_id": concept_id,
                "previous_accuracy": None,
                "latest_accuracy": None,
                "attempts_before": 0,
                "attempts_after": 0,
                "improvement_note": "No performance data available.",
                "status": "insufficient_data",
            }

        # Step 3: Group records by distinct attempt_id
        attempts: dict[str, list[Any]] = {}
        for r in records:
            attempts.setdefault(r.attempt_id, []).append(r)

        # Build attempt summaries sorted by most recent created_at ascending
        attempt_summaries = []
        for aid, questions in attempts.items():
            correct = sum(1 for q in questions if q.is_correct)
            total = len(questions)
            accuracy = (correct / total * 100.0) if total > 0 else 0.0
            most_recent = max(q.created_at for q in questions)
            attempt_summaries.append({
                "attempt_id": aid,
                "accuracy": accuracy,
                "correct": correct,
                "total": total,
                "most_recent_created_at": most_recent,
            })

        # Sort ascending by created_at (oldest first) so "before" means older
        attempt_summaries.sort(
            key=lambda a: a["most_recent_created_at"]
        )

        total_attempts = len(attempt_summaries)

        if total_attempts < 2:
            return {
                "concept_id": concept_id,
                "previous_accuracy": None,
                "latest_accuracy": None,
                "attempts_before": total_attempts,
                "attempts_after": 0,
                "improvement_note": "Insufficient attempts for comparison.",
                "status": "insufficient_data",
            }

        # Step 4: Split by relearning event timestamp
        if event is not None:
            event_time = event.created_at
            before_attempts = [
                a for a in attempt_summaries
                if a["most_recent_created_at"] < event_time
            ]
            after_attempts = [
                a for a in attempt_summaries
                if a["most_recent_created_at"] >= event_time
            ]
        else:
            # No relearning event: fall back to midpoint split
            mid = total_attempts // 2
            before_attempts = attempt_summaries[:mid]
            after_attempts = attempt_summaries[mid:]

        # Step 4.5: Enforce minimum sample sizes before comparing
        if len(before_attempts) < MIN_ATTEMPTS_BEFORE or len(
            after_attempts
        ) < MIN_ATTEMPTS_AFTER:
            return {
                "concept_id": concept_id,
                "previous_accuracy": None,
                "latest_accuracy": None,
                "attempts_before": len(before_attempts),
                "attempts_after": len(after_attempts),
                "improvement_note": (
                    "Insufficient attempts for comparison: "
                    f"{len(before_attempts)} before "
                    f"(minimum {MIN_ATTEMPTS_BEFORE} required), "
                    f"{len(after_attempts)} after "
                    f"(minimum {MIN_ATTEMPTS_AFTER} required)."
                ),
                "status": "insufficient_data",
            }

        # Step 5: Calculate accuracy for each window (question-level)
        before_total = sum(a["total"] for a in before_attempts)
        before_correct = sum(a["correct"] for a in before_attempts)
        after_total = sum(a["total"] for a in after_attempts)
        after_correct = sum(a["correct"] for a in after_attempts)

        previous_accuracy = (
            before_correct / before_total * 100.0
            if before_total > 0
            else None
        )
        latest_accuracy = (
            after_correct / after_total * 100.0
            if after_total > 0
            else None
        )

        if previous_accuracy is None or latest_accuracy is None:
            improvement_note = "Insufficient data for comparison."
            status = "insufficient_data"
        elif latest_accuracy > previous_accuracy:
            improvement_note = "Performance improved after revision."
            status = "improved"
        elif latest_accuracy < previous_accuracy:
            improvement_note = "Performance decreased after revision."
            status = "declined"
        else:
            improvement_note = "Performance unchanged after revision."
            status = "unchanged"

        return {
            "concept_id": concept_id,
            "previous_accuracy": (
                round(previous_accuracy, 2) if previous_accuracy is not None
                else None
            ),
            "latest_accuracy": (
                round(latest_accuracy, 2) if latest_accuracy is not None
                else None
            ),
            "attempts_before": len(before_attempts),
            "attempts_after": len(after_attempts),
            "improvement_note": improvement_note,
            "status": status,
        }

    # ------------------------------------------------------------------
    # Full analysis: identify weak concepts with details
    # ------------------------------------------------------------------

    async def analyze_concepts(
        self,
        *,
        session_id: str,
        document_id: str,
    ) -> list[ConceptPerformanceAnalysis]:
        """Analyze all concepts for a session-document pair.

        Returns detailed performance analysis for every concept that
        has attempt records.
        """
        grouped_raw = await self._repository.get_all_concepts_performance(
            session_id=session_id,
            document_id=document_id,
        )
        # Merge concept ids that are known aliases of the same concept
        # (e.g. "simple_machines_levers" and "lever_classes").
        grouped: dict[str, list[Any]] = {}
        for cid, records in grouped_raw.items():
            cid = canonicalize_concept_id(cid)
            grouped.setdefault(cid, []).extend(records)

        # Resolve student-facing concept titles before building the
        # frozen analysis models.
        title_map = await self._quiz_repository.get_concept_titles(
            concept_ids=list(grouped.keys()),
        )

        analyses: list[ConceptPerformanceAnalysis] = []
        for concept_id, records in grouped.items():
            record_dicts = [
                {
                    "attempt_id": r.attempt_id,
                    "is_correct": r.is_correct,
                    "created_at": r.created_at.isoformat(),
                }
                for r in records
            ]

            analysis = self._analyzer.analyze_concept(
                session_id=session_id,
                document_id=document_id,
                concept_id=concept_id,
                records=record_dicts,
            )

            analyses.append(
                ConceptPerformanceAnalysis(
                    session_id=analysis["session_id"],
                    document_id=analysis["document_id"],
                    concept_id=analysis["concept_id"],
                    concept_title=title_map.get(concept_id, concept_id),
                    total_attempts=analysis["total_attempts"],
                    correct_attempts=analysis["correct_attempts"],
                    incorrect_attempts=analysis["incorrect_attempts"],
                    accuracy=analysis["accuracy"],
                    recent_attempts=analysis["recent_attempts"],
                    recent_correct=analysis["recent_correct"],
                    recent_accuracy=analysis["recent_accuracy"],
                    status=analysis["status"],
                    most_recent_attempt_at=analysis["most_recent_attempt_at"],
                )
            )

        return analyses
