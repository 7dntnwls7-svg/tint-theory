"""서비스 계층: 셀프 진단 규칙, 추천 점수·다양성·피드백, 스캔 확신도, 혜택 계산, 캐시 대체."""

from __future__ import annotations

from datetime import date

import pytest

from conftest import CAMERA_METRICS
from tint_theory.api.deps import build_container
from tint_theory.models import Product
from tint_theory.services.catalog import CatalogService
from tint_theory.services.diagnosis import (
    judge_body_self,
    judge_self_diagnosis,
    judge_skin,
    judge_skin_self,
)
from tint_theory.services.errors import (
    ConsentRequiredError,
    ExternalServiceError,
    InvalidInputError,
    NotFoundError,
    ProfileRequiredError,
)
from tint_theory.services.events import EventLog
from tint_theory.services.mood_log import resolve_mood
from tint_theory.services.recommendation import (
    DEFAULT_WEIGHTS,
    MOOD_CONTEXT_WEIGHTS,
    RecommendationConfig,
    ab_bucket,
    normalize_weights,
)
from tint_theory.services.scan import AUTO_CONFIRM
from tint_theory.services.shade_conversion import estimate_base_hosu


@pytest.fixture
def c():
    container = build_container()
    container.recommendations.config.reference_date = date(2026, 12, 4)  # 신상 필터 기준일 고정
    container.diagnoses.submit("u1", "personal_color", "camera", dict(CAMERA_METRICS), True)
    return container


def test_self_diagnosis_rules():
    warm = judge_self_diagnosis(
        {
            "vein": "green",
            "accessory": "gold",
            "skin_brightness": "light",
            "lip_color": "coral_peach",
        }
    )
    assert warm["tone_id"] == "spring_light" and warm["confidence"] == 0.8
    cool = judge_self_diagnosis(
        {"vein": "blue", "accessory": "silver", "skin_brightness": "deep", "lip_color": "red_berry"}
    )
    assert cool["tone_id"] == "winter_deep"
    mixed = judge_self_diagnosis(
        {
            "vein": "mixed",
            "accessory": "both",
            "skin_brightness": "medium",
            "lip_color": "brick_brown",
        }
    )
    assert mixed["tone_id"] == "autumn_mute" and mixed["confidence"] < 0.6
    with pytest.raises(InvalidInputError):
        judge_self_diagnosis({"vein": "red"})


def test_self_diagnosis_extended_lip_options():
    """Figma 08-q4의 7개 선택지: 푸시아·플럼은 쿨·딥 계열, 누드 베이지·없음은 중립 투표."""
    plum = judge_self_diagnosis(
        {
            "vein": "blue",
            "accessory": "silver",
            "skin_brightness": "medium",
            "lip_color": "fuchsia_plum",
        }
    )
    assert plum["tone_id"] == "winter_bright" and plum["confidence"] == 0.8
    nude = judge_self_diagnosis(
        {
            "vein": "green",
            "accessory": "gold",
            "skin_brightness": "light",
            "lip_color": "nude_beige",
        }
    )
    assert nude["undertone"] == "warm" and nude["tone_id"] == "spring_light"
    none = judge_self_diagnosis(
        {"vein": "blue", "accessory": "silver", "skin_brightness": "light", "lip_color": "none"}
    )
    assert none["tone_id"] == "summer_light"


def test_skin_judgement_partial_bauman():
    result = judge_skin({"shine": 0.8, "redness": 0.1, "pigmentation": 0.6})
    assert result["bauman"] == "ORP?" and result["axes"]["wrinkle"] is None
    with pytest.raises(InvalidInputError):
        judge_skin({"shine": 1.5, "redness": 0, "pigmentation": 0})


