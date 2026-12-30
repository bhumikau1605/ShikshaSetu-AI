"""REST endpoints for multi-session stateless chat (PostgreSQL + SQLAlchemy async)."""

from __future__ import annotations

import logging

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query

from app.schemas.session import (
    MessageCreate,
    SendMessageResponse,
    SessionCreate,
    SessionDetailOut,
    SessionOut,
    SessionUpdate,
)
from app.services.llm import LLMNotConfiguredError
from app.services.memory_service import maybe_update_summary
from app.services.pace_service import assess_and_update_pace
from app.services.session_service import (
    create_session,
    delete_session,
    get_session_detail,
    list_sessions,
    rename_session,
    send_message,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/sessions", tags=["sessions"])


@router.post("", response_model=SessionOut, status_code=201)
async def api_create_session(payload: SessionCreate) -> dict:
    return await create_session(
        title=payload.title,
        pdf_id=payload.pdf_id,
        learner_id=payload.learner_id,
    )


@router.get("")
async def api_list_sessions(
    learner_id: str = Query(default="default"),
    pdf_id: str | None = Query(default=None),
) -> dict:
    return {"sessions": await list_sessions(learner_id, pdf_id=pdf_id)}


@router.get("/{session_id}", response_model=SessionDetailOut)
async def api_get_session(session_id: str) -> dict:
    session = await get_session_detail(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")
    return session


@router.patch("/{session_id}", response_model=SessionOut)
async def api_rename_session(session_id: str, payload: SessionUpdate) -> dict:
    try:
        updated = await rename_session(session_id, payload.title)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not updated:
        raise HTTPException(status_code=404, detail="Session not found.")
    return updated


@router.delete("/{session_id}")
async def api_delete_session(session_id: str) -> dict:
    deleted = await delete_session(session_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Session not found.")
    return {"deleted": True, "session_id": session_id}


@router.post("/{session_id}/messages", response_model=SendMessageResponse)
async def api_send_message(
    session_id: str,
    payload: MessageCreate,
    background_tasks: BackgroundTasks,
) -> dict:
    try:
        result = await send_message(
            session_id,
            payload.content,
            mode=payload.mode,
            model_tier=payload.model_tier,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Gemini call failed for session %s", session_id)
        raise HTTPException(status_code=502, detail=f"AI service error: {type(exc).__name__}") from exc

    if result is None:
        raise HTTPException(status_code=404, detail="Session not found.")

    if payload.mode == "memory":
        meta = result.pop("_meta", {})
        background_tasks.add_task(
            assess_and_update_pace,
            learner_id=meta.get("learner_id", "default"),
            session_id=session_id,
            user_message=payload.content,
            assistant_reply=result["assistant_message"]["content"],
            pdf_id=meta.get("pdf_id"),
        )
        background_tasks.add_task(maybe_update_summary, session_id)
    else:
        result.pop("_meta", None)
    return result
