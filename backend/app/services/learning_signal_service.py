"""Tutor conversation learning signals (dual-signal adaptive learning).

Captures student confusion/difficulty evidence from tutor conversations
so adaptive learning can identify weak concepts from BOTH quiz
performance and conversational signals.

Design:
- Signals are stored in the ``learning_signals`` table, scoped by
  session + document + concept.
- Detection combines deterministic phrase matching (explicit confusion /
  clarification requests, English + Hindi/Hinglish) with the LLM pace
  assessment signal (``confused`` / ``wrong``) produced elsewhere.
- Signals are NOT created for ordinary questions — only for explicit
  confusion statements, clarification requests, and failed answers.
- Concept association: the concept id is resolved against the concepts
  actually known for the document (quiz question concepts and concept
  performance records), falling back to the pace topic id.
"""

from __future__ import annotations

import logging
import re
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session

logger = logging.getLogger(__name__)

# Explicit concept aliases: tutor-signal concept ids that genuinely
# refer to the same concept as a quiz concept id. Maps alias -> canonical.
# Unrelated concepts are never conflated via this map.
CONCEPT_ALIASES: dict[str, str] = {
    # "simple_machines_levers" (tutor signals) is the same subject as
    # the quiz concept "lever_classes".
    "simple_machines_levers": "lever_classes",
}


def canonicalize_concept_id(concept_id: str | None) -> str | None:
    """Map a known alias id to its canonical concept id (idempotent)."""
    if not concept_id:
        return concept_id
    seen = set()
    cid = concept_id
    while cid in CONCEPT_ALIASES and cid not in seen:
        seen.add(cid)
        cid = CONCEPT_ALIASES[cid]
    return cid

# ---------------------------------------------------------------------------
# Deterministic confusion detection (English + Hindi/Hinglish)
# ---------------------------------------------------------------------------

# (pattern, signal_type, strength). Matched case-insensitively.
_CONFUSION_PATTERNS: list[tuple[re.Pattern[str], str, float]] = [
    # --- explicit confusion ---
    (re.compile(r"\b(?:i\s+)?(?:do not|don'?t|dont|didn'?t|did not)\s+(?:understand|get it|get this|get\b)", re.I), "explicit_confusion", 1.0),
    (re.compile(r"\b(?:didn'?t|did not|couldn'?t|could not|can'?t|cannot)\s+(?:understand|get it)\b", re.I), "explicit_confusion", 1.0),
    (re.compile(r"\b(?:i\s*am|i'?m|so|really|still|very|quite)\s+confused\b", re.I), "explicit_confusion", 1.0),
    (re.compile(r"\bconfused about\b", re.I), "explicit_confusion", 1.0),
    (re.compile(r"\b(?:not|un)\s*clear\b|\bunclear\b", re.I), "explicit_confusion", 0.9),
    (re.compile(r"\bdoesn'?t make sense\b|\bdoes not make sense\b|\bmakes no sense\b", re.I), "explicit_confusion", 1.0),
    (re.compile(r"\bno idea (?:what|how|why)\b", re.I), "explicit_confusion", 0.7),
    # Hinglish / Hindi
    (re.compile(r"samajh?\s*(?:nahi+n?|nahin)\s*(?:aaya|aya|aayi|aaya hai|hua|hui|hai)?", re.I), "explicit_confusion", 1.0),
    (re.compile(r"(?:nahi+n?|nahin)\s+samajh", re.I), "explicit_confusion", 1.0),
    (re.compile(r"(?:confuse|confused)\s*(?:ho\s*(?:gaya|gayi|gaya\s*hu|hua|hu)|hua|hui)", re.I), "explicit_confusion", 1.0),
    (re.compile(r"(?:clear|samajh)\s+nahi+n?\s+(?:hua|hui|aaya|aya)", re.I), "explicit_confusion", 1.0),
    # --- memory / difficulty expressions (natural phrasing) ---
    (re.compile(r"\b(?:can'?t|cannot|can not|unable to)\s+remember\b", re.I), "explicit_confusion", 0.9),
    (re.compile(r"\b(?:keep|keeps|am|i'?m|always)\s+forgetting\b|\bforget\s+(?:how|what|this|it)\b", re.I), "explicit_confusion", 0.9),
    (re.compile(r"\bstruggl(?:e|es|ing)\s+(?:with|to understand|to grasp)\b", re.I), "explicit_confusion", 0.9),
    (re.compile(r"\b(?:haven'?t|hasn'?t|have not|has not|not|never)\s+understood\b", re.I), "explicit_confusion", 0.95),
    (re.compile(r"\b(?:don'?t|dont|do not)\s+(?:really\s+)?(?:follow|recall)\b", re.I), "explicit_confusion", 0.7),
    (re.compile(r"\bnot\s+(?:getting|understanding)\s+(?:it|this)\b", re.I), "explicit_confusion", 0.85),
    # --- clarification requests (weaker signal) ---
    (re.compile(r"\bexplain\b.*\b(?:again|simpler|more simply|simply|differently|in simple words|in easy words|slowly|step by step)\b", re.I), "requested_clarification", 0.8),
    (re.compile(r"\b(?:again|repeat|re-explain)\b.*\b(?:explain|samjhao|samjhaao)\b", re.I), "requested_clarification", 0.8),
    (re.compile(r"\b(?:phir se|dobara|ek baar aur)\s*(?:samjhao|samjhaao|explain|batao)", re.I), "requested_clarification", 0.8),
    (re.compile(r"\bstill\s+(?:don'?t|dont|do not|not|confused|don'?t get|dont get)\b", re.I), "requested_clarification", 0.9),
    (re.compile(r"\b(?:another|different|easier|simpler)\s+(?:example|explanation|way)\b", re.I), "requested_clarification", 0.6),
    (re.compile(r"\b(?:i'?m|i am)\s+(?:still\s+)?(?:lost|stuck)\b", re.I), "explicit_confusion", 0.9),
]


