"""Business logic for chat sessions and stateless (no-memory) Gemini replies."""

from __future__ import annotations

import json
import uuid
from typing import Any

from app.db import db_session
from app.services.llm import generate_text
from app.services.memory_service import (
    build_memory_prompt,
    load_session_memory,
    parse_summary,
)
from app.services.diagram_service import build_diagram_instruction, diagram_mode
from app.services.pace_service import (
    build_pace_instruction,
    get_latest_session_pace,
    should_allow_question,
)
from app.services.rag_service import extract_citations, search_hybrid


def _parse_citations(raw: str | None) -> list[dict[str, Any]]:
    if not raw:
        return []
    try:
        data = json.loads(raw)
        return data if isinstance(data, list) else []
    except json.JSONDecodeError:
        return []


def _ensure_learner(conn: Any, learner_id: str) -> None:
    conn.execute(
        "INSERT OR IGNORE INTO learners (id, name) VALUES (?, ?)",
        (learner_id, "Demo Learner" if learner_id == "default" else learner_id),
    )


def _auto_title(text: str, max_len: int = 38) -> str:
    clean = " ".join(text.split())
    if len(clean) <= max_len:
        return clean or "New Chat"
    return clean[: max_len - 1].rstrip() + "…"


def create_session(
    *,
    title: str = "New Chat",
    pdf_id: str | None = None,
    learner_id: str = "default",
) -> dict[str, Any]:
    session_id = uuid.uuid4().hex
    clean_title = title.strip() or "New Chat"
    with db_session() as conn:
        _ensure_learner(conn, learner_id)
        conn.execute(
            """
            INSERT INTO sessions (id, learner_id, pdf_id, title)
            VALUES (?, ?, ?, ?)
            """,
            (session_id, learner_id, pdf_id, clean_title),
        )
        row = conn.execute(
            """
            SELECT id, learner_id, pdf_id, title, 0 AS message_count, created_at, updated_at
            FROM sessions
            WHERE id = ?
            """,
            (session_id,),
        ).fetchone()
    return dict(row)


def list_sessions(learner_id: str = "default", pdf_id: str | None = None) -> list[dict[str, Any]]:
    with db_session() as conn:
        if pdf_id:
            rows = conn.execute(
                """
                SELECT
                    s.id, s.learner_id, s.pdf_id, s.title,
                    COUNT(m.id) AS message_count, s.created_at, s.updated_at
                FROM sessions s
                LEFT JOIN messages m ON m.session_id = s.id
                WHERE s.learner_id = ? AND s.pdf_id = ?
                GROUP BY s.id
                ORDER BY s.updated_at DESC, s.created_at DESC
                """,
                (learner_id, pdf_id),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT
                    s.id, s.learner_id, s.pdf_id, s.title,
                    COUNT(m.id) AS message_count, s.created_at, s.updated_at
                FROM sessions s
                LEFT JOIN messages m ON m.session_id = s.id
                WHERE s.learner_id = ?
                GROUP BY s.id
                ORDER BY s.updated_at DESC, s.created_at DESC
                """,
                (learner_id,),
            ).fetchall()
    return [dict(r) for r in rows]


def get_session_detail(session_id: str) -> dict[str, Any] | None:
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT
                s.id,
                s.learner_id,
                s.pdf_id,
                s.title,
                s.summary_json,
                COUNT(m.id) AS message_count,
                s.created_at,
                s.updated_at
            FROM sessions s
            LEFT JOIN messages m ON m.session_id = s.id
            WHERE s.id = ?
            GROUP BY s.id
            """,
            (session_id,),
        ).fetchone()
        if not row:
            return None
        messages = conn.execute(
            """
            SELECT id, session_id, role, content, citations_json, created_at
            FROM messages
            WHERE session_id = ?
            ORDER BY id ASC
            """,
            (session_id,),
        ).fetchall()
    data = dict(row)
    data["summary_json"] = parse_summary(data.get("summary_json"))
    data["pace"] = get_latest_session_pace(data["learner_id"], session_id)
    data["messages"] = [
        {
            "id": m["id"],
            "session_id": m["session_id"],
            "role": m["role"],
            "content": m["content"],
            "citations": _parse_citations(m["citations_json"]),
            "created_at": m["created_at"],
        }
        for m in messages
    ]
    return data


def rename_session(session_id: str, title: str) -> dict[str, Any] | None:
    clean_title = title.strip()
    if not clean_title:
        raise ValueError("Title cannot be empty.")
    with db_session() as conn:
        cur = conn.execute(
            """
            UPDATE sessions
            SET title = ?, updated_at = datetime('now')
            WHERE id = ?
            """,
            (clean_title, session_id),
        )
        if cur.rowcount == 0:
            return None
    detail = get_session_detail(session_id)
    if detail:
        detail.pop("messages", None)
    return detail


def delete_session(session_id: str) -> bool:
    with db_session() as conn:
        cur = conn.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        return cur.rowcount > 0


