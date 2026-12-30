"""Per-topic adaptive student pace engine using Bayesian Knowledge Tracing (BKT) (PostgreSQL + SQLAlchemy async)."""

from __future__ import annotations

import json
import logging
import re
from typing import Any, Literal

from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import AsyncSession, get_session
from app.services.learning_signal_service import canonicalize_concept_id
from app.services.llm import generate_json_async

logger = logging.getLogger(__name__)

# Standard literature defaults for fresh deployments (no training logs yet).
BKT_PRIOR = 0.30     # P(L0): initial mastery for an unseen topic
BKT_LEARN = 0.15     # P(T): probability of learning from one interaction
BKT_GUESS = 0.20     # P(G): probability of answering right by lucky guess
BKT_SLIP = 0.10      # P(S): probability of answering wrong by silly slip

SLOW_THRESHOLD = 0.40
FAST_THRESHOLD = 0.75


class PaceAssessmentSchema(BaseModel):
    topic_id: str = Field(
        default="general",
        description="Short lowercase snake_case topic id. Reuse an existing topic id when it matches.",
    )
    signal: Literal["correct", "partial", "wrong", "confused", "neutral"] = Field(
        default="neutral",
        description="Student's demonstrated understanding in this message. Use 'neutral' for greetings/meta messages.",
    )
    misconception: str | None = Field(
        default=None,
        description="Short description of a specific mistake/confusion if clearly shown, else null.",
    )


def normalize_topic_id(raw: str | None) -> str:
    text = (raw or "").strip().lower()
    text = re.sub(r"[^a-z0-9]+", "_", text).strip("_")
    return text[:48] or "general"


def pace_for_score(score: float) -> Literal["slow", "medium", "fast"]:
    if score < SLOW_THRESHOLD:
        return "slow"
    if score > FAST_THRESHOLD:
        return "fast"
    return "medium"


def _clamp(val: float) -> float:
    return max(0.01, min(0.99, val))


def bkt_update(prior: float, signal: str) -> float:
    """Update mastery probability using standard 4-parameter BKT."""
    p_l = _clamp(prior)
    if signal == "neutral":
        return round(p_l, 4)

    # Posterior given observation
    p_obs_correct = p_l * (1.0 - BKT_SLIP) + (1.0 - p_l) * BKT_GUESS
    p_l_given_correct = (p_l * (1.0 - BKT_SLIP)) / p_obs_correct if p_obs_correct > 0 else p_l

    p_obs_wrong = p_l * BKT_SLIP + (1.0 - p_l) * (1.0 - BKT_GUESS)
    p_l_given_wrong = (p_l * BKT_SLIP) / p_obs_wrong if p_obs_wrong > 0 else p_l

    if signal == "correct":
        p_l_obs = p_l_given_correct
    elif signal == "partial":
        p_l_obs = 0.5 * (p_l_given_correct + p_l_given_wrong)
    else:  # wrong or confused
        p_l_obs = p_l_given_wrong

    # Learning transition
    updated = p_l_obs + (1.0 - p_l_obs) * BKT_LEARN
    return round(_clamp(updated), 4)


_PRETTY_ACRONYMS = {
    "nrz", "osi", "tcp", "udp", "ip", "dns", "http", "https", "lan",
    "wan", "man", "mac", "arp", "icmp", "ftp", "smtp", "gpu", "cpu",
    "ram", "rom", "sql", "dna", "rna", "atp", "ac", "dc", "led",
    "css", "html", "api", "url", "io",
}


def _prettify_topic_id(topic_id: str | None) -> str:
    """Convert a snake_case topic/concept id into a student-facing title.

    Placeholder ids (``topic_0``, ``concept_ab12cd34``) become
    ``Unclassified concept`` rather than a misleading numbered label.
    """
    raw = (topic_id or "").strip()
    if not raw:
        return "Unclassified concept"
    if re.fullmatch(r"(topic|concept|q|question|id)_?\d+", raw) or re.fullmatch(
        r"concept_[0-9a-f]{8}", raw
    ):
        return "Unclassified concept"
    words = [w for w in re.split(r"[_\- ]+", raw.lower()) if w]
    if not words:
        return "Unclassified concept"
    pretty = " ".join(
        w.upper() if w in _PRETTY_ACRONYMS else w.capitalize() for w in words
    )
    return pretty[:64]


