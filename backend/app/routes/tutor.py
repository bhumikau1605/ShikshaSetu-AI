"""AI tutor Q&A API endpoints.

Connects the existing AI ``TutorService`` and ``ContextAssembler`` to
HTTP. Conversation history is persisted exclusively in the application's
``messages`` table (the canonical conversation-history store). The AI
module's ``conversation_messages`` table is not written to by this
route, avoiding duplicate message records.

The route loads recent messages from the ``messages`` table, passes them
as context to the tutor service, then appends the user and assistant
turns back to the same table.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.schemas.ai import TutorRequestSchema, TutorResponseOut
from app.services.ai_exception_handler import ai_error_to_http
from app.services.ai_factory import create_llm_provider, create_tutor_service
from ai.exceptions import AIError
from ai.memory.repository import (
    LearningSummaryRepository,
    MessageRepository,
)
from ai.memory.service import MemoryService

router = APIRouter(prefix="/api/tutor", tags=["ai-tutor"])

RECENT_MESSAGES_LIMIT = 10


def _tutor_response_to_out(response) -> TutorResponseOut:
    """Convert an AI TutorResponse to the API response schema."""
    return TutorResponseOut(
        answer=response.answer,
        language=response.language,
        source_references=[
            {
                "chunk_id": ref.chunk_id,
                "page_number": ref.page_number,
            }
            for ref in response.source_references
        ],
        follow_up_question=response.follow_up_question,
        concept_check=response.concept_check,
    )


async def _load_recent_messages(
    session: AsyncSession, session_id: str, limit: int = RECENT_MESSAGES_LIMIT
) -> list[dict[str, Any]]:
    """Load recent verbatim messages from the application messages table.

    Returns messages ordered oldest-first, suitable for passing as
    context to the tutor service.
    """
    result = await session.execute(
        text(
            """
            SELECT role, content
            FROM messages
            WHERE session_id = :session_id
            ORDER BY id DESC
            LIMIT :limit
            """
        ),
        {"session_id": session_id, "limit": limit},
    )
    rows = result.mappings().all()
    # Reverse to oldest-first
    return [
        {"role": row["role"], "content": row["content"]}
        for row in reversed(rows)
    ]


async def _save_message(
    session: AsyncSession,
    session_id: str,
    role: str,
    content: str,
    citations_json: str = "[]",
) -> None:
    """Persist a single message to the application messages table."""
    await session.execute(
        text(
            """
            INSERT INTO messages (session_id, role, content, citations_json, move, summarized)
            VALUES (:session_id, :role, :content, :citations_json, '', 0)
            """
        ),
        {
            "session_id": session_id,
            "role": role,
            "content": content,
            "citations_json": citations_json,
        },
    )


@router.post("/questions", response_model=TutorResponseOut)
async def tutor_question(
    payload: TutorRequestSchema,
    session: AsyncSession = Depends(get_session),
) -> TutorResponseOut:
    """Ask the AI tutor a document-grounded question.

    Accepts a session ID, document ID, and question. Retrieves relevant
    document context, assembles conversation history from the
    application's ``messages`` table, and returns a grounded response
    with validated source references.

    The user question and assistant reply are persisted to the
    application's ``messages`` table. No duplicate records are written
    to the AI module's ``conversation_messages`` table.
    """
    # Verify the session exists
    session_exists = await session.execute(
        text("SELECT 1 FROM sessions WHERE id = :session_id"),
        {"session_id": payload.session_id},
    )
    if not session_exists.first():
        raise HTTPException(status_code=404, detail="Session not found.")

    # Verify the document exists
    doc_exists = await session.execute(
        text("SELECT 1 FROM documents WHERE document_id = :document_id"),
        {"document_id": payload.document_id},
    )
    if not doc_exists.first():
        raise HTTPException(status_code=404, detail="Document not found.")

    # Load recent conversation history from the canonical messages table
    recent_messages = await _load_recent_messages(
        session, payload.session_id, limit=RECENT_MESSAGES_LIMIT
    )

    # Load the rolling learning summary from the sessions table
    summary_result = await session.execute(
        text("SELECT summary_json FROM sessions WHERE id = :session_id"),
        {"session_id": payload.session_id},
    )
    summary_row = summary_result.mappings().first()
    raw_summary = summary_row["summary_json"] if summary_row else "{}"
    if raw_summary:
        try:
            import json as _json

            summary_dict = _json.loads(raw_summary)
            if isinstance(summary_dict, dict):
                # Flatten summary into a compact string for the context assembler
                parts = []
                for key in ("current_focus", "working_examples", "recent_confusions", "next_step"):
                    val = summary_dict.get(key)
                    if isinstance(val, list):
                        parts.append(f"{key}: {', '.join(val)}")
                    elif val:
                        parts.append(f"{key}: {val}")
                learning_summary = "; ".join(parts) if parts else None
            else:
                learning_summary = None
        except Exception:
            learning_summary = None
    else:
        learning_summary = None

    try:
        service = create_tutor_service(session)

        # Build tutor request for the AI service
        from ai.tutor.schemas import TutorRequest

        tutor_request = TutorRequest(
            session_id=payload.session_id,
            document_id=payload.document_id,
            question=payload.question,
            language=payload.language,
            level=payload.level,
            learning_preference=payload.learning_preference,
        )

        # Assemble context (embeds question, retrieves chunks, loads history)
        context = await service._context_assembler.assemble(
            document_id=payload.document_id,
            question=payload.question,
            language=payload.language,
            level=payload.level,
            learning_preference=payload.learning_preference,
            messages=recent_messages,
            learning_summary=learning_summary,
        )

        # Generate tutor response
        response = await service.answer_question(tutor_request, context)
    except AIError as exc:
        raise ai_error_to_http(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    # Persist user and assistant messages to the canonical messages table
    citations_json = (
        '[' + ','.join(
            f'{{\"chunk_id\":\"{ref.chunk_id}\",\"page_number\":{ref.page_number}}}'
            for ref in response.source_references
        ) + ']'
    )
    await _save_message(session, payload.session_id, "user", payload.question)
    await _save_message(
        session, payload.session_id, "assistant", response.answer, citations_json
    )

    # Update rolling learning summary using the MemoryService interval policy.
    # The summary is persisted to the AI-domain learning_summaries table and
    # synced to sessions.summary_json so the next tutor request reads it.
    try:
        message_repo = MessageRepository(session)
        summary_repo = LearningSummaryRepository(session)
        llm = create_llm_provider()
        memory_service = MemoryService(
            message_repository=message_repo,
            summary_repository=summary_repo,
            llm_provider=llm,
        )

        should_update = await memory_service.should_update_summary(
            session_id=payload.session_id,
            document_id=payload.document_id,
        )
        if should_update:
            new_info = (
                f"User asked: {payload.question}\n"
                f"Assistant answered: {response.answer}"
            )
            updated = await memory_service.update_summary(
                session_id=payload.session_id,
                document_id=payload.document_id,
                new_info=new_info,
                llm_provider=llm,
            )
            # Sync to sessions.summary_json using the SAME schema keys that
            # the read path expects (current_focus, working_examples,
            # recent_confusions, next_step).
            import json as _json

            summary_json = _json.dumps(updated.model_dump(), ensure_ascii=False)
            await session.execute(
                text(
                    "UPDATE sessions SET summary_json = :summary_json WHERE id = :session_id"
                ),
                {"summary_json": summary_json, "session_id": payload.session_id},
            )
    except Exception:
        # Summary update failures must not break the tutor response.
        pass

    return _tutor_response_to_out(response)