def test_diagnosis_requires_consent_and_valid_tone():
    container = build_container()
    with pytest.raises(ConsentRequiredError):
        container.diagnoses.submit("u2", "personal_color", "camera", dict(CAMERA_METRICS), False)
    with pytest.raises(InvalidInputError):
        container.diagnoses.submit(
            "u2", "personal_color", "camera", {**CAMERA_METRICS, "tone_id": "x"}, True
        )
    low = container.diagnoses.submit(
        "u2", "personal_color", "camera", {**CAMERA_METRICS, "confidence": 0.4}, True
    )
    assert low.suggest_self_diagnosis


def test_profile_gets_base_hosu_estimate(c):
    beauty = c.profiles.beauty_id("u1")
    assert beauty["tone"]["id"] == "spring_bright"
    assert beauty["base_hosu"] == "19호" and beauty["base_hosu_source"] == "lstar_rule_estimate"
    assert estimate_base_hosu(75) == "13호" and estimate_base_hosu(50) == "27호 이상"


def test_recommendation_scores_sorted_and_explained(c):
    rec = c.recommendations.recommend("u1", "lip", "tone", limit=5)
    assert len(rec.items) == 5
    assert rec.weights == DEFAULT_WEIGHTS
    for item in rec.items:
        assert len(item.reasons) == 3
        assert "ΔE" in item.reasons[0] and "추정" in item.reasons[0]
        total = sum(DEFAULT_WEIGHTS[k] * v for k, v in item.components.items())
        assert item.score == pytest.approx(total, abs=0.01)
        product = c.catalog_repo.get_product(item.product_id)
        assert product.category == "lip"
    # 봄 브라이트 사용자에게 1순위는 웜 계열 쉐이드
    top_shade = c.catalog_repo.get_shade(rec.items[0].shade_id)
    assert "warm" in top_shade.tone_tags or "neutral" in top_shade.tone_tags
    assert rec.bucket == ab_bucket("u1")

    # 다양성 감점을 끄면 순서는 점수 내림차순 그대로이고, 1위는 전체 후보 중 최고점이다
    c.recommendations.config.brand_penalty = 0.0
    c.recommendations.config.finish_penalty = 0.0
    flat = c.recommendations.recommend("u1", "lip", "tone", limit=50)
    scores = [i.score for i in flat.items]
    assert len(set(scores)) > 1, "점수가 모두 같으면 정렬 검증이 무의미하다"
    assert scores == sorted(scores, reverse=True)
    assert len(flat.items) == len(c.catalog_repo.list_shades("lip"))


def test_diversity_reduces_brand_repeats(c):
    no_div = RecommendationConfig(brand_penalty=0.0, finish_penalty=0.0)
    strong = RecommendationConfig(brand_penalty=50.0, finish_penalty=0.0)
    c.recommendations.config = no_div
    plain = c.recommendations.recommend("u1", "lip", "tone", limit=4)
    c.recommendations.config = strong
    diverse = c.recommendations.recommend("u1", "lip", "tone", limit=4)

    def brands(rec):
        return [c.catalog_repo.get_product(i.product_id).brand for i in rec.items]

    assert len(set(brands(diverse))) >= len(set(brands(plain)))
    assert len(set(brands(diverse))) == 4


def test_feedback_adjusts_weights_and_excludes_disliked(c):
    rec = c.recommendations.recommend("u1", "lip", "tone")
    item = rec.items[0]
    liked = c.recommendations.feedback("u1", rec.id, item.shade_id, "like")["weights"]
    assert sum(liked.values()) == pytest.approx(100.0)
    best_component = max(item.components, key=item.components.get)
    assert liked[best_component] > DEFAULT_WEIGHTS[best_component]

    result = c.recommendations.feedback("u1", rec.id, item.shade_id, "dislike")
    assert item.shade_id in result["excluded_shade_ids"]
    again = c.recommendations.recommend("u1", "lip", "tone", limit=20)
    assert item.shade_id not in {i.shade_id for i in again.items}
    with pytest.raises(NotFoundError):
        c.recommendations.feedback("u1", rec.id, "p99-s1", "like")
    with pytest.raises(NotFoundError):
        c.recommendations.feedback("someone_else", rec.id, item.shade_id, "like")
    actions = [e.payload["action"] for e in c.events.list("recommendation_feedback")]
    assert actions == ["like", "dislike"]


