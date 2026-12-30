"""Dual-signal weak concept combination (quiz + tutor conversation).

Pure, deterministic logic that merges:

- quiz-based weak concepts (existing thresholds: >=3 distinct attempts,
  recent accuracy <60%, 5-attempt window), and
- tutor conversation confusion signals (explicit confusion statements,
  clarification requests, failed concept checks — see
  ``app.services.learning_signal_service``).

Rules (deterministic, no LLM):
- Quiz-only weakness keeps the existing strict thresholds.
- Tutor-only weakness requires repeated evidence: total signal strength
  >= 1.5 (e.g. two explicit confusion statements, or an explicit one
  plus a clarification request).
- Combined evidence: at least one tutor signal (strength >= 1.0) AND
  existing quiz performance below 60% (with at least one attempt)
  identifies the concept as weak — the student does not need to fail a
  full 3-attempt quiz before receiving targeted help.
- Ordinary questions never create tutor signals, so asking questions
  alone never marks a student weak.
- Each weak concept carries its evidence and a confidence level.
"""

from __future__ import annotations

from typing import Any

# Minimum accumulated tutor signal strength for tutor-only weakness.
TUTOR_WEAK_SCORE_THRESHOLD = 1.5
# Minimum signal strength to combine with low quiz accuracy (<60%).
TUTOR_COMBINED_SCORE_THRESHOLD = 1.0
QUIZ_LOW_ACCURACY = 60.0


def combine_weak_concepts(
    *,
    quiz_weak: list[dict[str, Any]],
    tutor_signals: dict[str, dict[str, Any]] | None,
    analyses: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """Combine quiz-based weak concepts with tutor confusion signals.

    Args:
        quiz_weak: Output of
            ``ConceptPerformanceAnalyzer.identify_weak_concepts``
            (concept_id, status, recent_accuracy, total_attempts).
        tutor_signals: Aggregated tutor signals per concept:
            ``{concept_id: {count, score, latest_type, latest_evidence,
            latest_at, types}}``.
        analyses: ``analyze_concept`` results by concept id (quiz data).

    Returns:
        Enriched weak concept dicts with keys: concept_id, status,
        recent_accuracy, total_attempts, tutor_signals, evidence,
        confidence, priority (1 = highest).
    """
    tutor_signals = tutor_signals or {}
    quiz_weak_by_id = {c["concept_id"]: c for c in quiz_weak}

    combined: list[dict[str, Any]] = []
    for concept_id in set(quiz_weak_by_id) | set(tutor_signals):
        analysis = analyses.get(concept_id) or {}
        attempts = int(analysis.get("total_attempts", 0) or 0)
        recent_accuracy = float(analysis.get("recent_accuracy", 0.0) or 0.0)

        quiz_flagged = concept_id in quiz_weak_by_id
        signal = tutor_signals.get(concept_id) or {}
        tutor_count = int(signal.get("count", 0) or 0)
        tutor_score = float(signal.get("score", 0.0) or 0.0)

        tutor_flagged = tutor_score >= TUTOR_WEAK_SCORE_THRESHOLD or (
            tutor_score >= TUTOR_COMBINED_SCORE_THRESHOLD
            and attempts >= 1
            and recent_accuracy < QUIZ_LOW_ACCURACY
        )

        if not (quiz_flagged or tutor_flagged):
            continue

        evidence: list[str] = []
        if attempts >= 1:
            evidence.append(
                f"Quiz: {recent_accuracy:.0f}% recent accuracy across "
                f"{attempts} attempt(s)"
            )
        if tutor_count:
            types = ", ".join(signal.get("types") or []) or "confusion"
            evidence.append(
                f"Tutor chat: {tutor_count} confusion signal(s) ({types})"
            )

        if quiz_flagged and tutor_count:
            confidence = "high"
        elif quiz_flagged:
            confidence = "medium"
        elif tutor_score >= 2.0:
            confidence = "medium"
        else:
            confidence = "low"

        combined.append(
            {
                "concept_id": concept_id,
                "status": "needs_revision",
                "recent_accuracy": round(recent_accuracy, 2),
                "total_attempts": attempts,
                "tutor_signals": tutor_count,
                "evidence": evidence,
                "confidence": confidence,
                # For sorting: quiz-flagged concepts first, then lowest
                # recent accuracy, then strongest tutor evidence.
                "_sort_key": (
                    0 if quiz_flagged else 1,
                    recent_accuracy,
                    -tutor_score,
                ),
            }
        )

    combined.sort(key=lambda c: c["_sort_key"])
    for idx, concept in enumerate(combined):
        concept.pop("_sort_key", None)
        concept["priority"] = idx + 1

    return combined
