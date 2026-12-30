"""Self-managed per-session memory: recent verbatim turns + rolling JSON summary (PostgreSQL + SQLAlchemy async)."""

from __future__ import annotations

import json
import logging
from typing import Any

from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import AsyncSession, get_session
from app.services.learning_signal_service import canonicalize_concept_id
from app.services.llm import generate_json_async

logger = logging.getLogger(__name__)

# Number of verbatim recent messages included in every prompt. Must
# cover KEEP_UNSUMMARIZED_COUNT + the messages that can accumulate
# before a fold (SUMMARY_TRIGGER_COUNT) so there is never a gap of
# messages that are neither verbatim-recent nor folded into the summary.
# 4 kept + 10 trigger margin -> at least 14 to be gap-free; 10 keeps
# prompts compact while the rolling summary covers everything older.
RECENT_TURNS_LIMIT = 10
SUMMARY_TRIGGER_COUNT = 10
KEEP_UNSUMMARIZED_COUNT = 4


class SessionSummarySchema(BaseModel):
    topics_discussed: list[str] = Field(
        default_factory=list,
        description=(
            "Every distinct subject/question the student has asked "
            "about or studied in this session, oldest first. MERGE "
            "with PREVIOUS_SUMMARY topics; never drop earlier topics."
        ),
    )
    current_focus: str = Field(default="")
    working_examples: list[str] = Field(default_factory=list)
    recent_confusions: list[str] = Field(default_factory=list)
    next_step: str = Field(default="")
    preferred_language: str = Field(default="")
    preferred_level: str = Field(default="")
    concepts_mastered: list[str] = Field(
        default_factory=list,
        description="Concepts the student answered correctly or explained well.",
    )
    concepts_struggled: list[str] = Field(
        default_factory=list,
        description="Concepts the student got wrong, misunderstood, or asked for help with.",
    )
    explanations_attempted: list[str] = Field(
        default_factory=list,
        description="Explanations/analogies already tried, so they are not repeated.",
    )
    what_helped: list[str] = Field(
        default_factory=list,
        description="Explanations, examples or analogies that appeared to help.",
    )
    recommended_next_step: str = Field(
        default="",
        description="Recommended next learning step.",
    )


def parse_summary(raw: str | None) -> dict[str, Any]:
    if not raw:
        return {}
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def _dedupe_topics(topics: list[Any]) -> list[str]:
    """Deduplicate topics case-insensitively, preserving order (idempotency)."""
    seen: set[str] = set()
    out: list[str] = []
    for raw in topics:
        text_val = str(raw).strip()
        if not text_val:
            continue
        key = " ".join(text_val.lower().split())
        if key in seen:
            continue
        seen.add(key)
        out.append(text_val)
    return out


_LIST_SUMMARY_FIELDS = (
    "topics_discussed",
    "working_examples",
    "recent_confusions",
    "concepts_mastered",
    "concepts_struggled",
    "explanations_attempted",
    "what_helped",
)


def _normalize_summary(summary: dict[str, Any]) -> dict[str, Any]:
    """Return a summary dict with reliably deduplicated list fields."""
    out = dict(summary)
    for key in _LIST_SUMMARY_FIELDS:
        val = out.get(key)
        if isinstance(val, list):
            out[key] = _dedupe_topics(val)
        elif val in (None, ""):
            out[key] = []
    for key in (
        "current_focus",
        "next_step",
        "preferred_language",
        "preferred_level",
        "recommended_next_step",
    ):
        out.setdefault(key, "")
    return out