def test_feedback_is_idempotent_and_freezes_estimated_components(c):
    rec = c.recommendations.recommend("u1", "lip", "tone")
    item = rec.items[0]
    first = c.recommendations.feedback("u1", rec.id, item.shade_id, "like")
    assert first["applied"] is True
    assert set(first["frozen_components"]) == {"review", "popularity"}
    assert first["weights"]["review"] == DEFAULT_WEIGHTS["review"]
    assert first["weights"]["popularity"] == DEFAULT_WEIGHTS["popularity"]
    assert first["weights"] != DEFAULT_WEIGHTS
    assert sum(first["weights"].values()) == pytest.approx(100.0)

    again = c.recommendations.feedback("u1", rec.id, item.shade_id, "like")
    assert again["applied"] is False and again["weights"] == first["weights"]
    assert len(c.events.list("recommendation_feedback")) == 1
    # 다른 action은 별개의 피드백
    assert c.recommendations.feedback("u1", rec.id, item.shade_id, "purchase")["applied"] is True


def test_feedback_learns_review_weight_when_metrics_are_real(c):
    rec = c.recommendations.recommend("u1", "lip", "tone")
    item = rec.items[0]
    c.catalog_repo.get_product(item.product_id).metrics_source = "partner_api"
    result = c.recommendations.feedback("u1", rec.id, item.shade_id, "like")
    assert result["frozen_components"] == []
    assert result["weights"]["review"] != DEFAULT_WEIGHTS["review"]


def test_normalize_weights_keeps_minimum():
    weights = normalize_weights({"a": 0.0, "b": 98.0}, min_weight=2.0)
    assert sum(weights.values()) == pytest.approx(100.0) and weights["a"] > 0


def test_contexts_need_matching_data(c):
    assert c.recommendations.recommend("u1", "lip", "skin").context == "skin"
    with pytest.raises(ProfileRequiredError):
        c.recommendations.recommend("u1", "lip", "mood")
    c.moods.add("u1", "chic", None, None, True)
    mood_rec = c.recommendations.recommend("u1", "lip", "mood")
    assert "시크" in mood_rec.items[0].reasons[0]
    with pytest.raises(ProfileRequiredError):
        c.recommendations.recommend("nobody", "lip", "tone")
    with pytest.raises(InvalidInputError):
        c.recommendations.recommend("u1", "foundation", "tone")


def test_caution_ingredient_hard_filter(c):
    product = c.catalog_repo.get_product("p12")
    product.ingredients = ["향료", "정제수"]
    c.profiles.update_preferences("u1", ["향료"], None)
    rec = c.recommendations.recommend("u1", "lip", "tone", limit=20)
    assert "p12" not in {i.product_id for i in rec.items}


def test_caution_ingredients_match_case_insensitively_in_recommendation_and_scan(c):
    product = c.catalog_repo.get_product("p12")
    product.ingredients = ["Fragrance", "Water"]
    c.profiles.update_preferences("u1", ["ＦＲＡＧＲＡＮＣＥ "], None)  # 전각·대문자·공백
    rec = c.recommendations.recommend("u1", "lip", "tone", limit=50)
    assert "p12" not in {i.product_id for i in rec.items}
    scan = c.scans.scan("u1", "text", text="롬앤 제로 매트 립스틱 10 핑크 샌드")
    assert scan.product_id == "p12"
    assert scan.my_info["caution_ingredients"] == {
        "status": "warning",
        "matched": ["ＦＲＡＧＲＡＮＣＥ"],
    }


