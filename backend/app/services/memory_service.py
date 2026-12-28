"""Self-managed per-session memory: recent verbatim turns + rolling JSON summary."""

from __future__ import annotations

import json
import logging
from typing import Any

from pydantic import BaseModel, Field

from app.db import db_session
from app.services.llm import generate_json

logger = logging.getLogger(__name__)

RECENT_TURNS_LIMIT = 6
SUMMARY_TRIGGER_COUNT = 10
KEEP_UNSUMMARIZED_COUNT = 4


class SessionSummarySchema(BaseModel):
    current_focus: str = Field(default="")
    working_examples: list[str] = Field(default_factory=list)
    recent_confusions: list[str] = Field(default_factory=list)
    next_step: str = Field(default="")


def parse_summary(raw: str | None) -> dict[str, Any]:
    if not raw:
        return {}
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def load_session_memory(session_id: str) -> dict[str, Any]:
    """Load ONLY this session's rolling summary and last N verbatim turns."""
    with db_session() as conn:
        row = conn.execute(
            "SELECT summary_json FROM sessions WHERE id = ?",
            (session_id,),
        ).fetchone()
        summary = parse_summary(row["summary_json"] if row else "{}")

        rows = conn.execute(
            """
            SELECT id, role, content
            FROM messages
            WHERE session_id = ?
            ORDER BY id DESC
            LIMIT ?
            """,
            (session_id, RECENT_TURNS_LIMIT),
        ).fetchall()

    recent_messages = [dict(r) for r in reversed(rows)]
    return {"summary": summary, "recent_messages": recent_messages}


def build_memory_prompt(user_message: str, memory: dict[str, Any]) -> str:
    """Assemble a compact, grounded prompt from session summary + recent verbatim turns + new message."""
    parts: list[str] = []

    summary: dict[str, Any] = memory.get("summary") or {}
    if any(summary.get(k) for k in ("current_focus", "working_examples", "recent_confusions", "next_step")):
        parts.append("SESSION_SUMMARY (older turns from this chat only):")
        parts.append(json.dumps(summary, ensure_ascii=False))

    recent: list[dict[str, Any]] = memory.get("recent_messages") or []
    if recent:
        parts.append("RECENT_TURNS (verbatim):")
        for msg in recent:
            speaker = "Student" if msg["role"] == "user" else "Tutor"
            parts.append(f"{speaker}: {msg['content']}")

    parts.append(f"NEW_STUDENT_MESSAGE:\n{user_message}")
    return "\n\n".join(parts)


def maybe_update_summary(session_id: str) -> bool:
    """Fold older unsummarized turns into sessions.summary_json when threshold is exceeded."""
    with db_session() as conn:
        session_row = conn.execute(
            "SELECT summary_json FROM sessions WHERE id = ?",
            (session_id,),
        ).fetchone()
        if not session_row:
            return False

        unsummarized = conn.execute(
            """
            SELECT id, role, content
            FROM messages
            WHERE session_id = ? AND summarized = 0
            ORDER BY id ASC
            """,
            (session_id,),
        ).fetchall()

    if len(unsummarized) <= SUMMARY_TRIGGER_COUNT:
        return False

    to_fold = unsummarized[:-KEEP_UNSUMMARIZED_COUNT]
    if not to_fold:
        return False

    old_summary = parse_summary(session_row["summary_json"])
    transcript = "\n".join(
        f"{'Student' if r['role'] == 'user' else 'Tutor'}: {r['content']}"
        for r in to_fold
    )

    prompt = (
        "Update this student tutoring session summary in max 120 words.\n"
        "KEEP ONLY:\n"
        "1. current_focus: exact topic/concept being studied\n"
        "2. working_examples: analogies/examples that helped\n"
        "3. recent_confusions: mistakes, doubts, or key facts/codes the student asked to remember\n"
        "4. next_step: pending question or next concept\n"
        "DROP greetings ('hi', 'ok', 'thanks'), small talk, and redundant filler.\n\n"
        f"PREVIOUS_SUMMARY:\n{json.dumps(old_summary, ensure_ascii=False)}\n\n"
        f"OLD_TURNS_TO_FOLD:\n{transcript}"
    )

    try:
        updated = generate_json(
            prompt,
            SessionSummarySchema,
            system_instruction="You maintain concise, accurate study-session memory summaries.",
            use_helper=True,
            temperature=0.1,
        )
    except Exception as exc:
        logger.warning("Rolling summary update skipped for %s: %s", session_id, exc)
        return False

    ids_to_mark = [int(r["id"]) for r in to_fold]
    placeholders = ",".join("?" for _ in ids_to_mark)

    with db_session() as conn:
        conn.execute(
            "UPDATE sessions SET summary_json = ?, updated_at = datetime('now') WHERE id = ?",
            (json.dumps(updated.model_dump(), ensure_ascii=False), session_id),
        )
        conn.execute(
            f"UPDATE messages SET summarized = 1 WHERE session_id = ? AND id IN ({placeholders})",
            [session_id, *ids_to_mark],
        )
    return True