def _parse_misconceptions(raw: str | None) -> list[dict[str, Any]]:
    if not raw:
        return []
    try:
        data = json.loads(raw)
        return data if isinstance(data, list) else []
    except json.JSONDecodeError:
        return []


def _record_misconception(existing: list[dict[str, Any]], new_item: str | None) -> list[dict[str, Any]]:
    if not new_item or not new_item.strip():
        return existing
    clean = new_item.strip()[:120]
    lower = clean.lower()
    for entry in existing:
        if str(entry.get("text", "")).lower() == lower:
            entry["count"] = int(entry.get("count", 1)) + 1
            return existing
    existing.append({"text": clean, "count": 1})
    return existing[-8:]


async def get_topic_pace(learner_id: str, topic_id: str) -> dict[str, Any]:
    norm_topic = normalize_topic_id(topic_id)
    async for session in get_session():
        result = await session.execute(
            text(
                """
                SELECT topic_id, score, attempts, misconceptions_json, last_seen
                FROM mastery
                WHERE learner_id = :learner_id AND topic_id = :topic_id
                """
            ),
            {"learner_id": learner_id, "topic_id": norm_topic},
        )
        row = result.mappings().first()
    if not row:
        return {
            "topic_id": norm_topic,
            "score": BKT_PRIOR,
            "pace": pace_for_score(BKT_PRIOR),
            "attempts": 0,
            "misconceptions": [],
        }
    score = float(row["score"])
    return {
        "topic_id": row["topic_id"],
        "score": round(score, 4),
        "pace": pace_for_score(score),
        "attempts": int(row["attempts"]),
        "misconceptions": _parse_misconceptions(row["misconceptions_json"]),
    }


async def get_latest_session_pace(learner_id: str, session_id: str) -> dict[str, Any] | None:
    """Return mastery/pace for the most recently discussed topic in this session."""
    async for session in get_session():
        result = await session.execute(
            text(
                """
                SELECT topic_id
                FROM events
                WHERE learner_id = :learner_id AND session_id = :session_id AND event_type = 'pace_turn' AND topic_id != ''
                ORDER BY id DESC
                LIMIT 1
                """
            ),
            {"learner_id": learner_id, "session_id": session_id},
        )
        ev = result.mappings().first()
    if not ev:
        return None
    return await get_topic_pace(learner_id, ev["topic_id"])


