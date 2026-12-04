"""POST /benefits/calculate — 쿠폰·카드 혜택 계산(예시 정책)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from tint_theory.api.deps import Container, get_container
from tint_theory.api.schemas import BenefitRequest

router = APIRouter(tags=["Promotion & Benefit"])


@router.post("/benefits/calculate")
def calculate_benefits(
    body: BenefitRequest, container: Container = Depends(get_container)
) -> dict[str, Any]:
    return container.promotions.calculate(
        [item.model_dump() for item in body.items], body.coupon_code, body.card_id
    )