def detect_explicit_confusion(text_value: str) -> dict[str, Any] | None:
    """Return the strongest deterministic confusion signal in a message.

    Ordinary questions (``"what is X?"``) are never matched — only
    explicit confusion statements, clarification requests, and
    expressions of not understanding.

    Returns:
        ``{"signal_type", "strength", "phrase"}`` or None.
    """
    if not text_value:
        return None
    best: dict[str, Any] | None = None
    for pattern, signal_type, strength in _CONFUSION_PATTERNS:
        m = pattern.search(text_value)
        if m:
            candidate = {
                "signal_type": signal_type,
                "strength": strength,
                "phrase": m.group(0)[:80],
            }
            if best is None or candidate["strength"] > best["strength"]:
                best = candidate
    return best


# ---------------------------------------------------------------------------
# Table bootstrap
# ---------------------------------------------------------------------------

_TABLE_ENSURED = False

_LEARNING_SIGNALS_DDL = (
    """
    CREATE TABLE IF NOT EXISTS learning_signals (
        id SERIAL PRIMARY KEY,
        learner_id VARCHAR(64) NOT NULL DEFAULT 'default',
        session_id VARCHAR(64) NOT NULL,
        document_id VARCHAR(64) NOT NULL DEFAULT '',
        concept_id VARCHAR(128) NOT NULL,
        source VARCHAR(32) NOT NULL DEFAULT 'tutor',
        signal_type VARCHAR(48) NOT NULL,
        strength DOUBLE PRECISION NOT NULL DEFAULT 1.0,
        evidence TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_learning_signals_lookup
    ON learning_signals (session_id, document_id, concept_id)
    """,
)


async def ensure_learning_signals_table(session: AsyncSession | None = None) -> None:
    """Create the learning_signals table if it does not exist (idempotent).

    Matches Alembic migration ``0004_learning_signals``. When ``session``
    is provided the DDL runs on that session (used by tests against the
    disposable test database) without touching the module-level cache.
    """
    global _TABLE_ENSURED
    if session is not None:
        for ddl in _LEARNING_SIGNALS_DDL:
            await session.execute(text(ddl))
        return
    if _TABLE_ENSURED:
        return
    async for db_session in get_session():
        for ddl in _LEARNING_SIGNALS_DDL:
            await db_session.execute(text(ddl))
    _TABLE_ENSURED = True


# ---------------------------------------------------------------------------
# Concept resolution
# ---------------------------------------------------------------------------

