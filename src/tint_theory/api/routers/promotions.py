"""GET /promotions/winter — 겨울 프로모션 모아보기."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends

from tint_theory.api.deps import Container, get_container, optional_user

router = APIRouter(tags=["Promotion & Benefit"])


@router.get("/promotions/winter")
def get_winter_promotion(
    category: Literal["lip", "blusher", "eyeshadow"] | None = None,
    user_id: str | None = Depends(optional_user),
    container: Container = Depends(get_container),
) -> dict[str, Any]:
    return container.promotions.campaign("winter", user_id, category)
