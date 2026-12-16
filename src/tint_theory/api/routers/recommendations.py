"""GET /recommendations (+ 피드백).

category=skincare면 바우만 타입 맞춤 루틴(context=skin). context=new_arrivals면 최근 1개월 신상 립
RAG(`services/new_arrivals.py`) 결과만 돌려준다(기존 추천 상품과 섞지 않음, q는 선택 질문,
lang=en이면 답변·이유·안내 문구가 영어).
"""

from __future__ import annotations

from dataclasses import asdict
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Path, Query

from tint_theory.api.deps import Container, current_user, get_container
from tint_theory.api.schemas import FeedbackRequest
from tint_theory.services.catalog import product_view, shade_view
from tint_theory.services.errors import InvalidInputError

router = APIRouter(tags=["Recommendation"])


@router.get("/recommendations")
def get_recommendations(
    category: Literal["lip", "blusher", "eyeshadow", "skincare"] = "lip",
    context: Literal["tone", "skin", "mood", "new_arrivals"] = "tone",
    limit: int = Query(default=5, ge=1, le=20),
    q: str | None = Query(default=None, min_length=1, max_length=200),
    lang: Literal["ko", "en"] = "ko",
    user_id: str = Depends(current_user),
    container: Container = Depends(get_container),
) -> dict[str, Any]:
    if context == "new_arrivals":
        if category != "lip":
            raise InvalidInputError("신상 추천(context=new_arrivals)은 category=lip만 지원합니다.")
        return container.new_arrivals.recommend(user_id, q, limit, lang)
    if q is not None:
        raise InvalidInputError("질문(q)은 context=new_arrivals에서만 쓸 수 있습니다.")
    if lang != "ko":
        raise InvalidInputError("영어 응답(lang=en)은 context=new_arrivals에서만 쓸 수 있습니다.")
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