async def get_learner_progress(learner_id: str = "default") -> list[dict[str, Any]]:
    async for session in get_session():
        result = await session.execute(
            text(
                """
                SELECT topic_id, score, attempts, hints_avg, misconceptions_json, last_seen
                FROM mastery
                WHERE learner_id = :learner_id
                ORDER BY score ASC, attempts DESC
                """
            ),
            {"learner_id": learner_id},
        )
        rows = result.mappings().all()
        quiz_result = await session.execute(
            text(
                """
                SELECT cp.concept_id AS topic_id,
                       COUNT(*) AS attempts,
                       SUM(CASE WHEN cp.is_correct THEN 1 ELSE 0 END) AS correct,
                       MAX(cp.created_at) AS last_seen
                FROM concept_performance cp
                JOIN sessions s ON s.id = cp.session_id
                WHERE s.learner_id = :learner_id
                GROUP BY cp.concept_id
                """
            ),
            {"learner_id": learner_id},
        )
        quiz_rows = quiz_result.mappings().all()

    topics: dict[str, dict[str, Any]] = {}
    for r in rows:
        score = float(r["score"])
        topic_id = canonicalize_concept_id(r["topic_id"])
        if topic_id in topics:
            continue
        topics[topic_id] = {
            "topic_id": topic_id,
            "topic_label": _prettify_topic_id(topic_id),
            "score": round(score, 4),
            "pace": pace_for_score(score),
            "attempts": int(r["attempts"]),
            "misconceptions": _parse_misconceptions(r["misconceptions_json"]),
            "last_seen": r["last_seen"],
        }
    quiz_agg: dict[str, dict[str, Any]] = {}
    for q in quiz_rows:
        topic_id = canonicalize_concept_id(q["topic_id"])
        entry = quiz_agg.setdefault(
            topic_id,
            {"topic_id": topic_id, "attempts": 0, "correct": 0, "last_seen": None},
        )
        entry["attempts"] += int(q["attempts"] or 0)
        entry["correct"] += int(q["correct"] or 0)
        if q["last_seen"] is not None and (
            entry["last_seen"] is None or q["last_seen"] > entry["last_seen"]
        ):
            entry["last_seen"] = q["last_seen"]

    for topic_id, entry in quiz_agg.items():
        attempts = int(entry["attempts"])
        correct = int(entry["correct"])
        quiz_score = (correct / attempts) if attempts else 0.0
        existing = topics.get(topic_id)
        if existing:
            existing["quiz_attempts"] = attempts
            existing["quiz_accuracy"] = round(quiz_score, 4)
        else:
            topics[topic_id] = {
                "topic_id": topic_id,
                "topic_label": _prettify_topic_id(topic_id),
                "score": round(quiz_score, 4),
                "pace": pace_for_score(quiz_score),
                "attempts": attempts,
                "misconceptions": [],
                "last_seen": entry["last_seen"],
                "quiz_attempts": attempts,
                "quiz_accuracy": round(quiz_score, 4),
            }
    return sorted(topics.values(), key=lambda t: (t["score"], -t["attempts"]))


_NO_QUESTION_PATTERNS = re.compile(
    r"^\s*(hi+|hey+|hello+|ok+|okay|thanks?|thank you|got it|nice|cool|bye|haan?|han+|theek hai|samajh gaya|samajh gayi)\s*[!.?]*\s*$",
    re.IGNORECASE,
)
_NO_QUESTION_KEYWORDS = ("summarize", "summary", "translate", "meaning of", "list ")


def should_allow_question(user_message: str, recent_messages: list[dict[str, Any]]) -> bool:
    """Lightweight code guard preventing spammy back-to-back or greeting check questions."""
    text = (user_message or "").strip()
    lower = text.lower()

    if not text or _NO_QUESTION_PATTERNS.match(text):
        return False
    if any(k in lower for k in _NO_QUESTION_KEYWORDS):
        return False

    # Never ask back-to-back check questions on consecutive tutor turns.
    assistant_turns = [m for m in recent_messages if m.get("role") == "assistant"]
    if assistant_turns:
        last_reply = (assistant_turns[-1].get("content") or "").strip()
        if "?" in last_reply[-180:]:
            return False

    return True


def build_pace_instruction(
    pace_info: dict[str, Any] | None,
    *,
    allow_question: bool = True,
) -> str:
    question_rule = (
        "You MAY ask one short, natural check question ONLY if you just finished explaining a meaningful concept or spotted a misconception; otherwise end cleanly without a question."
        if allow_question
        else "Do NOT ask a quiz or check question in this reply. Just answer clearly and finish cleanly."
    )

    if not pace_info:
        return (
            "ADAPTIVE_PACE: Unknown topic (warm start). Give a clear, friendly explanation. "
            f"{question_rule}"
        )
    pace = pace_info["pace"]
    topic = pace_info["topic_id"]
    pct = round(pace_info["score"] * 100)
    miscs = [m.get("text", "") for m in (pace_info.get("misconceptions") or []) if m.get("text")]
    misc_line = f" Known misconceptions: {'; '.join(miscs[:3])}." if miscs else ""

    if pace == "slow":
        return (
            f"ADAPTIVE_PACE (topic={topic}, mastery={pct}%, pace=SLOW): "
            "Use very simple words, short sentences, and an everyday analogy (e.g. roti, cricket, water). "
            "Walk through a worked example first, avoid jargon, and use gentle hints. "
            f"{question_rule}{misc_line}"
        )
    if pace == "fast":
        return (
            f"ADAPTIVE_PACE (topic={topic}, mastery={pct}%, pace=FAST): "
            "Keep explanations crisp and direct—skip basic hand-holding. "
            "Focus on nuance or edge cases. "
            f"{question_rule}{misc_line}"
        )
    return (
        f"ADAPTIVE_PACE (topic={topic}, mastery={pct}%, pace=MEDIUM): "
        "Give a concise explanation with one small example. "
        f"{question_rule}{misc_line}"
    )