_GENERIC_TOPICS = frozenset({"", "general", "general_overview", "unknown", "other"})


def _normalize_slug(raw: str | None) -> str:
    return re.sub(r"[^a-z0-9]+", "_", (raw or "").strip().lower()).strip("_")[:64]


def _slug_tokens(concept_id: str) -> list[str]:
    return [t for t in re.split(r"[_\- ]+", concept_id.lower()) if len(t) >= 3]


def _token_matches(a: str, b: str) -> bool:
    """Fuzzy token equality: singular/plural and prefix tolerant.

    ``levers`` ~ ``lever``, ``classes`` ~ ``class``, ``encoding`` ~
    ``encoded`` (prefix, min length 4). Keeps distinct concepts apart
    (``pulley`` does NOT match ``lever``).
    """
    if not a or not b:
        return False
    if a == b:
        return True
    # singular/plural tolerance
    if a.rstrip("s") == b.rstrip("s") and min(len(a), len(b)) >= 4:
        return True
    # prefix tolerance (e.g. "encoding" vs "encoded")
    shorter, longer = (a, b) if len(a) <= len(b) else (b, a)
    if len(shorter) >= 4 and longer.startswith(shorter):
        return True
    return False


def _fuzzy_overlap_score(hint_tokens: list[str], candidate_tokens: list[str]) -> int:
    """Count fuzzy-matching tokens between a hint and a known concept."""
    matched = 0
    for ht in hint_tokens:
        if any(_token_matches(ht, ct) for ct in candidate_tokens):
            matched += 1
    return matched


