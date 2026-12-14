"""Catalog & Search 서비스: 상품·쉐이드 조회, 리뷰 집계 표기, 구매 링크.

- 리뷰·인기·재고는 시트에 없어 결정적 기본값이며 응답에 `metrics_source="estimated"`로 드러낸다.
- 구매 링크는 올리브영 제휴를 **가정**한다. 실제 제휴 API가 없으므로 기본 제공자는 공개 검색 URL을
  만든다. 외부 제공자가 실패하면 마지막으로 성공한 링크(캐시)로 대체한다(비기능 요구: 외부 실패 시 캐시 대체).
"""

from __future__ import annotations

import unicodedata
from typing import Any, Protocol
from urllib.parse import quote

from tint_theory.models import Product, Shade
from tint_theory.repositories.memory import CatalogRepository
from tint_theory.services.errors import ExternalServiceError, NotFoundError
from tint_theory.services.events import EventLog


class LinkProvider(Protocol):
    partner: str

    def product_link(self, product: Product) -> str:
        """구매 링크를 돌려준다. 실패하면 ExternalServiceError."""
        ...


class OliveYoungSearchLinkProvider:
    """올리브영 검색 결과 URL(제휴 가정). 네트워크 호출 없이 URL만 만든다."""

    partner = "oliveyoung"
    base_url = "https://www.oliveyoung.co.kr/store/search/getSearchMain.do?query="

    def product_link(self, product: Product) -> str:
        return product.oliveyoung_url or self.base_url + quote(f"{product.brand} {product.name}")


def ingredient_key(name: str) -> str:
    """성분 비교 키: NFKC 정규화(전각·반각 통일) + 앞뒤 공백 제거 + casefold(대소문자 무시).

    추천 하드 필터와 스캔의 '내 정보 연결'이 같은 키로 비교한다.
    """
    return unicodedata.normalize("NFKC", name).strip().casefold()


def matched_ingredients(caution: list[str], ingredients: list[str] | None) -> list[str]:
    """주의 성분 중 상품 성분에 들어 있는 것(원래 표기, 정렬). 성분 정보가 없으면 빈 목록."""
    if not ingredients:
        return []
    keys = {ingredient_key(i) for i in ingredients}
    return sorted({c for c in caution if ingredient_key(c) in keys})


def product_view(product: Product) -> dict[str, Any]:
    return {
        "id": product.id,
        "brand": product.brand,
        "name": product.name,
        "category": product.category,
        "subtype": product.subtype,
        "launched_at": product.launched_at.isoformat(),
        "sale_price": product.sale_price,
        "price_is_starting": product.price_is_starting,
        "discount_pct": product.discount_pct,
        "season_tags": product.season_tags,
        "review_score": product.review_score,
        "popularity": product.popularity,
        "in_stock": product.in_stock,
        "metrics_source": product.metrics_source,
        "shade_ids": product.shade_ids,
        "purchase_url": OliveYoungSearchLinkProvider().product_link(product),
        "purchase_link_kind": "product" if product.oliveyoung_url else "search",
    }


def shade_view(shade: Shade) -> dict[str, Any]:
    return {
        "id": shade.id,
        "product_id": shade.product_id,
        "code": shade.code,
        "name": shade.name,
        "raw_name": shade.raw_name,
        "hex": shade.hex,
        "lab": list(shade.lab),
        "finish": shade.finish,
        "tone_tags": shade.tone_tags,
        "season_tags": shade.season_tags,
        "lab_source": shade.lab_source,
        "matched_keywords": shade.matched_keywords,
        "fallback_keywords": shade.fallback_keywords,
        "needs_review": shade.needs_review,
        "review_reasons": shade.review_reasons,
    }


class CatalogService:
    def __init__(
        self, catalog: CatalogRepository, link_provider: LinkProvider, events: EventLog
    ) -> None:
        self._catalog = catalog
        self._links = link_provider
        self._events = events
        self._link_cache: dict[str, str] = {}

    def get_product(self, product_id: str) -> Product:
        product = self._catalog.get_product(product_id)
        if product is None:
            raise NotFoundError(f"상품이 없습니다: {product_id}")
        return product

    def get_shade(self, shade_id: str) -> Shade:
        shade = self._catalog.get_shade(shade_id)
        if shade is None:
            raise NotFoundError(f"쉐이드가 없습니다: {shade_id}")
        return shade

    def product_link(self, product_id: str, user_id: str | None = None) -> dict[str, Any]:
        product = self.get_product(product_id)
        from_cache = False
        try:
            url = self._links.product_link(product)
            self._link_cache[product.id] = url
        except ExternalServiceError:
            if product.id not in self._link_cache:
                raise
            url = self._link_cache[product.id]
            from_cache = True
        self._events.record("link_opened", user_id, product_id=product.id, from_cache=from_cache)
        return {
            "product_id": product.id,
            "partner": self._links.partner,
            "partnership": "assumed",
            "url": url,
            "link_kind": "product" if product.oliveyoung_url and url == product.oliveyoung_url else "search",
            "from_cache": from_cache,
            "sale_price": product.sale_price,
            "price_is_starting": product.price_is_starting,
            "discount_pct": product.discount_pct,
        }