def test_missing_ingredients_are_disclosed_in_reasons(c):
    c.catalog_repo.get_product("p12").ingredients = ["정제수"]
    rec = c.recommendations.recommend("u1", "lip", "tone", limit=50)
    for item in rec.items:
        has_info = c.catalog_repo.get_product(item.product_id).ingredients is not None
        assert ("성분 정보 없음(주의 성분 미확인)" in item.reasons[2]) is not has_info
    assert any(i.product_id == "p12" for i in rec.items)


def test_fallback_keyword_reason_wording(c):
    rec = c.recommendations.recommend("u1", "lip", "tone", limit=50)
    item = next(i for i in rec.items if i.shade_id == "p01-s2")  # 예이 오어 네이
    assert item.reasons[1].startswith("호수명에 색 단어 없음 → 시트 탭 키워드로 추정(")
    assert "검수 필요" in item.reasons[1]


def test_mood_context_tone_component_uses_tone_anchors(c):
    """mood 컨텍스트의 tone 구성 점수는 내 톤 앵커 기준(무드를 두 번 반영하지 않는다)."""
    c.moods.add("u1", "chic", None, None, True)
    by_tone = {
        i.shade_id: i.components
        for i in c.recommendations.recommend("u1", "lip", "tone", limit=50).items
    }
    mood_rec = c.recommendations.recommend("u1", "lip", "mood", limit=50)
    assert len(mood_rec.items) == len(by_tone)
    for item in mood_rec.items:
        assert item.components["tone"] == by_tone[item.shade_id]["tone"]
        assert item.components["mood"] == by_tone[item.shade_id]["mood"]
    assert any(i.components["tone"] != i.components["mood"] for i in mood_rec.items)
    assert all("무드 ΔE" in i.reasons[0] and "톤 ΔE" in i.reasons[0] for i in mood_rec.items)


def test_new_arrival_filter_and_fallback_to_all(c):
    """신상 = 출시일이 기준일로부터 60일 안. 없으면 전체 상품으로 넓히고 scope='all'."""
    c.recommendations.config.reference_date = date(2027, 1, 1)  # 2026-11-02 이후 출시만
    rec = c.recommendations.recommend("u1", "lip", "tone", limit=50)
    products = {i.product_id for i in rec.items}
    assert rec.candidate_scope == "new_arrivals"
    assert products.isdisjoint({"p05", "p14"})  # 2026-10-31, 2026-11-01 출시
    assert all(c.catalog_repo.get_product(p).launched_at >= date(2026, 11, 2) for p in products)
    c.recommendations.config.reference_date = date(2028, 1, 1)
    everything = c.recommendations.recommend("u1", "lip", "tone", limit=50)
    assert everything.candidate_scope == "all"
    assert {"p05", "p14"} <= {i.product_id for i in everything.items}


def test_scan_text_confirms_exact_match_and_links_my_info(c):
    scan = c.scans.scan("u1", "text", text="롬앤 제로 매트 립스틱 10 핑크 샌드", add_to_pouch=True)
    assert scan.status == "confirmed" and scan.confidence >= AUTO_CONFIRM
    shade = c.catalog_repo.get_shade(scan.shade_id)
    assert shade.raw_name == "10 핑크 샌드"
    assert scan.my_info["tone"]["tone_id"] == "spring_bright"
    assert scan.my_info["caution_ingredients"]["status"] == "unknown"
    assert scan.purchase_options[0]["partnership"] == "assumed"
    assert shade.id in c.profiles.beauty_id("u1")["pouch"]


def test_scan_vague_text_returns_up_to_three_candidates(c):
    scan = c.scans.scan("u1", "text", text="로즈 틴트")
    assert scan.status == "candidates" and scan.confidence < AUTO_CONFIRM
    assert 1 <= len(scan.candidates) <= 3
    assert scan.product_id is None