def resolve_concept_id(
    known_concept_ids: list[str],
    *,
    message_text: str,
    topic_hint: str | None = None,
) -> str | None:
    """Associate a confusion signal with a concept id.

    Resolution order:
    1. Exact (normalised) match of the pace/tutor topic hint against
       concepts known for the document.
    2. Token containment: a known concept whose tokens all appear in the
       student message + tutor reply (longest match wins).
    3. Fuzzy hint matching: reuse an existing concept when the pace
       topic hint shares meaning-bearing tokens with it (singular/
       plural/prefix tolerant), so the tutor taxonomy stays consistent
       with the quiz taxonomy for the same subject.
    4. The pace topic hint itself (if it is a meaningful, non-generic id).
    5. None — no reliable association; the signal is not recorded.

    Never returns placeholder ids (topic_0, concept_<hash>, ...).
    """
    hint = _normalize_slug(topic_hint)
    known = [c for c in known_concept_ids if c]
    known_norm = {_normalize_slug(c): c for c in known}
    message_lower = (message_text or "").lower()

    # 0. Explicit alias resolution: if the hint is an alias of a known
    #    concept, return the canonical id. Conversely, if the hint is
    #    a canonical id but only an alias is known, return the alias.
    if hint:
        target = CONCEPT_ALIASES.get(hint)
        if target and target in known_norm:
            return known_norm[target]
        for cid in known:
            if CONCEPT_ALIASES.get(cid) == hint:
                return cid

    # 1. Exact hint match.
    if hint and hint in known_norm:
        return known_norm[hint]

    # 2. Token containment against the message/tutor context.
    best: tuple[int, str] | None = None
    for cid in known:
        tokens = _slug_tokens(cid)
        if not tokens:
            continue
        if all(tok in message_lower for tok in tokens):
            score = sum(len(t) for t in tokens)
            if best is None or score > best[0]:
                best = (score, cid)
    if best is not None:
        return best[1]

    # 3. Fuzzy hint matching against known concepts. Only accept a clear,
    # unique best overlap so unrelated concepts are never conflated.
    if hint:
        hint_tokens = _slug_tokens(hint)
        if hint_tokens:
            scored: list[tuple[int, str]] = []
            for cid in known:
                cand_tokens = _slug_tokens(cid)
                if not cand_tokens:
                    continue
                score = _fuzzy_overlap_score(hint_tokens, cand_tokens)
                if score > 0:
                    scored.append((score, cid))
            if scored:
                scored.sort(key=lambda item: (item[0], len(item[1])), reverse=True)
                top_score = scored[0][0]
                # Require at least half of the candidate's tokens to match
                # and a unique winner (no ambiguous tie at the top score).
                winners = [c for s, c in scored if s == top_score]
                cand_tokens = _slug_tokens(winners[0])
                if len(winners) == 1 and top_score >= max(1, (len(cand_tokens) + 1) // 2):
                    return winners[0]

    # 4. Fall back to a meaningful pace topic hint (not a placeholder).
    if hint and hint not in _GENERIC_TOPICS:
        if not re.fullmatch(r"(topic|concept|q|question|id)_?\d+", hint) and not re.fullmatch(
            r"concept_[0-9a-f]{8}", hint
        ):
            return hint

    return None


async def get_document_concept_ids(
    session_id: str | None,
    document_id: str | None,
) -> list[str]:
    """Collect the concept ids known for a session/document.

    Sources: persisted quiz concept performance + quiz questions for the
    document. Used both for concept resolution and as pace-prompt hints.
    """
    ids: set[str] = set()
    async for session in get_session():
        if session_id and document_id:
            r1 = await session.execute(
                text(
                    """
                    SELECT DISTINCT concept_id
                    FROM concept_performance
                    WHERE session_id = :sid AND document_id = :doc
                    """
                ),
                {"sid": session_id, "doc": document_id},
            )
            ids.update(row["concept_id"] for row in r1.mappings().all() if row["concept_id"])

        if document_id:
            r2 = await session.execute(
                text(
                    """
                    SELECT DISTINCT qq.concept_id
                    FROM quiz_questions qq
                    JOIN quizzes q ON q.quiz_id = qq.quiz_id
                    WHERE q.document_id = :doc
                    """
                ),
                {"doc": document_id},
            )
            ids.update(row["concept_id"] for row in r2.mappings().all() if row["concept_id"])
    return sorted(ids)


async def get_document_id_for_session(session_id: str) -> str | None:
    """Resolve the document id linked to a session (documents.session_id)."""
    async for session in get_session():
        result = await session.execute(
            text(
                """
                SELECT document_id FROM documents
                WHERE session_id = :sid
                ORDER BY created_at DESC
                LIMIT 1
                """
            ),
            {"sid": session_id},
        )
        row = result.mappings().first()
    return row["document_id"] if row else None


# ---------------------------------------------------------------------------
# Recording + aggregation
# ---------------------------------------------------------------------------


async def record_learning_signal(
    *,
    learner_id: str,
    session_id: str,
    document_id: str,
    concept_id: str,
    signal_type: str,
    strength: float,
    evidence: str,
    source: str = "tutor",
) -> None:
    await ensure_learning_signals_table()
    async for session in get_session():
        await session.execute(
            text(
                """
                INSERT INTO learning_signals
                    (learner_id, session_id, document_id, concept_id, source,
                     signal_type, strength, evidence)
                VALUES
                    (:learner_id, :session_id, :document_id, :concept_id, :source,
                     :signal_type, :strength, :evidence)
                """
            ),
            {
                "learner_id": learner_id,
                "session_id": session_id,
                "document_id": document_id,
                "concept_id": concept_id,
                "source": source,
                "signal_type": signal_type,
                "strength": float(strength),
                "evidence": (evidence or "")[:400],
            },
        )


async def record_tutor_signal_from_turn(
    *,
    learner_id: str,
    session_id: str,
    user_message: str,
    assistant_reply: str = "",
    pace_signal: str | None = None,
    pace_topic: str | None = None,
    misconception: str | None = None,
) -> bool:
    """Record a tutor learning signal for one conversation turn, if any.

    Combines:
    - deterministic explicit confusion detection on the student message
    - the LLM pace assessment (``confused`` / ``wrong``)

    Returns True if a signal was recorded.
    """
    try:
        document_id = await get_document_id_for_session(session_id)
        if not document_id:
            return False

        explicit = detect_explicit_confusion(user_message)
        if explicit is not None:
            signal_type = explicit["signal_type"]
            strength = explicit["strength"]
            evidence = user_message.strip()[:280]
        elif pace_signal == "confused":
            signal_type = "llm_confused"
            strength = 0.9
            evidence = (misconception or user_message).strip()[:280]
        elif pace_signal == "wrong":
            signal_type = "failed_check"
            strength = 0.95
            evidence = (misconception or user_message).strip()[:280]
        else:
            # Ordinary questions / neutral / partial → NOT a confusion signal.
            return False

        known = await get_document_concept_ids(session_id, document_id)
        concept_id = resolve_concept_id(
            known,
            message_text=f"{user_message}\n{assistant_reply[:400]}",
            topic_hint=pace_topic,
        )
        if not concept_id:
            return False

        await record_learning_signal(
            learner_id=learner_id,
            session_id=session_id,
            document_id=document_id,
            concept_id=concept_id,
            signal_type=signal_type,
            strength=strength,
            evidence=evidence,
        )
        return True
    except Exception as exc:  # noqa: BLE001 — signals must never break chat
        logger.warning("Tutor signal recording skipped: %s", exc)
        return False


async def get_relearning_context(
    session_id: str,
    document_id: str,
    concept_id: str,
) -> dict[str, Any]:
    """Collect prior explanations + confusion evidence for a concept.

    Returns:
        ``{"previous_explanation": str | None, "confusion_evidence": list[str]}``
    """
    import re as _re

    title_tokens = [
        t for t in _re.split(r"[_\- ]+", concept_id.lower()) if len(t) >= 3
    ]
    previous_parts: list[str] = []
    evidence: list[str] = []
    try:
        await ensure_learning_signals_table()
        async for session in get_session():
            result = await session.execute(
                text(
                    """
                    SELECT content FROM messages
                    WHERE session_id = :sid AND role = 'assistant'
                    ORDER BY id DESC LIMIT 60
                    """
                ),
                {"sid": session_id},
            )
            for row in result.mappings().all():
                content = row["content"] or ""
                lower = content.lower()
                if any(tok in lower for tok in title_tokens):
                    if len(content.strip()) > 40:
                        previous_parts.append(content.strip()[:500])
                    if len(previous_parts) >= 2:
                        break

            sig_result = await session.execute(
                text(
                    """
                    SELECT evidence FROM learning_signals
                    WHERE session_id = :sid AND document_id = :doc
                      AND concept_id = :cid
                    ORDER BY created_at DESC LIMIT 5
                    """
                ),
                {"sid": session_id, "doc": document_id, "cid": concept_id},
            )
            evidence = [
                row["evidence"] for row in sig_result.mappings().all() if row["evidence"]
            ]
    except Exception as exc:  # noqa: BLE001 — context is best-effort
        logger.warning("Relearning context retrieval skipped: %s", exc)

    return {
        "previous_explanation": (
            "\n---\n".join(reversed(previous_parts)) if previous_parts else None
        ),
        "confusion_evidence": evidence,
    }


async def get_tutor_signal_summary(
    session_id: str,
    document_id: str,
) -> dict[str, dict[str, Any]]:
    """Aggregate tutor signals per concept for a session-document pair.

    Returns:
        ``{concept_id: {count, score, latest_type, latest_evidence,
        latest_at, types}}``.
    """
    summary: dict[str, dict[str, Any]] = {}
    try:
        await ensure_learning_signals_table()
        async for session in get_session():
            result = await session.execute(
                text(
                    """
                    SELECT concept_id, signal_type, strength, evidence, created_at
                    FROM learning_signals
                    WHERE session_id = :sid AND document_id = :doc AND source = 'tutor'
                    ORDER BY created_at ASC
                    """
                ),
                {"sid": session_id, "doc": document_id},
            )
            rows = result.mappings().all()
    except Exception as exc:  # noqa: BLE001
        logger.warning("Could not load tutor signals: %s", exc)
        return {}

    for row in rows:
        cid = canonicalize_concept_id(row["concept_id"])
        entry = summary.setdefault(
            cid,
            {
                "count": 0,
                "score": 0.0,
                "latest_type": "",
                "latest_evidence": "",
                "latest_at": None,
                "types": [],
            },
        )
        entry["count"] += 1
        entry["score"] = round(entry["score"] + float(row["strength"] or 0.0), 3)
        entry["latest_type"] = row["signal_type"]
        entry["latest_evidence"] = row["evidence"] or ""
        entry["latest_at"] = row["created_at"]
        if row["signal_type"] not in entry["types"]:
            entry["types"].append(row["signal_type"])
    return summary
