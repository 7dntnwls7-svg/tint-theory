"""POST /mood-logs — MOOD PICK 기록(동의 기반)과 패턴. GET /me/mood-logs는 me.py."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from tint_theory.api.deps import Container, current_user, get_container
from tint_theory.api.schemas import MoodLogRequest
from tint_theory.models import MoodLog

router = APIRouter(tags=["Mood Log"])


@router.post("/mood-logs", status_code=201)
def create_mood_log(
    body: MoodLogRequest,
    user_id: str = Depends(current_user),
    container: Container = Depends(get_container),
) -> dict[str, Any]:
    log = container.moods.add(
        user_id,
        body.mood,
        body.shade_id,
        body.note,
        body.consent,
        level=body.level,
        emotions=body.emotions,
        factors=body.factors,
    )
    return {**mood_log_view(log), "pattern": container.moods.pattern(user_id)}


def mood_log_view(log: MoodLog) -> dict[str, Any]:
    return {
        "id": log.id,
        "mood": log.mood,
        "level": log.level,
        "emotions": list(log.emotions),
        "factors": list(log.factors),
        "shade_id": log.shade_id,
        "note": log.note,
        "created_at": log.created_at.isoformat(),
    }
