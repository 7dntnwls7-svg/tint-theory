"""스킨케어 루틴 추천(Figma 10-5): 내 바우만 타입으로 토너·세럼·크림·선케어를 단계별로 고른다.

상품명·효능 키워드만 보고 타입 글자별 필요(건성·지성·민감·색소·주름)에 맞춘다. 전성분은 확인하지
않은 설계 추정치다. 민감(S) 타입이면 레티놀 상품을 빼고, Beauty ID의 주의 성분이 키워드에 있어도 뺀다.
"""

from __future__ import annotations

from typing import Any

from tint_theory.catalog.loader import SKINCARE_STEPS
from tint_theory.models import SkincareProduct
from tint_theory.repositories.memory import CatalogRepository
from tint_theory.services.errors import InvalidInputError, NotFoundError, ProfileRequiredError
from tint_theory.services.profile import ProfileService

# 타입 글자 → (이름, 맞춰 볼 효능 키워드). R·N·T는 따로 챙길 필요가 없는 쪽이라 없다.
AXIS_NEEDS: dict[str, tuple[str, tuple[str, ...]]] = {
    "D": ("건성", ("세라마이드", "히알루론산", "보습", "수분", "장벽")),
    "O": ("지성", ("BHA", "녹차", "피지", "모공", "산뜻")),
    "S": ("민감", ("판테놀", "시카", "병풀", "마데카소사이드", "진정", "저자극")),
    "P": ("색소", ("나이아신아마이드", "비타민C", "트라넥삼산", "미백", "잡티", "브라이트닝")),
    "W": ("주름", ("레티놀", "펩타이드", "콜라겐", "아데노신", "탄력", "주름")),
}
RETINOL = "레티놀"
MAX_PER_STEP = 3


class SkincareService:
    def __init__(self, catalog: CatalogRepository, profiles: ProfileService) -> None:
        self._catalog = catalog
        self._profiles = profiles

    def routine(self, user_id: str, context: str, limit: int = 1) -> dict[str, Any]:
        if context != "skin":
            raise InvalidInputError("스킨케어 추천은 context=skin만 지원합니다.")
        profile = self._profiles.require(user_id)
        bauman = profile.bauman
        if not bauman:
            raise ProfileRequiredError(
                "피부 진단 결과가 없습니다. POST /diagnoses(type=skin)로 먼저 진단해 주세요."
            )
        products = self._catalog.list_skincare()
        if not products:
            raise NotFoundError("스킨케어 상품 데이터가 없습니다.")
        needs = [letter for letter in bauman if letter in AXIS_NEEDS]
        caution = [c for c in (profile.caution_ingredients or []) if c]
        per_step = max(1, min(limit, MAX_PER_STEP))
        excluded: list[dict[str, str]] = []
        steps = []
        for step in SKINCARE_STEPS:
            scored = []
            for product in (p for p in products if p.step == step):
                text = " ".join((product.name, *product.keywords))
                if "S" in bauman and RETINOL in text:
                    excluded.append(
                        _excluded(
                            product,
                            "민감(S) 타입이라 레티놀 상품은 뺐어요. 쓰고 싶다면 주 1~2회부터 시작하세요.",
                        )
                    )
                    continue
                hits = [c for c in caution if c in text]
                if hits:
                    excluded.append(
                        _excluded(product, f"주의 성분({', '.join(hits)})이 키워드에 있어요.")
                    )
                    continue
                matched = {
                    letter: [k for k in AXIS_NEEDS[letter][1] if k in text] for letter in needs
                }
                matched = {letter: words for letter, words in matched.items() if words}
                scored.append((product, matched))
            scored.sort(
                key=lambda pm: (
                    -len(pm[1]),
                    -sum(len(words) for words in pm[1].values()),
                    pm[0].price_krw if pm[0].price_krw is not None else 10**9,
                )
            )
            steps.append({"step": step, "items": [_item_view(p, m) for p, m in scored[:per_step]]})
        return {
            "category": "skincare",
            "context": "skin",
            "bauman": bauman,
            "steps": steps,
            "excluded": excluded,
            "note": "상품명·효능 키워드로 바우만 축에 맞췄어요(전성분 미확인). "
            "전성분은 상품 페이지에서 확인해 주세요.",
        }


def _item_view(product: SkincareProduct, matched: dict[str, list[str]]) -> dict[str, Any]:
    reasons = [
        f"{AXIS_NEEDS[letter][0]}({letter}): {' · '.join(words)}"
        for letter, words in matched.items()
    ] or ["내 타입에 맞춘 키워드는 없지만 이 단계에서 고를 수 있는 상품이에요."]
    return {
        "product_id": product.id,
        "step": product.step,
        "brand": product.brand,
        "name": product.name,
        "price_krw": product.price_krw,
        "price_kind": product.price_kind,
        "price_seen_date": product.seen_date,
        "keywords": list(product.keywords),
        "url": product.url,
        "matched_axes": sorted(matched),
        "reasons": reasons,
    }


def _excluded(product: SkincareProduct, reason: str) -> dict[str, str]:
    return {"product_id": product.id, "name": f"{product.brand} {product.name}", "reason": reason}