def _build_summary_prompt(
    old_summary: dict[str, Any],
    messages: list[dict[str, Any]],
) -> str:
    """Prompt used to fold a batch of older turns into the rolling summary."""
    transcript = "\n".join(
        f"{'Student' if r['role'] == 'user' else 'Tutor'}: {r['content']}"
        for r in messages
    )
    return (
        "Update this student tutoring session learning summary (max 220 words).\n"
        "BUILD:\n"
        "1. topics_discussed: accumulate EVERY distinct subject, question, and "
        "technical term the student asked about or studied, oldest first. "
        "MERGE with PREVIOUS_SUMMARY.topics_discussed — NEVER drop earlier "
        "topics; only merge duplicates or renames of the same topic. Keep "
        "exact topic names (e.g. \"Polar NRZ encoding\").\n"
        "2. current_focus: exact topic/concept being studied now\n"
        "3. working_examples: analogies/examples that were used\n"
        "4. recent_confusions: mistakes, doubts, unresolved questions, or key facts/codes the student asked to remember\n"
        "5. concepts_mastered: concepts the student answered correctly or explained well\n"
        "6. concepts_struggled: concepts the student got wrong, misunderstood, or explicitly said they did not understand\n"
        "7. explanations_attempted: brief notes on explanations/analogies already tried (avoid repeating them)\n"
        "8. what_helped: explanations, examples or analogies that appeared to help\n"
        "9. preferred_language: 'en', 'hi' or 'hinglish' if the student shows a preference, else empty\n"
        "10. preferred_level: 'beginner', 'intermediate' or 'advanced' if evident, else empty\n"
        "11. next_step and recommended_next_step: pending question / recommended next learning step\n"
        "MERGE all list fields with PREVIOUS_SUMMARY — never drop valid earlier "
        "entries; only merge duplicates. DROP greetings ('hi', 'ok', 'thanks') "
        "and filler — but NEVER drop a real topic or concept.\n\n"
        f"PREVIOUS_SUMMARY:\n{json.dumps(old_summary, ensure_ascii=False)}\n\n"
        f"OLD_TURNS_TO_FOLD:\n{transcript}"
    )


async def _summarize_turns(
    session_id: str,
    old_summary: dict[str, Any],
    messages: list[dict[str, Any]],
) -> dict[str, Any] | None:
    """Run the summary LLM call; returns the normalised summary or None."""
    prompt = _build_summary_prompt(old_summary, messages)
    try:
        updated = await generate_json_async(
            prompt,
            SessionSummarySchema,
            system_instruction="You maintain concise, accurate study-session memory summaries.",
            use_helper=True,
            temperature=0.1,
        )
    except Exception as exc:
        logger.warning("Rolling summary update skipped for %s: %s", session_id, exc)
        return None
    return _normalize_summary(updated.model_dump())


async def _save_summary_and_mark(
    session_id: str,
    summary: dict[str, Any],
    message_ids: list[int],
) -> None:
    """Persist summary_json and mark folded messages as summarized."""
    save_params: dict[str, Any] = {
        "summary": json.dumps(summary, ensure_ascii=False),
        "session_id": session_id,
    }
    async for session in get_session():
        await session.execute(
            text(
                "UPDATE sessions SET summary_json = :summary, updated_at = now() WHERE id = :session_id"
            ),
            save_params,
        )
        if message_ids:
            placeholders = ", ".join(f":id_{i}" for i in range(len(message_ids)))
            in_params: dict[str, Any] = {"session_id": session_id}
            for i, mid in enumerate(message_ids):
                in_params[f"id_{i}"] = int(mid)
            await session.execute(
                text(
                    f"UPDATE messages SET summarized = 1 WHERE session_id = :session_id AND id IN ({placeholders})"
                ),
                in_params,
            )


async def load_session_memory(session_id: str) -> dict[str, Any]:
    """Load ONLY this session's rolling summary and last N verbatim turns."""
    async for session in get_session():
        result = await session.execute(
            text("SELECT summary_json FROM sessions WHERE id = :session_id"),
            {"session_id": session_id},
        )
        row = result.mappings().first()
        summary = parse_summary(row["summary_json"] if row else "{}")

        rows_result = await session.execute(
            text(
                """
                SELECT id, role, content, created_at
                FROM messages
                WHERE session_id = :session_id
                ORDER BY id DESC
                LIMIT :limit
                """
            ),
            {"session_id": session_id, "limit": RECENT_TURNS_LIMIT},
        )

    recent_messages = [dict(r) for r in reversed(rows_result.mappings().all())]
    return {"summary": summary, "recent_messages": recent_messages}


async def resolve_document_id_by_session(
    session, session_id: str
) -> str | None:
    """Resolve the canonical document_id for a session.

    The reliable mapping is ``documents.session_id = sessions.id``;
    the canonical document identity is ``documents.document_id``,
    the value stored by quizzes, quiz_attempts, concept_performance
    and learning_signals.
    """
    result = await session.execute(
        text(
            "SELECT document_id FROM documents "
            "WHERE session_id = :sid ORDER BY created_at DESC LIMIT 1"
        ),
        {"sid": session_id},
    )
    row = result.mappings().first()
    return row["document_id"] if row else None