async def apply_bkt_event(
    *,
    learner_id: str,
    session_id: str,
    topic_id: str,
    signal: str,
    misconception: str | None = None,
) -> dict[str, Any]:
    """Deterministic DB write applying one BKT signal and appending an event log row."""
    norm_topic = normalize_topic_id(topic_id)
    async for session in get_session():
        result = await session.execute(
            text(
                """
                SELECT score, attempts, misconceptions_json
                FROM mastery
                WHERE learner_id = :learner_id AND topic_id = :topic_id
                """
            ),
            {"learner_id": learner_id, "topic_id": norm_topic},
        )
        row = result.mappings().first()

        prior = float(row["score"]) if row else BKT_PRIOR
        attempts = int(row["attempts"]) if row else 0
        miscs = _parse_misconceptions(row["misconceptions_json"]) if row else []

        if signal == "neutral":
            # Do not alter mastery or overwrite the active topic badge on greetings/meta turns.
            return {
                "topic_id": norm_topic,
                "score": round(prior, 4),
                "pace": pace_for_score(prior),
                "attempts": attempts,
                "signal": signal,
            }

        new_score = bkt_update(prior, signal)
        new_attempts = attempts + 1
        updated_miscs = _record_misconception(miscs, misconception)
        # events.is_correct is a BOOLEAN column — asyncpg requires a real
        # Python bool (passing 1/0 previously raised DataError and rolled
        # back the whole mastery update on every non-neutral turn).
        is_correct = (
            True if signal == "correct"
            else (False if signal in ("wrong", "confused") else None)
        )

        await session.execute(
            text(
                """
                INSERT INTO mastery (learner_id, topic_id, score, attempts, misconceptions_json, last_seen)
                VALUES (:learner_id, :topic_id, :score, :attempts, :miscs, now())
                ON CONFLICT(learner_id, topic_id) DO UPDATE SET
                    score = excluded.score,
                    attempts = excluded.attempts,
                    misconceptions_json = excluded.misconceptions_json,
                    last_seen = excluded.last_seen
                """
            ),
            {
                "learner_id": learner_id,
                "topic_id": norm_topic,
                "score": new_score,
                "attempts": new_attempts,
                "miscs": json.dumps(updated_miscs, ensure_ascii=False),
            },
        )
        await session.execute(
            text(
                """
                INSERT INTO events (learner_id, session_id, topic_id, event_type, is_correct, misconception_id, meta_json)
                VALUES (:learner_id, :session_id, :topic_id, 'pace_turn', :is_correct, :misconception_id, :meta_json)
                """
            ),
            {
                "learner_id": learner_id,
                "session_id": session_id,
                "topic_id": norm_topic,
                "is_correct": is_correct,
                "misconception_id": misconception,
                "meta_json": json.dumps({"signal": signal, "prior": prior, "posterior": new_score}),
            },
        )

    return {
        "topic_id": norm_topic,
        "score": new_score,
        "pace": pace_for_score(new_score),
        "attempts": new_attempts,
        "signal": signal,
    }


