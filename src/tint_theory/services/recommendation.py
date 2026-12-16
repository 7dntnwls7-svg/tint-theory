"""Recommendation 서비스(파이프라인 3).

①후보(신상·카테고리·재고) → ②하드 필터(주의 성분·품절·'안 어울려요' 표시) → ③점수
(톤 ΔE 40 · 리뷰 25 · 인기 15 · 가격 10 · 무드 10, 설정 객체) → ④다양성 재정렬(브랜드·피니시 중복 감점)
→ ⑤이유 3줄 → ⑥A/B 버킷 → ⑦피드백(찜·구매·'안 어울려요')으로 사용자별 가중치 조정.

"근거가 보이는 추천"(시트 34행): 각 항목에 구성 점수와 이유 3줄을 붙이고, 추정치(키워드 Lab,
리뷰·인기 기본값, 성분 정보 없음)는 이유 문장에 그대로 밝힌다.

신상 조건: 출시일(launched_at)이 기준일로부터 최근 60일 안인 상품만 후보로 삼는 **필터**를 쓴다.
가점 방식은 점수 가중치(40/25/15/10/10)를 바꾸게 되어 고르지 않았다. 최근 신상이 하나도 없으면
전체 재고 상품으로 넓히고 `candidate_scope="all"`로 알린다.

구성 점수의 기준 색
- tone: context가 tone·mood면 내 16톤 립 앵커, skin이면 피부 Lab으로 만든 기준 색
- mood: context가 mood면 최근 무드, 아니면 가장 잦은 무드의 앵커(기록이 없으면 중립 0.5)
mood 컨텍스트에서 tone 항목에 무드 앵커를 쓰지 않으므로 같은 무드가 두 번 반영되지 않는다.
"""

from __future__ import annotations

import hashlib
import uuid
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any

import numpy as np

from tint_theory.core.color import delta_e_2000, lch_to_lab
from tint_theory.core.tones import get_tone
from tint_theory.models import (
    ESTIMATED,
    BeautyProfile,
    Product,
    Recommendation,
    RecommendationItem,
    Shade,
)
from tint_theory.repositories.memory import CatalogRepository, RecordRepository
from tint_theory.services.catalog import matched_ingredients
from tint_theory.services.errors import InvalidInputError, NotFoundError, ProfileRequiredError
from tint_theory.services.events import EventLog
from tint_theory.services.mood_log import MoodLogService
from tint_theory.services.profile import ProfileService

DEFAULT_WEIGHTS: dict[str, float] = {
    "tone": 40.0,
    "review": 25.0,
    "popularity": 15.0,
    "price": 10.0,
    "mood": 10.0,
}
# context=mood 전용 가중치(설계 추정치). 기본 가중치로는 톤이 순위를 정해 기분이 바뀌어도 추천이 같았다.
# 피드백으로 학습하지 않는 고정값이며, 학습된 가중치는 tone·skin 추천에만 쓴다.
MOOD_CONTEXT_WEIGHTS: dict[str, float] = {
    "mood": 35.0,
    "tone": 25.0,
    "review": 20.0,
    "popularity": 10.0,
    "price": 10.0,
}
CONTEXTS = ("tone", "skin", "mood")
CATEGORIES = ("lip", "blusher", "eyeshadow")
FEEDBACK_ACTIONS = {"like": 1.0, "purchase": 1.5, "dislike": -1.0}
# 상품 지표가 추정 기본값(metrics_source="estimated")이면 피드백 학습에서 빼는 구성 요소
ESTIMATED_COMPONENTS = ("review", "popularity")

Anchors = tuple[tuple[float, float, float], ...]


@dataclass
class RecommendationConfig:
    weights: dict[str, float] = field(default_factory=lambda: dict(DEFAULT_WEIGHTS))
    limit: int = 5
    brand_penalty: float = 8.0
    finish_penalty: float = 4.0
    bucket_b_diversity_scale: float = 2.0  # B 버킷은 다양성 감점을 두 배로
    delta_e_scale: float = 50.0  # ΔE 50 이상이면 톤 점수 0
    feedback_rate: float = 0.15
    min_weight: float = 2.0
    new_arrival_days: int = 60
    reference_date: date | None = None  # None이면 오늘


def closeness(delta_e: float, scale: float) -> float:
    return float(max(0.0, 1.0 - delta_e / scale))


def _round_to_total(weights: dict[str, float], total: float, keys: list[str]) -> dict[str, float]:
    """소수 4자리로 반올림하고, 반올림 오차는 keys 중 가장 큰 값에 몰아 합을 total로 맞춘다."""
    rounded = {k: round(v, 4) for k, v in weights.items()}
    largest = max(keys, key=lambda k: rounded[k])
    rounded[largest] = round(rounded[largest] + total - sum(rounded.values()), 4)
    return rounded