async def build_learner_context(
    learner_id: str,
    *,
    current_session_id: str | None = None,
    document_id: str | None = None,
    include_history: bool = True,
    include_quiz_data: bool = True,
) -> dict[str, Any]:
    """Build the student's cross-session learning context.

    Retrieves, strictly scoped to ``learner_id``. When ``document_id``
    is provided, all queries are additionally scoped to that
    document: other-session history is limited to sessions of the
    same document, confusion signals are limited to that document,
    and quiz performance / relearning events are limited to that
    document. Without ``document_id`` (student-level mode), data from
    all documents is included (used only when the student explicitly
    asks about overall learning history).
    - Tutor confusion signals recorded for this student.
    - Persisted quiz performance: per-concept attempts, accuracy and
      weak classification for the CURRENT document and student-wide.
    - Relearning events per concept.

    Nothing from other learners is ever included.
    """
    context: dict[str, Any] = {}
    if not learner_id:
        return context

    current_document_id: str | None = None

    async for session in get_session():
        # Resolve the current session's document (if any).
        if current_session_id:
            doc_result = await session.execute(
                text(
                    "SELECT document_id FROM documents "
                    "WHERE session_id = :sid ORDER BY created_at DESC LIMIT 1"
                ),
                {"sid": current_session_id},
            )
            doc_row = doc_result.mappings().first()
            if doc_row and doc_row["document_id"]:
                current_document_id = doc_row["document_id"]

        if include_history:
            # 1. Rolling summaries from the student's other sessions.
            s_result = await session.execute(
                text(
                    """
                    SELECT s.id, s.title, s.updated_at, s.summary_json
                    FROM sessions s
                    JOIN documents d ON d.session_id = s.id
                    WHERE s.learner_id = :lid
                      AND s.id <> COALESCE(:sid, '')
                      AND s.summary_json IS NOT NULL
                      AND s.summary_json <> '{}'
                      AND d.document_id = COALESCE(:doc, d.document_id)
                    ORDER BY s.updated_at DESC
                    LIMIT 10
                    """
                ),
                {"lid": learner_id, "sid": current_session_id, "doc": document_id},
            )
            other_sessions = []
            topics: list[str] = []
            struggled: list[str] = []
            explanations: list[str] = []
            helped: list[str] = []
            for row in s_result.mappings().all():
                try:
                    parsed = json.loads(row["summary_json"] or "{}")
                except json.JSONDecodeError:
                    continue
                if not isinstance(parsed, dict) or not any(parsed.values()):
                    continue
                other_sessions.append(
                    {
                        "title": row["title"],
                        "updated_at": row["updated_at"].isoformat()
                        if hasattr(row["updated_at"], "isoformat")
                        else str(row["updated_at"]),
                    }
                )
                for src, dst in (
                    ("topics_discussed", topics),
                    ("concepts_struggled", struggled),
                    ("explanations_attempted", explanations),
                    ("what_helped", helped),
                ):
                    for item in parsed.get(src) or []:
                        if isinstance(item, str) and item.strip():
                            dst.append(item.strip())

            # 2. Learner-level tutor confusion signals.
            confusion_concepts: list[dict[str, Any]] = []
            try:
                c_result = await session.execute(
                    text(
                        """
                        SELECT concept_id, COUNT(*) AS signals, MAX(created_at) AS last_at
                        FROM learning_signals
                        WHERE learner_id = :lid AND source = 'tutor'
                          AND document_id = COALESCE(:doc, document_id)
                        GROUP BY concept_id
                        ORDER BY signals DESC
                        LIMIT 10
                        """
                    ),
                    {"lid": learner_id, "doc": document_id},
                )
                confusion_map: dict[str, dict[str, Any]] = {}
                for r in c_result.mappings().all():
                    cid = canonicalize_concept_id(r["concept_id"])
                    entry = confusion_map.setdefault(
                        cid, {"concept_id": cid, "signals": 0, "last_at": None}
                    )
                    entry["signals"] = int(entry["signals"]) + int(r["signals"])
                    last = r["last_at"]
                    if last is not None and (
                        entry["last_at"] is None or last > entry["last_at"]
                    ):
                        entry["last_at"] = last
                confusion_concepts = [
                    {
                        "concept_id": e["concept_id"],
                        "signals": int(e["signals"]),
                        "last_at": e["last_at"].isoformat()
                        if hasattr(e["last_at"], "isoformat")
                        else (str(e["last_at"]) if e["last_at"] is not None else None),
                    }
                    for e in confusion_map.values()
                ]
            except Exception:  # noqa: BLE001 — table may not exist yet
                pass

            if other_sessions or confusion_concepts:
                context["history"] = {
                    "other_sessions": other_sessions[:5],
                    "topics_from_other_sessions": _dedupe_topics(topics)[:25],
                    "concepts_struggled": _dedupe_topics(struggled)[:15],
                    "explanations_attempted": _dedupe_topics(explanations)[:10],
                    "what_helped": _dedupe_topics(helped)[:10],
                    "confusion_signal_concepts": confusion_concepts,
                }

        if include_quiz_data:
            # 3. Quiz performance per concept, current document + student-wide.
            #    Weak classification follows the adaptive thresholds:
            #    >= 3 distinct attempts AND accuracy strictly below 60%.
            def _rows_to_perf(rows) -> list[dict[str, Any]]:
                merged: dict[str, dict[str, Any]] = {}
                order: list[str] = []
                for r in rows:
                    cid = canonicalize_concept_id(r["concept_id"])
                    if cid not in merged:
                        merged[cid] = {
                            "concept_id": cid,
                            "attempts": 0,
                            "total": 0,
                            "correct": 0,
                            "last_at": None,
                        }
                        order.append(cid)
                    entry = merged[cid]
                    entry["attempts"] += int(r["attempts"])
                    entry["total"] += int(r["total"])
                    entry["correct"] += int(r["correct"])
                    last = r["last_at"]
                    if last is not None and (
                        entry["last_at"] is None or last > entry["last_at"]
                    ):
                        entry["last_at"] = last
                out = []
                for cid in order:
                    e = merged[cid]
                    total = int(e["total"])
                    correct = int(e["correct"])
                    accuracy = round((correct / total) * 100, 1) if total else 0.0
                    attempts = int(e["attempts"])
                    out.append(
                        {
                            "concept_id": cid,
                            "concept_title": _prettify_concept(cid),
                            "attempts": attempts,
                            "answers": total,
                            "correct": correct,
                            "accuracy_percent": accuracy,
                            "weak": attempts >= 3 and accuracy < 60.0,
                        }
                    )
                return out

            student_wide_result = await session.execute(
                text(
                    """
                    SELECT cp.concept_id,
                           COUNT(DISTINCT cp.attempt_id) AS attempts,
                           COUNT(*) AS total,
                           SUM(CASE WHEN cp.is_correct THEN 1 ELSE 0 END) AS correct,
                           MAX(cp.created_at) AS last_at
                    FROM concept_performance cp
                    JOIN sessions s ON s.id = cp.session_id
                    WHERE s.learner_id = :lid
                      AND cp.document_id = COALESCE(:doc, cp.document_id)
                    GROUP BY cp.concept_id
                    ORDER BY last_at DESC
                    LIMIT 15
                    """
                ),
                {"lid": learner_id, "doc": document_id},
            )
            context["quiz_student_wide"] = _rows_to_perf(
                student_wide_result.mappings().all()
            )

            if current_session_id:
                current_result = await session.execute(
                    text(
                        """
                        SELECT cp.concept_id,
                               COUNT(DISTINCT cp.attempt_id) AS attempts,
                               COUNT(*) AS total,
                               SUM(CASE WHEN cp.is_correct THEN 1 ELSE 0 END) AS correct,
                               MAX(cp.created_at) AS last_at
                        FROM concept_performance cp
                        WHERE cp.session_id = :sid
                        GROUP BY cp.concept_id
                        ORDER BY last_at DESC
                        LIMIT 15
                        """
                    ),
                    {"sid": current_session_id},
                )
                context["quiz_current_session"] = _rows_to_perf(
                    current_result.mappings().all()
                )
                if current_document_id:
                    context["current_document_id"] = current_document_id

            # 4. Relearning events (learner-wide, per concept).
            try:
                re_result = await session.execute(
                    text(
                        """
                        SELECT re.concept_id, COUNT(*) AS times
                        FROM relearning_events re
                        JOIN sessions s ON s.id = re.session_id
                        WHERE s.learner_id = :lid
                          AND re.document_id = COALESCE(:doc, re.document_id)
                        GROUP BY re.concept_id
                        ORDER BY times DESC
                        LIMIT 10
                        """
                    ),
                    {"lid": learner_id, "doc": document_id},
                )
                relearned = [
                    {"concept_id": r["concept_id"], "times": int(r["times"])}
                    for r in re_result.mappings().all()
                ]
                if relearned:
                    context["relearned_concepts"] = relearned
            except Exception:  # noqa: BLE001
                pass

    return context


