"""GET /products/{id}/link — 구매 링크(올리브영 제휴 가정, 실패 시 캐시)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Path

from tint_theory.api.deps import Container, get_container, optional_user

router = APIRouter(tags=["Catalog & Search"])


@router.get("/products/{product_id}/link")
def get_product_link(
    product_id: str = Path(max_length=32),
    user_id: str | None = Depends(optional_user),
    container: Container = Depends(get_container),
) -> dict[str, Any]:
    return container.catalog.product_link(product_id, user_id)