def test_scan_color_keyword_estimate_is_candidates_only(c):
    """쉐이드 색이 키워드 추정치면 ΔE 0이어도 자동 확정하지 않는다."""
    target = c.catalog_repo.get_shade("p12-s1")
    scan = c.scans.scan("u1", "color", lab=target.lab, add_to_pouch=True)
    assert scan.status == "candidates" and scan.shade_id is None
    assert scan.candidates[0]["shade_id"] == "p12-s1"
    assert scan.candidates[0]["lab_source"] == "keyword_estimate"
    assert any("추정치" in n for n in scan.notes)
    assert scan.pouch_added is False and any("파우치" in n for n in scan.notes)
    assert "p12-s1" not in c.profiles.beauty_id("u1")["pouch"]


@pytest.mark.parametrize("measured", [False, True])
def test_scan_color_tied_lab_is_not_confirmed(c, measured):
    """같은 키워드 Lab을 가진 쉐이드가 5개: 실측이라 해도 1·2위 차이 0이라 후보만 준다."""
    tied = (40.0, 44.83, -3.92)
    if measured:
        for shade in c.catalog_repo.list_shades():
            shade.lab_source = "measured"
    scan = c.scans.scan("u1", "color", lab=tied)
    assert scan.status == "candidates" and scan.shade_id is None
    assert len(scan.candidates) == 3
    assert all(cand["confidence"] == 1.0 for cand in scan.candidates)
    assert all("lab_source" in cand for cand in scan.candidates)
    assert any("1·2위 확신도 차이" in n for n in scan.notes)


def test_scan_color_measured_exact_match_confirms_and_links_pouch(c):
    shade = c.catalog_repo.get_shade("p02-s4")  # 스트로베리 라떼
    shade.lab_source = "measured"
    c.profiles.add_to_pouch("u1", "p02-s4")
    scan = c.scans.scan("u1", "color", lab=shade.lab)
    assert scan.status == "confirmed" and scan.shade_id == "p02-s4"
    assert scan.lab_source == "measured" and scan.notes == []
    assert scan.my_info["already_in_pouch"] is True


def test_text_scan_close_runner_up_is_not_confirmed(c):
    """text 모드에도 1·2위 차이 0.05 조건을 적용한다."""
    product = c.catalog_repo.get_product("p01")
    first, second = (c.catalog_repo.get_shade(i) for i in product.shade_ids[:2])
    notes: list[str] = []
    status, _, shade, _, candidates = c.scans._decide_ranked(
        "text", [(product, first, 0.95), (product, second, 0.93)], notes
    )
    assert status == "candidates" and shade is None and len(candidates) == 2
    assert "1·2위 확신도 차이 0.02" in notes[0]
    clear = c.scans._decide_ranked("text", [(product, first, 0.95), (product, second, 0.85)], [])
    assert clear[0] == "confirmed" and clear[2] is first


def test_text_scan_real_ambiguous_name_returns_candidates(c):
    """쉐이드명 없이 상품명만 읽히면 같은 상품의 쉐이드들이 동점이라 확정하지 않는다."""
    product = c.catalog_repo.get_product("p01")
    scan = c.scans.scan("u1", "text", text=f"{product.brand} {product.name}")
    assert scan.status == "candidates"
    assert {cand["product_id"] for cand in scan.candidates} == {"p01"}


def test_scan_barcode_requires_registered_gtin(c):
    assert c.scans.scan("u1", "barcode", gtin="8800000000001").status == "not_found"
    product = c.catalog_repo.get_product("p12")
    product.gtin = "8800000000001"  # 시트에 GTIN이 없어 테스트에서만 등록
    scan = c.scans.scan("u1", "barcode", gtin="8800000000001")
    assert scan.status == "confirmed" and scan.product_id == "p12" and scan.shade_id == "p12-s1"
    assert [e.payload["mode"] for e in c.events.list("scan")] == ["barcode", "barcode"]