async def assess_and_update_pace(
    *,
    learner_id: str,
    session_id: str,
    user_message: str,
    assistant_reply: str,
    pdf_id: str | None = None,
) -> dict[str, Any] | None:
    """Background grader: classify topic + understanding signal, then apply BKT in code."""
    async for session in get_session():
        topics_result = await session.execute(
            text(
                "SELECT topic_id FROM mastery WHERE learner_id = :learner_id ORDER BY last_seen DESC LIMIT 20"
            ),
            {"learner_id": learner_id},
        )
        existing_topics = [r["topic_id"] for r in topics_result.mappings().all()]

        pdf_steps: list[str] = []
        if pdf_id:
            steps_result = await session.execute(
                text(
                    "SELECT title FROM lesson_steps WHERE pdf_id = :pdf_id ORDER BY step_order ASC LIMIT 12"
                ),
                {"pdf_id": pdf_id},
            )
            pdf_steps = [r["title"] for r in steps_result.mappings().all()]

    hints_block = ""
    if existing_topics:
        hints_block += f"EXISTING_TOPIC_IDS (reuse if matching): {', '.join(existing_topics)}\n"
    if pdf_steps:
        hints_block += f"PDF_TOPICS: {', '.join(pdf_steps)}\n"

    # Share the document's quiz concept ids with the classifier so the
    # tutor's topic_id aligns with the concept taxonomy used by quizzes
    # and the dual-signal adaptive learner.
    try:
        from app.services.learning_signal_service import (
            get_document_concept_ids,
            get_document_id_for_session,
        )

        _doc_id = await get_document_id_for_session(session_id)
        if _doc_id:
            _concept_ids = await get_document_concept_ids(session_id, _doc_id)
            if _concept_ids:
                hints_block += (
                    "KNOWN_CONCEPT_IDS (prefer reusing the exact id when the "
                    f"student's topic matches one of these): {', '.join(_concept_ids[:30])}\n"
                )
    except Exception:  # noqa: BLE001 — hints are best-effort
        pass

    prompt = (
        "Classify this student's latest message for an adaptive tutor.\n"
        f"{hints_block}\n"
        "Signals:\n"
        "- 'correct': student correctly explained/answered a concept or question\n"
        "- 'partial': student is partly right or needed help/hint\n"
        "- 'wrong': student gave an incorrect answer or clear misconception\n"
        "- 'confused': student explicitly says they didn't understand / asks for simpler explanation\n"
        "- 'neutral': greeting ('hi', 'ok', 'thanks'), asking to start a topic, or meta request\n\n"
        f"STUDENT_MESSAGE: {user_message}\n"
        f"TUTOR_REPLY: {assistant_reply[:600]}"
    )

    try:
        assessment = await generate_json_async(
            prompt,
            PaceAssessmentSchema,
            system_instruction="You label student understanding accurately and concisely.",
            use_helper=True,
            temperature=0.0,
        )
    except Exception as exc:
        logger.warning("Pace assessment skipped for session %s: %s", session_id, exc)
        # The LLM grader is unavailable — still record deterministic
        # explicit confusion signals (regex-based) from the student's
        # message so adaptive learning keeps its tutor evidence.
        try:
            from app.services.learning_signal_service import (
                record_tutor_signal_from_turn,
            )

            await record_tutor_signal_from_turn(
                learner_id=learner_id,
                session_id=session_id,
                user_message=user_message,
                assistant_reply=assistant_reply,
                pace_signal=None,
                pace_topic=None,
                misconception=None,
            )
        except Exception as exc2:  # noqa: BLE001
            logger.warning("Tutor confusion signal skipped: %s", exc2)
        return None

    # Dual-signal adaptive learning: record explicit tutor confusion
    # signals (explicit phrases, clarification requests, failed checks)
    # against document concepts FIRST, using an independent DB session,
    # so a BKT persistence failure can never lose tutor evidence.
    # Ordinary questions are never recorded.
    try:
        from app.services.learning_signal_service import (
            record_tutor_signal_from_turn,
        )

        await record_tutor_signal_from_turn(
            learner_id=learner_id,
            session_id=session_id,
            user_message=user_message,
            assistant_reply=assistant_reply,
            pace_signal=assessment.signal,
            pace_topic=assessment.topic_id,
            misconception=assessment.misconception,
        )
    except Exception as exc:  # noqa: BLE001 — never break the chat flow
        logger.warning("Tutor confusion signal skipped: %s", exc)

    try:
        return await apply_bkt_event(
            learner_id=learner_id,
            session_id=session_id,
            topic_id=assessment.topic_id,
            signal=assessment.signal,
            misconception=assessment.misconception,
        )
    except Exception as exc:  # noqa: BLE001 — BKT is best-effort
        logger.warning("BKT update skipped for session %s: %s", session_id, exc)
        return None
