"""Endpoints for learner per-topic mastery and adaptive pace."""

from __future__ import annotations

from fastapi import APIRouter, Query

from app.services.pace_service import get_learner_progress

router = APIRouter(prefix="/api/progress", tags=["progress"])


@router.get("")
def api_get_progress(learner_id: str = Query(default="default")) -> dict:
    return {
        "learner_id": learner_id,
        "topics": get_learner_progress(learner_id),
    }
