"""Promotion & Benefit 서비스: 겨울 프로모션 모아보기와 쿠폰·카드 혜택 계산.

- 할인율·판매가는 시트 상품 탭의 값(수집 시점 기준)을 그대로 쓴다.
- 쿠폰·카드 혜택은 제휴가 없으므로 **예시 정책**(`source="example_policy"`)이다. 실제 카드사·쿠폰
  조건이 아니며, 계산 로직을 보여 주기 위한 설정값이다.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from tint_theory.models import CardBenefit, Coupon
from tint_theory.repositories.memory import CatalogRepository, UserRepository
from tint_theory.services.catalog import product_view
from tint_theory.services.errors import InvalidInputError, NotFoundError

EXAMPLE_POLICY = "example_policy"

COUPONS: dict[str, Coupon] = {
    c.code: c
    for c in (
        Coupon("WINTER10", "겨울 10% 쿠폰(예시)", "percent", 10, 20000, 5000, None, EXAMPLE_POLICY),
        Coupon(
            "LIP3000", "립 3,000원 쿠폰(예시)", "fixed", 3000, 15000, None, ("lip",), EXAMPLE_POLICY
        ),
    )
}
CARDS: dict[str, CardBenefit] = {
    c.card_id: c
    for c in (
        CardBenefit("card_a", "제휴 카드 A 즉시할인(예시)", 5, 3000, 10000, EXAMPLE_POLICY),
        CardBenefit("card_b", "제휴 카드 B 즉시할인(예시)", 7, 5000, 30000, EXAMPLE_POLICY),
    )
}
CAMPAIGNS: dict[str, dict[str, Any]] = {
    "winter": {
        "id": "winter",
        "name": "겨울 세일 모아보기",
        "starts_on": date(2026, 12, 1),
        "ends_on": date(2027, 2, 28),
        "price_source": "시트 상품 탭의 할인율·판매가(수집 시점 기준)",
    }
}


class PromotionService:
    def __init__(self, catalog: CatalogRepository, users: UserRepository) -> None:
        self._catalog = catalog
        self._users = users

    def campaign(
        self, campaign_id: str, user_id: str | None = None, category: str | None = None
    ) -> dict[str, Any]:
        campaign = CAMPAIGNS.get(campaign_id)
        if campaign is None:
            raise NotFoundError(f"프로모션이 없습니다: {campaign_id}")
        profile = self._users.get_profile(user_id) if user_id else None
        season = profile.season if profile else None
        items = []
        for product in sorted(
            self._catalog.list_products(category), key=lambda p: (-p.discount_pct, p.sale_price)
        ):
            if product.discount_pct <= 0:
                continue
            view = product_view(product)
            view["matches_my_season"] = season in product.season_tags if season else None
            items.append(view)
        return {
            "campaign": {
                **campaign,
                "starts_on": campaign["starts_on"].isoformat(),
                "ends_on": campaign["ends_on"].isoformat(),
            },
            "items": items,
            "coupons": [
                c.__dict__ | {"categories": list(c.categories) if c.categories else None}
                for c in COUPONS.values()
            ],
            "cards": [c.__dict__ for c in CARDS.values()],
        }

    def calculate(
        self, items: list[dict[str, Any]], coupon_code: str | None, card_id: str | None
    ) -> dict[str, Any]:
        if not items:
            raise InvalidInputError("items가 비어 있습니다.")
        lines = []
        subtotal = 0
        category_totals: dict[str, int] = {}
        starting_price = False
        for entry in items:
            product = self._catalog.get_product(entry["product_id"])
            if product is None:
                raise NotFoundError(f"상품이 없습니다: {entry['product_id']}")
            quantity = int(entry.get("quantity", 1))
            if quantity < 1:
                raise InvalidInputError("quantity는 1 이상이어야 합니다.")
            amount = product.sale_price * quantity
            subtotal += amount
            category_totals[product.category] = category_totals.get(product.category, 0) + amount
            starting_price |= product.price_is_starting
            lines.append(
                {
                    "product_id": product.id,
                    "unit_price": product.sale_price,
                    "quantity": quantity,
                    "amount": amount,
                }
            )

        coupon_discount = 0
        coupon_note = None
        if coupon_code:
            coupon = COUPONS.get(coupon_code)
            if coupon is None:
                raise NotFoundError(f"쿠폰이 없습니다: {coupon_code}")
            eligible = sum(
                v
                for k, v in category_totals.items()
                if coupon.categories is None or k in coupon.categories
            )
            if eligible < coupon.min_spend:
                coupon_note = f"쿠폰 최소 금액 {coupon.min_spend:,}원 미달"
            elif coupon.kind == "percent":
                coupon_discount = eligible * coupon.value // 100
                if coupon.max_discount is not None:
                    coupon_discount = min(coupon_discount, coupon.max_discount)
            else:
                coupon_discount = min(coupon.value, eligible)

        after_coupon = subtotal - coupon_discount
        card_discount = 0
        card_note = None
        if card_id:
            card = CARDS.get(card_id)
            if card is None:
                raise NotFoundError(f"카드 혜택이 없습니다: {card_id}")
            if after_coupon < card.min_spend:
                card_note = f"카드 최소 결제 {card.min_spend:,}원 미달"
            else:
                card_discount = min(after_coupon * card.percent // 100, card.cap)

        notes = [n for n in (coupon_note, card_note) if n]
        if starting_price:
            notes.append(
                "일부 상품은 '~' 최저가 기준이라 옵션에 따라 실제 금액이 다를 수 있습니다."
            )
        if coupon_code or card_id:
            notes.append("쿠폰·카드 조건은 제휴 가정의 예시 정책입니다.")
        return {
            "lines": lines,
            "subtotal": subtotal,
            "coupon_discount": coupon_discount,
            "card_discount": card_discount,
            "total": after_coupon - card_discount,
            "policy_source": EXAMPLE_POLICY,
            "notes": notes,
        }