def send_message(
    session_id: str,
    content: str,
    *,
    mode: str = "memory",
    model_tier: str = "fast",
) -> dict[str, Any] | None:
    """Save user message, call Gemini (stateless or isolated session memory), and save reply."""
    clean_content = content.strip()
    if not clean_content:
        raise ValueError("Message content cannot be empty.")

    with db_session() as conn:
        session_row = conn.execute(
            "SELECT id, learner_id, title, pdf_id FROM sessions WHERE id = ?",
            (session_id,),
        ).fetchone()
        if not session_row:
            return None
        count_row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM messages WHERE session_id = ?",
            (session_id,),
        ).fetchone()
        is_first_message = (count_row["cnt"] if count_row else 0) == 0

    learner_id = session_row["learner_id"]
    pdf_id = session_row["pdf_id"]
    memory = load_session_memory(session_id) if mode == "memory" else None
    recent_msgs = (memory or {}).get("recent_messages") or []
    pace_info = get_latest_session_pace(learner_id, session_id) if mode == "memory" else None
    allow_q = should_allow_question(clean_content, recent_msgs) if mode == "memory" else False
    d_mode = diagram_mode(clean_content, pace_info, recent_msgs)
    pace_block = build_pace_instruction(pace_info, allow_question=allow_q) if mode == "memory" else ""
    diagram_block = build_diagram_instruction(d_mode, user_message=clean_content)

    citations: list[dict[str, Any]] = []
    rag_context_block = ""

    if pdf_id:
        retrieved = search_hybrid(pdf_id, clean_content, top_k=4)
        citations = extract_citations(retrieved)
        if retrieved:
            formatted = "\n\n".join(
                f"[p.{c['page_num']}] {c['text']}" for c in retrieved
            )
            rag_context_block = f"COURSE_CONTEXT (from the uploaded PDF):\n{formatted}\n\n"

    if mode == "memory" and memory is not None:
        base_prompt = build_memory_prompt(clean_content, memory)
    else:
        base_prompt = f"NEW_STUDENT_MESSAGE:\n{clean_content}"

    prompt = f"{rag_context_block}{base_prompt}"

    if pdf_id:
        system_instruction = (
            "You are ShikshaSetu AI, a grounded study tutor for the learner's uploaded PDF. "
            "Answer ONLY using COURSE_CONTEXT. "
            "Cite page numbers inline like [p.1] or [p.4]. "
            "If the answer is not in COURSE_CONTEXT, clearly say that it is not covered in this PDF and do NOT guess. "
            "Match the student's language (English, Hindi, or Hinglish) and keep explanations simple and clear. "
            f"{pace_block} {diagram_block}"
        ).strip()
    elif mode == "memory":
        system_instruction = (
            "You are ShikshaSetu AI, a helpful and concise study tutor. "
            "Use SESSION_SUMMARY and RECENT_TURNS to maintain continuity within this session. "
            "Never invent details that were not shared in this session. "
            f"{pace_block} {diagram_block}"
        ).strip()
    else:
        system_instruction = f"You are ShikshaSetu AI, a helpful and concise study assistant. {diagram_block}".strip()

    effective_tier = "smart" if d_mode == "required" else (model_tier if model_tier in ("fast", "smart") else "fast")

    reply_text = generate_text(
        prompt,
        system_instruction=system_instruction,
        use_helper=False,
        model_tier=effective_tier,
        temperature=0.25 if pdf_id else 0.35,
    )

    new_title = _auto_title(clean_content) if (is_first_message and session_row["title"] == "New Chat") else session_row["title"]
    citations_raw = json.dumps(citations, ensure_ascii=False)

    with db_session() as conn:
        user_cur = conn.execute(
            "INSERT INTO messages (session_id, role, content) VALUES (?, 'user', ?)",
            (session_id, clean_content),
        )
        user_msg_id = user_cur.lastrowid

        asst_cur = conn.execute(
            "INSERT INTO messages (session_id, role, content, citations_json) VALUES (?, 'assistant', ?, ?)",
            (session_id, reply_text, citations_raw),
        )
        asst_msg_id = asst_cur.lastrowid

        conn.execute(
            "UPDATE sessions SET title = ?, updated_at = datetime('now') WHERE id = ?",
            (new_title, session_id),
        )

        user_row = conn.execute(
            "SELECT id, session_id, role, content, created_at FROM messages WHERE id = ?",
            (user_msg_id,),
        ).fetchone()
        asst_row = conn.execute(
            "SELECT id, session_id, role, content, created_at FROM messages WHERE id = ?",
            (asst_msg_id,),
        ).fetchone()

    user_msg = {**dict(user_row), "citations": []}
    asst_msg = {**dict(asst_row), "citations": citations}

    return {
        "session_id": session_id,
        "session_title": new_title,
        "user_message": user_msg,
        "assistant_message": asst_msg,
        "citations": citations,
        "pace": pace_info,
        "mode": mode,
        "model_tier_used": effective_tier,
        "_meta": {"learner_id": learner_id, "pdf_id": pdf_id},
    }