def _prettify_concept(concept_id: str | None) -> str:
    """Small prettifier for prompt-facing concept names."""
    import re as _re

    raw = (concept_id or "").strip()
    if not raw or _re.fullmatch(r"(topic|concept|q|question|id)_?\d+", raw):
        return raw or "concept"
    words = [w for w in _re.split(r"[_\- ]+", raw.lower()) if w]
    return " ".join(w.capitalize() for w in words)[:64]


def render_learner_context_blocks(learner_context: dict[str, Any] | None) -> str:
    """Render the learner context as prompt blocks (history + quiz data)."""
    if not learner_context:
        return ""
    blocks: list[str] = []
    history = learner_context.get("history")
    if history and any(history.values()):
        blocks.append(
            "LEARNER_HISTORY (this student's learning history from their "
            "OTHER sessions — use when asked whether they previously "
            "struggled with/discussed a topic; scoped to this student only):\n"
            + json.dumps(history, ensure_ascii=False)
        )
    quiz_parts: list[str] = []
    current_doc = learner_context.get("quiz_current_session")
    student_wide = learner_context.get("quiz_student_wide")
    if current_doc:
        quiz_parts.append(
            "For the CURRENT document/session: "
            + json.dumps(current_doc, ensure_ascii=False)
        )
    if student_wide:
        quiz_parts.append(
            "Student-wide (all their quizzes): "
            + json.dumps(student_wide, ensure_ascii=False)
        )
    relearned = learner_context.get("relearned_concepts")
    if relearned:
        quiz_parts.append(
            "Relearning events: " + json.dumps(relearned, ensure_ascii=False)
        )
    if quiz_parts:
        blocks.append(
            "LEARNING_DATA (this student's persisted quiz results and "
            "performance, stored in the application database — NOT in the "
            "PDF; use for any question about their quiz marks, wrong "
            "answers, weak concepts or progress):\n" + "\n".join(quiz_parts)
        )
    return "\n\n".join(blocks)


