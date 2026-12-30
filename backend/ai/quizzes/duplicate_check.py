"""Lightweight semantic duplicate detection for quiz questions.

Used to keep repeated quiz generations for the same document free of
substantially duplicate questions. The check is lexical (token-set
overlap) on normalized question text; it deliberately does NOT use
concept ids, so two questions that test the same concept from
different angles are still allowed.
"""

from __future__ import annotations

import re

_STOPWORDS = frozenset(
    {
        "a", "an", "the", "is", "are", "was", "were", "be", "been",
        "being", "of", "to", "in", "on", "for", "with", "at", "by",
        "and", "or", "but", "if", "then", "than", "so", "as", "it",
        "its", "this", "that", "these", "those", "what", "which",
        "who", "whom", "how", "why", "when", "where", "do", "does",
        "did", "have", "has", "had", "can", "could", "will",
        "would", "should", "may", "might", "must", "not", "no",
        "yes", "from", "into", "over", "under", "about", "between",
        "through", "during", "before", "after", "above", "below",
        "up", "down", "out", "off", "again", "further", "once",
        "here", "there", "all", "any", "each", "few", "more",
        "most", "other", "some", "such", "only", "own", "same",
        "too", "very",
    }
)

DEFAULT_DUPLICATE_THRESHOLD = 0.85


def normalize_question_text(text: str) -> set[str]:
    """Return the significant token set of a question text."""
    tokens = re.findall(r"[a-z0-9]+", (text or "").lower())
    return {t for t in tokens if t not in _STOPWORDS and len(t) >= 2}


def question_similarity(a: str, b: str) -> float:
    """Jaccard similarity of the normalized token sets of two texts."""
    ta = normalize_question_text(a)
    tb = normalize_question_text(b)
    if not ta and not tb:
        return 0.0
    if not ta or not tb:
        return 0.0
    inter = len(ta & tb)
    union = len(ta | tb)
    if union == 0:
        return 0.0
    return inter / union


def is_duplicate_question(
    new_text: str,
    previous_texts: list[str],
    threshold: float = DEFAULT_DUPLICATE_THRESHOLD,
) -> bool:
    """Check whether ``new_text`` substantially duplicates any
    previous question text.

    Same-concept-different-angle questions are NOT duplicates.
    The threshold is deliberately high (0.85) so that questions
    which only share a concept but differ in wording are not
    rejected.
    """
    new_tokens = normalize_question_text(new_text)
    if not new_tokens:
        return False
    for prev in previous_texts:
        prev_tokens = normalize_question_text(prev)
        if not prev_tokens:
            continue
        if question_similarity(new_text, prev) >= threshold:
            return True
    return False


def find_duplicate_questions(
    questions: list[str],
    previous_texts: list[str],
    threshold: float = DEFAULT_DUPLICATE_THRESHOLD,
) -> list[int]:
    """Return indices of ``questions`` that duplicate a previous text."""
    return [
        i
        for i, q in enumerate(questions)
        if is_duplicate_question(q, previous_texts, threshold=threshold)
    ]
