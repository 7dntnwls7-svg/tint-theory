"""GET /me/beauty-id (+ 선호 수정, 무드 기록 조회, 동의 철회용 삭제 경로)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query

from tint_theory.api.deps import Container, current_user, get_container
from tint_theory.api.routers.mood_logs import mood_log_view
from tint_theory.api.schemas import PreferencesUpdate

router = APIRouter(tags=["Profile"])


@router.get("/me/beauty-id")
def get_beauty_id(
    user_id: str = Depends(current_user), container: Container = Depends(get_container)
) -> dict[str, Any]:
    return container.profiles.beauty_id(user_id)


@router.patch("/me/beauty-id")
def update_beauty_id(
    body: PreferencesUpdate,
    user_id: str = Depends(current_user),
    container: Container = Depends(get_container),
) -> dict[str, Any]:
    container.profiles.update_preferences(user_id, body.caution_ingredients, body.body_type)
    return container.profiles.beauty_id(user_id)


@router.delete("/me/beauty-id")
def delete_beauty_id(
    user_id: str = Depends(current_user), container: Container = Depends(get_container)
) -> dict[str, int]:
    """진단 기록과 Beauty ID를 모두 지운다(동의 철회)."""
    return container.profiles.delete_beauty_id(user_id)


@router.get("/me/mood-logs")
def list_mood_logs(
    limit: int = Query(default=30, ge=1, le=100),
    user_id: str = Depends(current_user),
    container: Container = Depends(get_container),
) -> dict[str, Any]:
    """내 무드 기록(최근 것부터)과 패턴. 기록 화면의 주간 흐름에 쓴다."""
    logs = container.moods.history(user_id, limit)
    return {
        "items": [mood_log_view(log) for log in logs],
        "pattern": container.moods.pattern(user_id),
    }


@router.delete("/me/mood-logs")
def delete_mood_logs(
    user_id: str = Depends(current_user), container: Container = Depends(get_container)
) -> dict[str, int]:
    """무드 기록을 모두 지운다(동의 철회)."""
    return container.moods.delete_all(user_id)