def build_memory_prompt(
    user_message: str,
    memory: dict[str, Any],
    learner_context: dict[str, Any] | None = None,
) -> str:
    """Assemble a compact, grounded prompt from session summary + recent
    verbatim turns + cross-session learner context + new message.

    Recent verbatim turns are placed BEFORE the rolling summary so the LLM
    prioritises the actual conversation history over older summaries when
    answering specific questions about what the student asked.
    """
    parts: list[str] = []

    recent: list[dict[str, Any]] = memory.get("recent_messages") or []
    if recent:
        parts.append("RECENT_TURNS (verbatim, oldest first):")
        for msg in recent:
            speaker = "Student" if msg["role"] == "user" else "Tutor"
            ts = msg.get("created_at")
            ts_part = f" [{ts}]" if ts else ""
            parts.append(f"{speaker}{ts_part}: {msg['content']}")

    summary: dict[str, Any] = memory.get("summary") or {}
    if any(summary.values()):
        parts.append("SESSION_SUMMARY (older context from this chat only):")
        parts.append(json.dumps(summary, ensure_ascii=False))

    blocks = render_learner_context_blocks(learner_context)
    if blocks:
        parts.append(blocks)

    parts.append(f"NEW_STUDENT_MESSAGE:\n{user_message}")
    return "\n\n".join(parts)