def normalize_weights(weights: dict[str, float], min_weight: float = 0.0) -> dict[str, float]:
    """최소 가중치를 보장하고 합이 정확히 100이 되도록 맞춘다."""
    clipped = {k: max(min_weight, float(v)) for k, v in weights.items()}
    total = sum(clipped.values())
    scaled = {k: v * 100.0 / total for k, v in clipped.items()}
    return _round_to_total(scaled, 100.0, list(scaled))


def ab_bucket(user_id: str) -> str:
    return "A" if int(hashlib.sha256(user_id.encode()).hexdigest(), 16) % 2 == 0 else "B"


def skin_anchors(profile: BeautyProfile) -> Anchors:
    """피부 Lab에서 립 기준 색을 만든다: 피부보다 18 어둡게, 언더톤 쪽 색상각."""
    assert profile.skin_lab is not None
    lightness = float(np.clip(profile.skin_lab[0] - 18.0, 35.0, 70.0))
    hues = {"warm": (35, 45, 25), "cool": (0, 350, 15)}.get(profile.undertone or "", (15, 30, 0))
    return tuple(lch_to_lab(lightness, 40.0, h) for h in hues)


def _min_delta_e(shade: Shade, anchors: Anchors) -> float:
    return float(min(delta_e_2000(shade.lab, a) for a in anchors))


def closeness_word(delta_e: float, lang: str = "ko") -> str:
    en = lang == "en"
    if delta_e < 15:
        return "close" if en else "가까워요"
    if delta_e < 25:
        return "a fair match" if en else "무난해요"
    return "a distant match" if en else "거리가 있어요"