def test_scan_barcode_multi_shade_product_is_product_confirmed(c):
    product = c.catalog_repo.get_product("p01")  # 쉐이드 6개
    product.gtin = "8800000000002"  # 시트에 GTIN이 없어 테스트에서만 등록
    scan = c.scans.scan("u1", "barcode", gtin="8800000000002", add_to_pouch=True)
    assert scan.status == "product_confirmed"
    assert scan.product_id == "p01" and scan.shade_id is None
    assert [cand["shade_id"] for cand in scan.candidates] == product.shade_ids
    assert all(cand["lab_source"] == "keyword_estimate" for cand in scan.candidates)
    assert scan.purchase_options  # 상품은 확정됐으므로 구매처는 보여 준다
    assert scan.pouch_added is False
    assert any("쉐이드가 확정되지 않아 파우치에 넣지 않았어요" in n for n in scan.notes)
    assert c.profiles.beauty_id("u1")["pouch"] == []


def test_benefit_calculation(c):
    result = c.promotions.calculate([{"product_id": "p14", "quantity": 1}], "WINTER10", "card_a")
    assert result["subtotal"] == 58650
    assert result["coupon_discount"] == 5000  # 10% = 5,865 → 최대 5,000
    assert result["card_discount"] == 2682  # (58,650-5,000) × 5% = 2,682
    assert result["total"] == 58650 - 5000 - 2682
    lip_coupon = c.promotions.calculate([{"product_id": "p09", "quantity": 1}], "LIP3000", None)
    assert lip_coupon["coupon_discount"] == 0 and "미달" in lip_coupon["notes"][0]
    with pytest.raises(NotFoundError):
        c.promotions.calculate([{"product_id": "p14"}], "NOPE", None)


def test_winter_promotion_sorted_by_discount(c):
    promo = c.promotions.campaign("winter", "u1")
    discounts = [i["discount_pct"] for i in promo["items"]]
    assert discounts == sorted(discounts, reverse=True)
    assert any(i["matches_my_season"] for i in promo["items"])
    assert all(cp["source"] == "example_policy" for cp in promo["coupons"])


def test_link_falls_back_to_cache_on_external_failure():
    container = build_container()

    class FlakyProvider:
        partner = "oliveyoung"
        fail = False

        def product_link(self, product: Product) -> str:
            if self.fail:
                raise ExternalServiceError("제휴 API 장애")
            return f"https://partner.example/{product.id}"

    provider = FlakyProvider()
    service = CatalogService(container.catalog_repo, provider, EventLog(container.records))
    first = service.product_link("p01")
    assert first["from_cache"] is False
    provider.fail = True
    cached = service.product_link("p01")
    assert cached["from_cache"] is True and cached["url"] == first["url"]
    with pytest.raises(ExternalServiceError):
        service.product_link("p02")  # 캐시가 없으면 실패를 알린다


def test_shade_conversion_finds_nearest(c):
    result = c.conversion.convert(source_shade_id="p12-s1", category="lip", limit=3)
    assert len(result["matches"]) == 3
    deltas = [m["delta_e"] for m in result["matches"]]
    assert deltas == sorted(deltas)
    assert all(m["shade_id"] != "p12-s1" for m in result["matches"])
    with pytest.raises(InvalidInputError):
        c.conversion.convert(source_shade_id="p12-s1", hex_code="#FFFFFF")


def test_resolve_mood_from_level_and_emotions():
    """MOOD PICK 기분 단계·감정 단어 → 무드 5개(설계 추정치 매핑)."""
    assert resolve_mood(1, ["설렘"]) == "calm"  # 1~2단계는 단어와 상관없이 calm
    assert resolve_mood(3, ["담담함", "집중"]) == "chic"
    assert resolve_mood(3, []) == "calm"
    assert resolve_mood(5, ["신남", "자신감", "뿌듯함"]) == "confident"
    assert resolve_mood(4, ["설렘", "신남"]) == "lovely"  # 동점이면 먼저 고른 단어 쪽
    assert resolve_mood(4, ["직접 쓴 감정"]) == "lovely"  # 모르는 단어는 단계 기본값


