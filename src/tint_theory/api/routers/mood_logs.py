"""POST /mood-logs — MOOD PICK 기록(동의 기반)과 패턴."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from tint_theory.api.deps import Container, current_user, get_container
from tint_theory.api.schemas import MoodLogRequest

router = APIRouter(tags=["Mood Log"])


@router.post("/mood-logs", status_code=201)
def create_mood_log(
    body: MoodLogRequest,
    user_id: str = Depends(current_user),
    container: Container = Depends(get_container),
) -> dict[str, Any]:
    log = container.moods.add(user_id, body.mood, body.shade_id, body.note, body.consent)
    return {
        "id": log.id,
        "mood": log.mood,
        "shade_id": log.shade_id,
        "created_at": log.created_at.isoformat(),
        "pattern": container.moods.pattern(user_id),
    }
