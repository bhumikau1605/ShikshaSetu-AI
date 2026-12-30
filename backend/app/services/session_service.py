"""Business logic for chat sessions and stateless (no-memory) Gemini replies (PostgreSQL + SQLAlchemy async)."""

from __future__ import annotations

import json
import uuid
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import AsyncSession, get_session
from app.services.llm import generate_text_async
from app.services.memory_service import (
    build_learner_context,
    build_memory_prompt,
    load_session_memory,
    parse_summary,
    resolve_document_id_by_session,
)
from app.services.diagram_service import build_diagram_instruction, diagram_mode
from app.services.pace_service import (
    build_pace_instruction,
    get_latest_session_pace,
    should_allow_question,
)
from app.services.rag_service import extract_citations, search_hybrid


PERFORMANCE_ANALYSIS_DIRECTIVE = (
    "Performance-analysis directive: When the question asks about "
    "quiz performance, weak concepts, strong concepts, or what to "
    "practise next, answer STRICTLY from the LEARNING_DATA block "
    "(the persisted quiz records; use only records belonging to "
    "the currently selected document/session). Your answer must "
    "consist only of: (1) the list of weak concepts with their "
    "actual attempt counts and accuracy, (2) the list of strong "
    "concepts with their actual accuracy and attempt counts, "
    "(3) which concepts need improvement, and (4) the recommended "
    "next study steps, all taken only from the recorded quiz data. "
    "If there is insufficient quiz data (no records, or a concept "
    "without performance records), say so clearly instead of "
    "estimating. Do not add analogies, stories, kitchen/food "
    "examples, everyday-example suggestions, hypothetical examples, "
    "visualisations (including mermaid blocks), or any content "
    "beyond the recorded quiz data, and do not explain how the "
    "quiz-analysis algorithm works."
)

_PERFORMANCE_QUERY_PATTERNS = (
    "weak topic",
    "weak concept",
    "strong in",
    "strong topic",
    "strong concept",
    "how did i perform",
    "how did my",
    "quiz performance",
    "show me my quiz",
    "my performance",
    "quiz records",
    "practise next",
    "practice next",
)


def is_performance_analysis_query(content: str | None) -> bool:
    """Detect questions that ask for quiz-performance reporting.

    Only performance-analysis questions (weak topics, strong
    topics, performance summaries, next topics to practise) get
    the strict data-driven response directive; normal
    educational questions are unaffected.
    """
    if not content:
        return False
    text = content.lower()
    return any(pattern in text for pattern in _PERFORMANCE_QUERY_PATTERNS)


def _parse_citations(raw: str | None) -> list[dict[str, Any]]:
    if not raw:
        return []
    try:
        data = json.loads(raw)
        if not isinstance(data, list):
            return []
        # Convert stored format {chunk_id, page_number} to CitationOut format {page, section}
        converted = []
        for c in data:
            if isinstance(c, dict):
                converted.append({
                    "page": c.get("page_number", c.get("page", 0)),
                    "section": c.get("section", ""),
                })
        return converted
    except json.JSONDecodeError:
        return []


async def _ensure_learner(session: AsyncSession, learner_id: str) -> None:
    await session.execute(
        text(
            """
            INSERT INTO learners (id, name) VALUES (:id, :name)
            ON CONFLICT (id) DO NOTHING
            """
        ),
        {
            "id": learner_id,
            "name": "Demo Learner" if learner_id == "default" else learner_id,
        },
    )


def _auto_title(text: str, max_len: int = 38) -> str:
    clean = " ".join(text.split())
    if len(clean) <= max_len:
        return clean or "New Chat"
    return clean[: max_len - 1].rstrip() + "…"


async def create_session(
    *,
    title: str = "New Chat",
    pdf_id: str | None = None,
    learner_id: str = "default",
) -> dict[str, Any]:
    session_id = uuid.uuid4().hex
    clean_title = title.strip() or "New Chat"
    async for session in get_session():
        await _ensure_learner(session, learner_id)
        await session.execute(
            text(
                """
                INSERT INTO sessions (id, learner_id, pdf_id, title)
                VALUES (:id, :learner_id, :pdf_id, :title)
                """
            ),
            {
                "id": session_id,
                "learner_id": learner_id,
                "pdf_id": pdf_id,
                "title": clean_title,
            },
        )
        result = await session.execute(
            text(
                """
                SELECT id, learner_id, pdf_id, title, 0 AS message_count, created_at, updated_at
                FROM sessions
                WHERE id = :id
                """
            ),
            {"id": session_id},
        )
        row = result.mappings().first()
    data = dict(row) if row else {}
    if data:
        for key in ("created_at", "updated_at"):
            val = data.get(key)
            if hasattr(val, "isoformat"):
                data[key] = val.isoformat()
    return data


