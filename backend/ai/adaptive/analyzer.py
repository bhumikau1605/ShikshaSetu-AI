"""Deterministic concept performance analyzer for weak concept detection.

Analyzes persisted concept_performance records from Phase 6 to identify
concepts that need revision. Classification is purely deterministic —
no LLM calls are made.

Classification thresholds (MVP):
- At least 3 distinct quiz attempts required for any classification.
- Recent accuracy below 60% → needs_revision.
- Recent accuracy at or above 60% → satisfactory.
- Fewer than 3 distinct attempts → insufficient_data.

Recent window: up to 5 most recent distinct attempts per concept.

Attempt counting: records are grouped by distinct ``attempt_id``. A single
quiz containing multiple questions about the same concept counts as one
attempt, not one per question.
"""

from __future__ import annotations

from dataclasses import dataclass

# MVP thresholds, configurable via constructor.
MIN_ATTEMPTS = 3
RECENT_WINDOW = 5
WEAK_ACCURACY_THRESHOLD = 60.0  # below this → needs_revision


class ConceptPerformanceAnalyzer:
    """Analyzes concept performance records to detect weak concepts.

    The analyzer is stateless and receives performance records through
    its methods. Classification is deterministic and configurable.

    Attempt counting is done by distinct ``attempt_id`` so that a quiz
    with multiple questions about the same concept counts as one attempt.
    """

    def __init__(
        self,
        *,
        min_attempts: int = MIN_ATTEMPTS,
        recent_window: int = RECENT_WINDOW,
        weak_accuracy_threshold: float = WEAK_ACCURACY_THRESHOLD,
    ) -> None:
        if min_attempts < 1:
            raise ValueError("min_attempts must be >= 1")
        if recent_window < 1:
            raise ValueError("recent_window must be >= 1")
        if not 0.0 <= weak_accuracy_threshold <= 100.0:
            raise ValueError("weak_accuracy_threshold must be between 0 and 100")

        self._min_attempts = min_attempts
        self._recent_window = recent_window
        self._weak_accuracy_threshold = weak_accuracy_threshold

    @property
    def min_attempts(self) -> int:
        return self._min_attempts

    @property
    def recent_window(self) -> int:
        return self._recent_window

    @property
    def weak_accuracy_threshold(self) -> float:
        return self._weak_accuracy_threshold

    @staticmethod
    def _group_by_attempt(
        records: list[dict],
    ) -> dict[str, list[dict]]:
        """Group flat performance records by distinct ``attempt_id``."""
        attempts: dict[str, list[dict]] = {}
        for r in records:
            attempts.setdefault(r["attempt_id"], []).append(r)
        return attempts

    @staticmethod
    def _attempt_summary(attempt_id: str, questions: list[dict]) -> dict:
        """Compute accuracy and timing summary for one attempt."""
        correct = sum(1 for q in questions if q["is_correct"])
        total = len(questions)
        accuracy = (correct / total * 100.0) if total > 0 else 0.0
        most_recent = max(q["created_at"] for q in questions) if questions else ""
        return {
            "attempt_id": attempt_id,
            "accuracy": accuracy,
            "correct": correct,
            "total": total,
            "most_recent_created_at": most_recent,
        }

    def analyze_concept(
        self,
        *,
        session_id: str,
        document_id: str,
        concept_id: str,
        records: list[dict],
    ) -> dict:
        """Analyze performance for a single concept.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            concept_id: Concept identifier.
            records: List of performance record dicts with keys:
                attempt_id, is_correct, created_at.

        Returns:
            A ConceptPerformanceAnalysis-compatible dict with keys:
            session_id, document_id, concept_id, total_attempts,
            correct_attempts, incorrect_attempts, accuracy,
            recent_attempts, recent_correct, recent_accuracy, status,
            most_recent_attempt_at.

        Attempt counting groups records by distinct ``attempt_id`` so a
        quiz with multiple questions about the same concept counts as one
        attempt.
        """
        attempts = self._group_by_attempt(records)

        # Build attempt summaries sorted by most_recent_created_at descending
        attempt_summaries = [
            self._attempt_summary(aid, qs) for aid, qs in attempts.items()
        ]
        attempt_summaries.sort(
            key=lambda a: a["most_recent_created_at"], reverse=True
        )

        total_attempts = len(attempt_summaries)

        if total_attempts == 0:
            return {
                "session_id": session_id,
                "document_id": document_id,
                "concept_id": concept_id,
                "total_attempts": 0,
                "correct_attempts": 0,
                "incorrect_attempts": 0,
                "accuracy": 0.0,
                "recent_attempts": 0,
                "recent_correct": 0,
                "recent_accuracy": 0.0,
                "status": "insufficient_data",
                "most_recent_attempt_at": None,
            }

        # Overall accuracy across all attempts (question-level granularity)
        overall_total = sum(a["total"] for a in attempt_summaries)
        overall_correct = sum(a["correct"] for a in attempt_summaries)
        accuracy = (
            (overall_correct / overall_total * 100.0) if overall_total > 0 else 0.0
        )

        # Recent window: top N most recent distinct attempts
        recent_attempts_list = attempt_summaries[: self._recent_window]
        recent_attempts_count = len(recent_attempts_list)
        recent_total = sum(a["total"] for a in recent_attempts_list)
        recent_correct = sum(a["correct"] for a in recent_attempts_list)
        recent_accuracy = (
            (recent_correct / recent_total * 100.0) if recent_total > 0 else 0.0
        )

        # Count attempts where all questions were correct (100% attempt accuracy)
        correct_attempts = sum(
            1 for a in attempt_summaries if a["accuracy"] == 100.0
        )
        incorrect_attempts = total_attempts - correct_attempts

        # Classification based on distinct attempt count
        if total_attempts < self._min_attempts:
            status = "insufficient_data"
        elif recent_accuracy < self._weak_accuracy_threshold:
            status = "needs_revision"
        else:
            status = "satisfactory"

        return {
            "session_id": session_id,
            "document_id": document_id,
            "concept_id": concept_id,
            "total_attempts": total_attempts,
            "correct_attempts": correct_attempts,
            "incorrect_attempts": incorrect_attempts,
            "accuracy": round(accuracy, 2),
            "recent_attempts": recent_attempts_count,
            "recent_correct": recent_correct,
            "recent_accuracy": round(recent_accuracy, 2),
            "status": status,
            "most_recent_attempt_at": attempt_summaries[0]["most_recent_created_at"]
            if attempt_summaries
            else None,
        }

    def identify_weak_concepts(
        self,
        *,
        session_id: str,
        document_id: str,
        concept_records: dict[str, list[dict]],
    ) -> list[dict]:
        """Identify concepts needing revision across all concepts.

        Args:
            session_id: Application session identifier.
            document_id: Source document identifier.
            concept_records: Mapping of concept_id → list of performance
                record dicts (sorted by created_at descending).

        Returns:
            A list of weak concept dicts, each containing:
            concept_id, status, recent_accuracy, total_attempts,
            priority (1 = highest priority based on lowest accuracy).
        """
        weak_concepts: list[dict] = []

        for concept_id, records in concept_records.items():
            analysis = self.analyze_concept(
                session_id=session_id,
                document_id=document_id,
                concept_id=concept_id,
                records=records,
            )

            if analysis["status"] == "needs_revision":
                weak_concepts.append(
                    {
                        "concept_id": concept_id,
                        "status": analysis["status"],
                        "recent_accuracy": analysis["recent_accuracy"],
                        "total_attempts": analysis["total_attempts"],
                    }
                )

        # Sort by recent_accuracy ascending (lowest accuracy = highest priority)
        weak_concepts.sort(key=lambda c: c["recent_accuracy"])

        for idx, concept in enumerate(weak_concepts):
            concept["priority"] = idx + 1

        return weak_concepts