async def maybe_update_summary(session_id: str) -> bool:
    """Fold older unsummarized turns into sessions.summary_json when threshold is exceeded."""
    async for session in get_session():
        result = await session.execute(
            text("SELECT summary_json FROM sessions WHERE id = :session_id"),
            {"session_id": session_id},
        )
        session_row = result.mappings().first()
        if not session_row:
            return False

        unsummarized_result = await session.execute(
            text(
                """
                SELECT id, role, content
                FROM messages
                WHERE session_id = :session_id AND summarized = 0
                ORDER BY id ASC
                """
            ),
            {"session_id": session_id},
        )

    # NOTE: Result.all() consumes the buffered rows — call it exactly
    # once. (A second .all() on the same result returns zero rows,
    # which previously made every fold silently a no-op.)
    unsummarized = unsummarized_result.mappings().all()
    if len(unsummarized) <= SUMMARY_TRIGGER_COUNT:
        return False

    to_fold = unsummarized[:-KEEP_UNSUMMARIZED_COUNT]
    if not to_fold:
        return False

    old_summary = parse_summary(session_row["summary_json"])
    updated = await _summarize_turns(
        session_id, old_summary, [dict(r) for r in to_fold]
    )
    if updated is None:
        return False
    await _save_summary_and_mark(session_id, updated, [r["id"] for r in to_fold])
    return True


async def backfill_session_summary(
    session_id: str,
    *,
    chunk_size: int = 12,
    dry_run: bool = False,
) -> dict[str, Any]:
    """One-time backfill: rebuild a rolling summary from stored messages.

    Safety properties:
    - Original message content is NEVER modified (only the processing
      flag ``messages.summarized`` is set for messages that were folded).
    - Idempotent: sessions with no foldable unsummarized history are
      skipped; partially processed sessions resume where they stopped;
      topics are deduplicated case-insensitively after every fold, so
      rerunning never duplicates or drops topics.
    - Messages within the verbatim recent window (last
      ``KEEP_UNSUMMARIZED_COUNT``) are left unsummarized so the normal
      pipeline continues seamlessly.

    Returns a small stats dict describing what happened.
    """
    async for session in get_session():
        result = await session.execute(
            text(
                """
                SELECT id, role, content, summarized
                FROM messages
                WHERE session_id = :session_id
                ORDER BY id ASC
                """
            ),
            {"session_id": session_id},
        )
        messages = [dict(r) for r in result.mappings().all()]

        srow_result = await session.execute(
            text("SELECT summary_json FROM sessions WHERE id = :session_id"),
            {"session_id": session_id},
        )
        srow = srow_result.mappings().first()

    if srow is None:
        return {"session_id": session_id, "status": "skipped", "reason": "session_not_found"}
    if len(messages) <= RECENT_TURNS_LIMIT:
        return {
            "session_id": session_id,
            "status": "skipped",
            "reason": f"short_conversation ({len(messages)} messages fit verbatim window)",
        }

    summary = _normalize_summary(parse_summary(srow["summary_json"]))
    has_topics = bool(summary.get("topics_discussed"))

    older = messages[:-KEEP_UNSUMMARIZED_COUNT] if len(messages) > KEEP_UNSUMMARIZED_COUNT else []
    if not has_topics:
        # Missing or outdated (topics-less) summary: rebuild from the
        # whole older history, whether or not flags say summarized.
        pending = older
    else:
        pending = [m for m in older if int(m.get("summarized") or 0) == 0]

    if not pending:
        return {
            "session_id": session_id,
            "status": "skipped",
            "reason": "already_summarized",
            "topics": summary.get("topics_discussed", []),
        }

    if dry_run:
        return {
            "session_id": session_id,
            "status": "would_backfill",
            "pending_messages": len(pending),
            "total_messages": len(messages),
        }

    folded = 0
    chunks = 0
    for start in range(0, len(pending), chunk_size):
        chunk = pending[start : start + chunk_size]
        updated = await _summarize_turns(session_id, summary, chunk)
        if updated is None:
            return {
                "session_id": session_id,
                "status": "partial",
                "reason": "llm_error",
                "folded_messages": folded,
                "chunks": chunks,
            }
        await _save_summary_and_mark(session_id, updated, [m["id"] for m in chunk])
        summary = updated
        folded += len(chunk)
        chunks += 1

    return {
        "session_id": session_id,
        "status": "backfilled",
        "folded_messages": folded,
        "chunks": chunks,
        "topics": summary.get("topics_discussed", []),
    }
