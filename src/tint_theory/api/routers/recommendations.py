"""GET /recommendations (+ 피드백). category=skincare면 바우만 타입 맞춤 루틴(context=skin)."""

from __future__ import annotations

from dataclasses import asdict
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Path, Query

from tint_theory.api.deps import Container, current_user, get_container
from tint_theory.api.schemas import FeedbackRequest
from tint_theory.services.catalog import product_view, shade_view

router = APIRouter(tags=["Recommendation"])


@router.get("/recommendations")
def get_recommendations(
    category: Literal["lip", "blusher", "eyeshadow", "skincare"] = "lip",
    context: Literal["tone", "skin", "mood"] = "tone",
    limit: int = Query(default=5, ge=1, le=20),
    user_id: str = Depends(current_user),
    container: Container = Depends(get_container),
) -> dict[str, Any]:
    if category == "skincare":
        return container.skincare.routine(user_id, context, limit)
    rec = container.recommendations.recommend(user_id, category, context, limit)
    items = []
    for item in rec.items:
        product = container.catalog.get_product(item.product_id)
        shade = container.catalog.get_shade(item.shade_id)
        items.append({**asdict(item), "product": product_view(product), "shade": shade_view(shade)})
    return {
        "id": rec.id,
        "category": rec.category,
        "context": rec.context,
        "bucket": rec.bucket,
        "candidate_scope": rec.candidate_scope,
        "weights": rec.weights,
        "items": items,
    }


@router.post("/recommendations/{recommendation_id}/feedback")
def post_feedback(
    recommendation_id: Annotated[str, Path(max_length=32)],
    body: FeedbackRequest,
    user_id: str = Depends(current_user),
    container: Container = Depends(get_container),
) -> dict[str, Any]:
    return container.recommendations.feedback(
        user_id, recommendation_id, body.shade_id, body.action
    )
