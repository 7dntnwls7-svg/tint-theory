"""GET /me/beauty-id (+ 선호 수정, 동의 철회용 삭제 경로)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from tint_theory.api.deps import Container, current_user, get_container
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


@router.delete("/me/mood-logs")
def delete_mood_logs(
    user_id: str = Depends(current_user), container: Container = Depends(get_container)
) -> dict[str, int]:
    """무드 기록을 모두 지운다(동의 철회)."""
    return container.moods.delete_all(user_id)
