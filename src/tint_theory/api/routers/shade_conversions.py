"""POST /shade-conversions — 쉐이드(또는 색)와 가까운 다른 상품 쉐이드 찾기."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from tint_theory.api.deps import Container, get_container
from tint_theory.api.schemas import ShadeConversionRequest

router = APIRouter(tags=["Shade Conversion"])


@router.post("/shade-conversions")
def convert_shade(
    body: ShadeConversionRequest, container: Container = Depends(get_container)
) -> dict[str, Any]:
    return container.conversion.convert(
        source_shade_id=body.source_shade_id,
        lab=body.lab,
        hex_code=body.hex,
        target_product_id=body.target_product_id,
        target_brand=body.target_brand,
        category=body.category,
        limit=body.limit,
    )
