"""도메인 데이터 모델(Figma 04 System Design의 데이터 모델).

User · BeautyProfile · Diagnosis · MoodLog · Product · Shade · Scan · Recommendation ·
Coupon · CardBenefit. 저장소 계층과 서비스가 공유하며, API 스키마(api/schemas.py)와는 분리한다.
어떤 모델에도 이미지 바이트·경로 필드는 없다(개인정보 원칙: 서버에는 수치만).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from typing import Any

# 시트에 없는 상품 지표(리뷰·인기·재고)의 출처 표기
ESTIMATED = "estimated"


def utcnow() -> datetime:
    return datetime.now(UTC)


@dataclass
class User:
    id: str
    created_at: datetime = field(default_factory=utcnow)


@dataclass
class BeautyProfile:
    """Beauty ID: 사용자의 톤·피부·호수·체형 수치 요약."""

    user_id: str
    tone_id: str | None = None
    season: str | None = None
    undertone: str | None = None
    tone_confidence: float | None = None
    skin_lab: tuple[float, float, float] | None = None
    skin_ita: float | None = None
    base_hosu: str | None = None
    base_hosu_source: str | None = None
    bauman: str | None = None
    body_type: str | None = None
    caution_ingredients: list[str] = field(default_factory=list)
    pouch: list[str] = field(default_factory=list)  # 보유 쉐이드 id
    last_diagnosis_id: str | None = None
    updated_at: datetime = field(default_factory=utcnow)


@dataclass
class Diagnosis:
    id: str
    user_id: str
    type: str  # personal_color | skin
    method: str  # camera | self
    metrics: dict[str, Any]
    result: dict[str, Any]
    confidence: float
    suggest_self_diagnosis: bool
    created_at: datetime = field(default_factory=utcnow)


@dataclass
class MoodLog:
    id: str
    user_id: str
    mood: str
    shade_id: str | None
    note: str | None
    level: int | None = None
    emotions: tuple[str, ...] = ()
    factors: tuple[str, ...] = ()
    created_at: datetime = field(default_factory=utcnow)


@dataclass(frozen=True)
class SkincareProduct:
    """스킨케어 상품(올리브영 공개 정보, `data/skincare_source.tsv`). 전성분이 아니라 효능 키워드만 있다."""

    id: str
    step: str  # 토너 | 세럼 | 크림 | 선케어
    brand: str
    name: str
    price_krw: int | None
    price_kind: str
    keywords: tuple[str, ...]
    url: str | None
    seen_date: str


@dataclass
class Shade:
    """쉐이드: 상품 안의 색 하나. Lab은 키워드 추정치일 수 있다(lab_source)."""

    id: str
    product_id: str
    code: str | None
    name: str
    raw_name: str
    hex: str
    lab: tuple[float, float, float]
    finish: str
    tone_tags: list[str]
    season_tags: list[str]
    lab_source: str
    classifier_confidence: float
    needs_review: bool
    matched_keywords: list[str]
    note: str | None = None
    fallback_keywords: list[str] = field(default_factory=list)  # 시트 탭 키워드로 대체한 경우
    review_reasons: list[str] = field(default_factory=list)


@dataclass
class Product:
    id: str
    brand: str
    name: str
    category: str  # lip | blusher | eyeshadow
    subtype: str
    launched_at: date
    discount_pct: int
    sale_price: int
    price_is_starting: bool  # 시트의 '13,200원~'처럼 최저가 표기
    season_tags: list[str]
    tips: dict[str, str]
    review_score: float = 0.5
    popularity: float = 0.5
    in_stock: bool = True
    metrics_source: str = ESTIMATED
    gtin: str | None = None
    ingredients: list[str] | None = None  # None = 성분 정보 없음
    shade_ids: list[str] = field(default_factory=list)


@dataclass
class Scan:
    id: str
    user_id: str
    mode: str  # barcode | text | color
    status: str  # confirmed | product_confirmed | candidates | not_found
    confidence: float
    product_id: str | None
    shade_id: str | None
    candidates: list[dict[str, Any]]
    my_info: dict[str, Any]
    purchase_options: list[dict[str, Any]]
    lab_source: str | None = None  # 확정된 쉐이드 Lab의 출처
    pouch_added: bool = False
    notes: list[str] = field(default_factory=list)  # 자동 확정하지 않은 이유 등
    created_at: datetime = field(default_factory=utcnow)


@dataclass
class RecommendationItem:
    product_id: str
    shade_id: str
    score: float
    components: dict[str, float]
    reasons: list[str]
    delta_e: float


@dataclass
class Recommendation:
    id: str
    user_id: str
    category: str
    context: str
    bucket: str
    weights: dict[str, float]
    items: list[RecommendationItem]
    candidate_scope: str = "new_arrivals"  # new_arrivals | all(최근 신상이 없어 넓힌 경우)
    created_at: datetime = field(default_factory=utcnow)


@dataclass(frozen=True)
class Coupon:
    code: str
    name: str
    kind: str  # percent | fixed
    value: int
    min_spend: int
    max_discount: int | None
    categories: tuple[str, ...] | None
    source: str


@dataclass(frozen=True)
class CardBenefit:
    card_id: str
    name: str
    percent: int
    cap: int
    min_spend: int
    source: str


@dataclass
class Event:
    type: str
    user_id: str | None
    payload: dict[str, Any]
    created_at: datetime = field(default_factory=utcnow)