async def list_sessions(
    learner_id: str = "default", pdf_id: str | None = None
) -> list[dict[str, Any]]:
    async for session in get_session():
        if pdf_id:
            result = await session.execute(
                text(
                    """
                    SELECT
                        s.id, s.learner_id, s.pdf_id, s.title,
                        COUNT(m.id) AS message_count, s.created_at, s.updated_at
                    FROM sessions s
                    LEFT JOIN messages m ON m.session_id = s.id
                    WHERE s.learner_id = :learner_id AND s.pdf_id = :pdf_id
                    GROUP BY s.id
                    ORDER BY s.updated_at DESC, s.created_at DESC
                    """
                ),
                {"learner_id": learner_id, "pdf_id": pdf_id},
            )
        else:
            result = await session.execute(
                text(
                    """
                    SELECT
                        s.id, s.learner_id, s.pdf_id, s.title,
                        COUNT(m.id) AS message_count, s.created_at, s.updated_at
                    FROM sessions s
                    LEFT JOIN messages m ON m.session_id = s.id
                    WHERE s.learner_id = :learner_id
                    GROUP BY s.id
                    ORDER BY s.updated_at DESC, s.created_at DESC
                    """
                ),
                {"learner_id": learner_id},
            )
    return [dict(r) for r in result.mappings().all()]