def test_mood_log_stores_level_emotions_factors(c):
    log = c.moods.add(
        "u1", None, None, "야근", True, level=2, emotions=["지침"], factors=["일·학업", "수면"]
    )
    assert (log.mood, log.level, log.emotions, log.factors) == (
        "calm",
        2,
        ("지침",),
        ("일·학업", "수면"),
    )
    later = c.moods.add("u1", "chic", None, None, True)
    assert [m.id for m in c.moods.history("u1")] == [later.id, log.id]
    with pytest.raises(InvalidInputError):
        c.moods.add("u1", None, None, None, True)  # mood도 level도 없음
    with pytest.raises(InvalidInputError):
        c.moods.add("u1", None, None, None, True, level=6)


def test_skin_self_diagnosis_four_axes():
    """피부 질문형 진단: Figma 10-3 예시 답(조금 당김·트러블 잦음·한두 달·자고 나면 자국) → DSPW."""
    result = judge_skin_self(
        {
            "oil": "slightly_tight",
            "sting": "often",
            "breakout": "often",
            "flush": "sometimes",
            "pigment_marks": "one_two_months",
            "wrinkle_marks": "after_sleep",
        }
    )
    assert result["bauman"] == "DSPW"
    assert result["axes"]["wrinkle"] == "W"
    assert result["scores"] == {
        "oily": 0.3333,
        "sensitive": 0.5556,
        "pigmented": 0.6667,
        "wrinkled": 0.6667,
    }
    assert "레티놀" not in result["ingredients"]  # 민감(S)이면 레티놀은 권하지 않는다
    assert result["ingredients"][:2] == ["세라마이드", "히알루론산"]
    resistant = judge_skin_self(
        {
            "oil": "all_shiny",
            "sting": "never",
            "breakout": "sometimes",
            "flush": "never",
            "pigment_marks": "rarely",
            "wrinkle_marks": "stays",
        }
    )
    assert resistant["bauman"] == "ORNW"
    assert "레티놀" in resistant["ingredients"]
    with pytest.raises(InvalidInputError):
        judge_skin_self({"oil": "all_shiny"})


def test_mood_context_uses_mood_weights_and_changes_with_mood(c):
    """무드 추천은 무드 비중을 키운 고정 가중치를 써서, 기분이 바뀌면 추천 순위도 바뀐다."""
    c.moods.add("u1", "confident", None, None, True)
    bold = c.recommendations.recommend("u1", "lip", "mood", limit=3)
    c.moods.add("u1", "calm", None, None, True)
    calm = c.recommendations.recommend("u1", "lip", "mood", limit=3)
    assert bold.weights == calm.weights == MOOD_CONTEXT_WEIGHTS
    assert [i.shade_id for i in bold.items] != [i.shade_id for i in calm.items]
    tone = c.recommendations.recommend("u1", "lip", "tone", limit=3)
    assert tone.weights["tone"] == 40.0  # 톤 추천은 기존 가중치 그대로


def test_body_self_diagnosis_majority_and_tie_break():
    """체형 5문항 다수결(Figma 15-2 예시: 5개 중 4개가 웨이브 → 일치도 4/5)."""
    wave = judge_body_self(
        {
            "wrist": "wave",
            "collarbone": "wave",
            "flesh": "wave",
            "waist": "wave",
            "style": "straight",
        }
    )
    assert (wave["body_type"], wave["match"], wave["total"]) == ("wave", 4, 5)
    tie = judge_body_self(
        {
            "wrist": "natural",
            "collarbone": "straight",
            "flesh": "straight",
            "waist": "natural",
            "style": "wave",
        }
    )
    assert tie["body_type"] == "natural"  # 2:2 동점이면 손목(첫 문항) 답 쪽
    with pytest.raises(InvalidInputError):
        judge_body_self({"wrist": "wave"})