class RecommendationService:
    def __init__(
        self,
        catalog: CatalogRepository,
        records: RecordRepository,
        profiles: ProfileService,
        moods: MoodLogService,
        events: EventLog,
        config: RecommendationConfig | None = None,
    ) -> None:
        self._catalog = catalog
        self._records = records
        self._profiles = profiles
        self._moods = moods
        self._events = events
        self.config = config or RecommendationConfig()

    def weights_for(self, user_id: str) -> dict[str, float]:
        return self._records.get_weights(user_id) or dict(self.config.weights)

    def _tone_target(self, profile: BeautyProfile, context: str) -> tuple[Anchors | None, str]:
        """tone 구성 점수의 기준 색. mood 컨텍스트도 내 톤 앵커를 쓴다(무드 이중 반영 방지)."""
        if context == "skin":
            if profile.skin_lab is None:
                raise ProfileRequiredError(
                    "피부 Lab이 없습니다. 카메라 퍼스널컬러 진단을 먼저 저장하세요."
                )
            return skin_anchors(profile), "내 피부색"
        if profile.tone_id:
            tone = get_tone(profile.tone_id)
            return tone.lip_anchors, f"내 톤({tone.label_ko})"
        if context == "tone":
            raise ProfileRequiredError(
                "톤 진단 결과가 없습니다. 퍼스널컬러 진단을 먼저 저장하세요."
            )
        return None, "내 톤(진단 없음)"

    def _candidates(
        self, user_id: str, category: str, profile: BeautyProfile
    ) -> tuple[list[tuple[Product, Shade]], str]:
        """①후보(신상 필터 → 없으면 전체) ②하드 필터. (후보, candidate_scope)를 돌려준다."""
        disliked = self._records.get_disliked(user_id)
        pairs = []
        for shade in self._catalog.list_shades(category):
            product = self._catalog.get_product(shade.product_id)
            assert product is not None
            if not product.in_stock or shade.id in disliked:
                continue
            if matched_ingredients(profile.caution_ingredients, product.ingredients):
                continue
            pairs.append((product, shade))
        reference = self.config.reference_date or date.today()
        since = reference - timedelta(days=self.config.new_arrival_days)
        new_pairs = [(p, s) for p, s in pairs if since <= p.launched_at <= reference]
        if new_pairs:
            return new_pairs, "new_arrivals"
        return pairs, "all"

    def recommend(
        self, user_id: str, category: str = "lip", context: str = "tone", limit: int | None = None
    ) -> Recommendation:
        if category not in CATEGORIES:
            raise InvalidInputError(f"category는 {CATEGORIES} 중 하나여야 합니다.")
        if context not in CONTEXTS:
            raise InvalidInputError(f"context는 {CONTEXTS} 중 하나여야 합니다.")
        profile = self._profiles.require(user_id)
        if context == "mood":
            mood = self._moods.latest_mood(user_id)
            if mood is None:
                raise ProfileRequiredError(
                    "무드 기록이 없습니다. POST /mood-logs로 오늘의 무드를 남겨 주세요."
                )
        else:
            mood = self._moods.top_mood(user_id)
        tone_anchors, tone_label = self._tone_target(profile, context)
        weights = dict(MOOD_CONTEXT_WEIGHTS) if context == "mood" else self.weights_for(user_id)
        bucket = ab_bucket(user_id)

        pairs, scope = self._candidates(user_id, category, profile)
        if not pairs:
            raise NotFoundError("조건에 맞는 후보 상품이 없습니다.")
        prices = [p.sale_price for p, _ in pairs]
        lo, hi = min(prices), max(prices)

        scored: list[RecommendationItem] = []
        for product, shade in pairs:
            tone_de = _min_delta_e(shade, tone_anchors) if tone_anchors else None
            mood_de = _min_delta_e(shade, mood.anchors) if mood else None
            cheap = 1.0 if hi == lo else 1.0 - (product.sale_price - lo) / (hi - lo)
            scale = self.config.delta_e_scale
            components = {
                "tone": closeness(tone_de, scale) if tone_de is not None else 0.5,
                "review": product.review_score,
                "popularity": product.popularity,
                "price": 0.7 * cheap + 0.3 * min(1.0, product.discount_pct / 50.0),
                "mood": closeness(mood_de, scale) if mood_de is not None else 0.5,
            }
            score = sum(weights[k] * v for k, v in components.items())
            if context == "mood":
                assert mood is not None and mood_de is not None
                first_line = (
                    f"무드 ΔE {mood_de:.1f}: 오늘 무드({mood.label_ko}) 기준 립 색과 "
                    f"{closeness_word(mood_de)}"
                )
                if tone_de is not None:
                    first_line += f" · 톤 ΔE {tone_de:.1f}({tone_label})"
                primary_de = mood_de
            else:
                assert tone_de is not None
                first_line = (
                    f"톤 ΔE {tone_de:.1f}: {tone_label} 기준 립 색과 {closeness_word(tone_de)}"
                )
                primary_de = tone_de
            first_line += " (쉐이드 색은 호수 키워드 추정치)"
            scored.append(
                RecommendationItem(
                    product_id=product.id,
                    shade_id=shade.id,
                    score=round(score, 3),
                    components={k: round(v, 4) for k, v in components.items()},
                    reasons=[first_line, *self._detail_lines(product, shade, mood is not None)],
                    delta_e=round(primary_de, 3),
                )
            )

        items = self._diversify(scored, bucket, limit or self.config.limit)
        recommendation = Recommendation(
            id=f"rc_{uuid.uuid4().hex[:12]}",
            user_id=user_id,
            category=category,
            context=context,
            bucket=bucket,
            weights=weights,
            items=items,
            candidate_scope=scope,
        )
        self._records.add_recommendation(recommendation)
        self._events.record(
            "recommendation_served",
            user_id,
            recommendation_id=recommendation.id,
            context=context,
            bucket=bucket,
            shade_ids=[i.shade_id for i in items],
        )
        return recommendation

    def _diversify(
        self, scored: list[RecommendationItem], bucket: str, limit: int
    ) -> list[RecommendationItem]:
        """탐욕적 재정렬: 이미 고른 항목과 브랜드·피니시가 겹칠수록 감점한다."""
        scale = self.config.bucket_b_diversity_scale if bucket == "B" else 1.0
        remaining = sorted(scored, key=lambda i: i.score, reverse=True)
        chosen: list[RecommendationItem] = []
        brands: list[str] = []
        finishes: list[str] = []
        while remaining and len(chosen) < limit:

            def adjusted(item: RecommendationItem) -> float:
                product = self._catalog.get_product(item.product_id)
                shade = self._catalog.get_shade(item.shade_id)
                assert product is not None and shade is not None
                penalty = self.config.brand_penalty * brands.count(product.brand)
                penalty += self.config.finish_penalty * finishes.count(shade.finish)
                return item.score - scale * penalty

            best = max(remaining, key=adjusted)
            remaining.remove(best)
            chosen.append(best)
            product = self._catalog.get_product(best.product_id)
            shade = self._catalog.get_shade(best.shade_id)
            assert product is not None and shade is not None
            brands.append(product.brand)
            finishes.append(shade.finish)
        return chosen

    @staticmethod
    def _detail_lines(product: Product, shade: Shade, has_mood: bool) -> list[str]:
        """이유 2·3줄: 호수 키워드 근거, 가격·할인과 추정·미확인 정보 고지."""
        tags = "·".join(shade.tone_tags) or "미분류"
        review = " · 검수 필요" if shade.needs_review else ""
        if shade.fallback_keywords:
            words = "·".join(shade.fallback_keywords)
            keyword_line = (
                f"호수명에 색 단어 없음 → 시트 탭 키워드로 추정({words}) → {tags}{review}"
            )
        else:
            keywords = ", ".join(shade.matched_keywords) or "없음"
            keyword_line = f"호수 키워드 '{keywords}' → {tags}{review}"
        price = f"{product.sale_price:,}원{'~' if product.price_is_starting else ''}"
        notes = [f"{price}", f"할인 {product.discount_pct}%"]
        if product.metrics_source == ESTIMATED:
            notes.append("리뷰·인기는 추정 기본값")
        if not has_mood:
            notes.append("무드 기록 없음(중립)")
        if product.ingredients is None:
            notes.append("성분 정보 없음(주의 성분 미확인)")
        return [keyword_line, " · ".join(notes)]

    def feedback(
        self, user_id: str, recommendation_id: str, shade_id: str, action: str
    ) -> dict[str, Any]:
        """피드백으로 사용자 가중치를 조정한다.

        좋아요·구매: 그 항목에서 평균보다 높았던 구성 점수의 가중치를 올린다.
        '안 어울려요': 반대로 내리고, 그 쉐이드를 이후 후보에서 뺀다.
        w_k ← w_k · (1 + rate · sign · (c_k − mean(c))), 최소 가중치 보장 후 합 100 유지.
        추정 기본값인 구성 요소(리뷰·인기)는 사용자 반응과 무관하므로 학습에서 빼고 값을 고정한다.
        같은 (recommendation_id, shade_id, action)은 한 번만 반영한다(멱등).
        """
        if action not in FEEDBACK_ACTIONS:
            raise InvalidInputError(f"action은 {sorted(FEEDBACK_ACTIONS)} 중 하나여야 합니다.")
        recommendation = self._records.get_recommendation(recommendation_id)
        if recommendation is None or recommendation.user_id != user_id:
            raise NotFoundError(f"추천이 없습니다: {recommendation_id}")
        item = next((i for i in recommendation.items if i.shade_id == shade_id), None)
        if item is None:
            raise NotFoundError(f"이 추천에 없는 쉐이드입니다: {shade_id}")

        key = (recommendation_id, shade_id, action)
        if self._records.has_feedback(user_id, key):
            return {
                "applied": False,
                "weights": self.weights_for(user_id),
                "frozen_components": [],
                "excluded_shade_ids": sorted(self._records.get_disliked(user_id)),
            }

        product = self._catalog.get_product(item.product_id)
        assert product is not None
        weights = self.weights_for(user_id)
        frozen = ESTIMATED_COMPONENTS if product.metrics_source == ESTIMATED else ()
        learnable = [k for k in weights if k not in frozen]
        new_weights = self._adjust(weights, item.components, learnable, FEEDBACK_ACTIONS[action])
        self._records.save_weights(user_id, new_weights)
        self._records.add_feedback(user_id, key)
        if action == "dislike":
            self._records.add_disliked(user_id, shade_id)
        self._events.record(
            "recommendation_feedback",
            user_id,
            recommendation_id=recommendation_id,
            shade_id=shade_id,
            action=action,
            bucket=recommendation.bucket,
        )
        return {
            "applied": True,
            "weights": new_weights,
            "frozen_components": list(frozen),
            "excluded_shade_ids": sorted(self._records.get_disliked(user_id)),
        }

    def _adjust(
        self,
        weights: dict[str, float],
        components: dict[str, float],
        learnable: list[str],
        sign: float,
    ) -> dict[str, float]:
        """learnable 가중치만 조정하고, 고정된 가중치를 뺀 나머지 몫 안에서 합을 맞춘다."""
        fixed_total = sum(w for k, w in weights.items() if k not in learnable)
        budget = 100.0 - fixed_total
        mean = sum(components[k] for k in learnable) / len(learnable)
        rate = self.config.feedback_rate
        raw = {
            k: max(
                self.config.min_weight, weights[k] * (1.0 + rate * sign * (components[k] - mean))
            )
            for k in learnable
        }
        total = sum(raw.values())
        merged = {k: (raw[k] * budget / total if k in raw else w) for k, w in weights.items()}
        return _round_to_total(merged, 100.0, learnable)