async def get_session_detail(session_id: str) -> dict[str, Any] | None:
    async for session in get_session():
        result = await session.execute(
            text(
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
                WHERE s.id = :session_id
                GROUP BY s.id
                """
            ),
            {"session_id": session_id},
        )
        row = result.mappings().first()
        if not row:
            return None
        messages_result = await session.execute(
            text(
                """
                SELECT id, session_id, role, content, citations_json, created_at
                FROM messages
                WHERE session_id = :session_id
                ORDER BY id ASC
                """
            ),
            {"session_id": session_id},
        )
    data = dict(row)
    data["summary_json"] = parse_summary(data.get("summary_json"))
    data["pace"] = await get_latest_session_pace(data["learner_id"], session_id)
    # Convert datetime fields to ISO format strings for JSON serialization
    for key in ("created_at", "updated_at"):
        val = data.get(key)
        if hasattr(val, "isoformat"):
            data[key] = val.isoformat()
    data["messages"] = [
        {
            "id": m["id"],
            "session_id": m["session_id"],
            "role": m["role"],
            "content": m["content"],
            "citations": _parse_citations(m["citations_json"]),
            "created_at": m["created_at"].isoformat() if hasattr(m["created_at"], "isoformat") else str(m["created_at"]),
        }
        for m in messages_result.mappings().all()
    ]
    return data


async def rename_session(session_id: str, title: str) -> dict[str, Any] | None:
    clean_title = title.strip()
    if not clean_title:
        raise ValueError("Title cannot be empty.")
    async for session in get_session():
        result = await session.execute(
            text(
                """
                UPDATE sessions
                SET title = :title, updated_at = now()
                WHERE id = :session_id
                """
            ),
            {"title": clean_title, "session_id": session_id},
        )
        if result.rowcount == 0:
            return None
    detail = await get_session_detail(session_id)
    if detail:
        detail.pop("messages", None)
    return detail


async def delete_session(session_id: str) -> bool:
    async for session in get_session():
        result = await session.execute(
            text("DELETE FROM sessions WHERE id = :session_id"),
            {"session_id": session_id},
        )
        return result.rowcount > 0


async def send_message(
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

    async for session in get_session():
        result = await session.execute(
            text(
                "SELECT id, learner_id, title, pdf_id FROM sessions WHERE id = :session_id"
            ),
            {"session_id": session_id},
        )
        session_row = result.mappings().first()
        if not session_row:
            return None
        document_id = await resolve_document_id_by_session(session, session_id)
        count_result = await session.execute(
            text(
                "SELECT COUNT(*) AS cnt FROM messages WHERE session_id = :session_id"
            ),
            {"session_id": session_id},
        )
        count_row = count_result.mappings().first()
        is_first_message = (count_row["cnt"] if count_row else 0) == 0

    learner_id = session_row["learner_id"]
    pdf_id = session_row["pdf_id"]
    memory = await load_session_memory(session_id) if mode == "memory" else None
    recent_msgs = (memory or {}).get("recent_messages") or []
    pace_info = (
        await get_latest_session_pace(learner_id, session_id)
        if mode == "memory"
        else None
    )
    allow_q = should_allow_question(clean_content, recent_msgs) if mode == "memory" else False
    d_mode = diagram_mode(clean_content, pace_info, recent_msgs)
    pace_block = (
        build_pace_instruction(pace_info, allow_question=allow_q)
        if mode == "memory"
        else ""
    )
    diagram_block = build_diagram_instruction(d_mode, user_message=clean_content)

    citations: list[dict[str, Any]] = []
    rag_context_block = ""

    if pdf_id:
        retrieved = await search_hybrid(pdf_id, clean_content, top_k=4)
        citations = extract_citations(retrieved)
        if retrieved:
            formatted = "\n\n".join(
                f"[p.{c['page_num']}] {c['text']}" for c in retrieved
            )
            rag_context_block = f"COURSE_CONTEXT (from the uploaded PDF):\n{formatted}\n\n"

    if mode == "memory" and memory is not None:
        learner_ctx = await build_learner_context(
            learner_id,
            current_session_id=session_id,
            document_id=document_id,
        )
        base_prompt = build_memory_prompt(
            clean_content, memory, learner_context=learner_ctx
        )
    else:
        base_prompt = f"NEW_STUDENT_MESSAGE:\n{clean_content}"

    prompt = f"{rag_context_block}{base_prompt}"

    if pdf_id:
        system_instruction = (
            "You are ShikshaSetu AI, a grounded study tutor for the learner's uploaded PDF. "
            "Answer primarily using COURSE_CONTEXT; when the prompt includes LEARNING_DATA (the student's persisted quiz performance and cross-session history), you may also use that data to answer questions about quiz marks, weak concepts, or previously discussed topics across sessions. "
            "Cite page numbers inline like [p.1] or [p.4]. "
            "If the answer is not in COURSE_CONTEXT, clearly say that it is not covered in this PDF and do NOT guess. "
            "Match the student's language (English, Hindi, or Hinglish) and keep explanations simple and clear. "
            f"{pace_block} {diagram_block}"
        ).strip()
    elif mode == "memory":
        system_instruction = (
            "You are ShikshaSetu AI, a helpful and concise study tutor. "
            "Use SESSION_SUMMARY, RECENT_TURNS, and LEARNING_DATA (this student's cross-session history and persisted quiz performance) to maintain continuity. "
            "When the student asks what they previously discussed or asked "
            "(e.g. 'did I ask about X?' or 'what topics did we cover?'), "
            "answer STRICTLY from SESSION_SUMMARY.topics_discussed, the other "
            "summary fields, and RECENT_TURNS. If the topic appears there, "
            "confirm it and briefly recall what was said. If it is genuinely "
            "absent from both, say you do not see it in this session — "
            "never invent prior conversations and never deny a topic that "
            "is listed in the summary. "
            "Never invent details that were not shared in this session. "
            f"{pace_block} {diagram_block}"
        ).strip()
    else:
        system_instruction = f"You are ShikshaSetu AI, a helpful and concise study assistant. {diagram_block}".strip()

    if mode == "memory" and is_performance_analysis_query(clean_content):
        # Performance-analysis questions get a strict,
        # data-driven system instruction only (no base
        # educational instructions that invite analogies,
        # diagrams or stories).
        system_instruction = PERFORMANCE_ANALYSIS_DIRECTIVE

    effective_tier = (
        "smart"
        if d_mode == "required"
        else (model_tier if model_tier in ("fast", "smart") else "fast")
    )

    reply_text = await generate_text_async(
        prompt,
        system_instruction=system_instruction,
        use_helper=False,
        model_tier=effective_tier,
        temperature=0.25 if pdf_id else 0.35,
    )

    new_title = (
        _auto_title(clean_content)
        if (is_first_message and session_row["title"] == "New Chat")
        else session_row["title"]
    )
    citations_raw = json.dumps(citations, ensure_ascii=False)

    async for session in get_session():
        user_result = await session.execute(
            text(
                "INSERT INTO messages (session_id, role, content) VALUES (:session_id, 'user', :content) RETURNING id"
            ),
            {"session_id": session_id, "content": clean_content},
        )
        user_msg_id = user_result.scalar()

        asst_result = await session.execute(
            text(
                "INSERT INTO messages (session_id, role, content, citations_json) VALUES (:session_id, 'assistant', :content, :citations) RETURNING id"
            ),
            {
                "session_id": session_id,
                "content": reply_text,
                "citations": citations_raw,
            },
        )
        asst_msg_id = asst_result.scalar()

        await session.execute(
            text(
                "UPDATE sessions SET title = :title, updated_at = now() WHERE id = :session_id"
            ),
            {"title": new_title, "session_id": session_id},
        )

        user_row_result = await session.execute(
            text(
                "SELECT id, session_id, role, content, created_at FROM messages WHERE id = :id"
            ),
            {"id": user_msg_id},
        )
        user_row = user_row_result.mappings().first()

        asst_row_result = await session.execute(
            text(
                "SELECT id, session_id, role, content, created_at FROM messages WHERE id = :id"
            ),
            {"id": asst_msg_id},
        )
        asst_row = asst_row_result.mappings().first()

    user_msg = {**dict(user_row), "citations": []} if user_row else {}
    asst_msg = {**dict(asst_row), "citations": citations} if asst_row else {}
    for _m in (user_msg, asst_msg):
        for _k in ("created_at",):
            _v = _m.get(_k)
            if hasattr(_v, "isoformat"):
                _m[_k] = _v.isoformat()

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
