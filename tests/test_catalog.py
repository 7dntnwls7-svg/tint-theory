"""core.tones, catalog.loader, catalog.shade_classifier."""

from __future__ import annotations

import csv

import pytest

from tint_theory.catalog.loader import DEFAULT_SOURCE, infer_finish, load_catalog, parse_price
from tint_theory.catalog.shade_classifier import (
    LAB_SOURCE,
    ShadeEstimate,
    classify_shade,
    match_keywords,
    note_seasons,
    split_shade_name,
)
from tint_theory.core.color import hue_angle
from tint_theory.core.tones import PALETTE_SOURCE, TONES, Season, SubTone, get_tone


def test_sixteen_tones():
    assert len(TONES) == 16
    assert {t.season for t in TONES.values()} == set(Season)
    assert {t.sub for t in TONES.values()} == set(SubTone)
    assert all(len(t.lip_anchors) == 3 for t in TONES.values())
    assert get_tone("summer_mute").label_ko == "여름 쿨 뮤트"
    assert PALETTE_SOURCE == "design_estimate"
    with pytest.raises(KeyError):
        get_tone("spring_neon")


def test_light_anchor_is_lighter_than_deep():
    light = get_tone("autumn_light").lip_anchors[0]
    deep = get_tone("autumn_deep").lip_anchors[0]
    assert light[0] > deep[0]


def test_source_file_rows_are_all_loaded():
    with open(DEFAULT_SOURCE, encoding="utf-8") as handle:
        lines = handle.read().splitlines()
        handle.seek(0)
        rows = list(csv.DictReader(handle, delimiter="\t"))
    # 시트에서 옮긴 39줄 = 머리글 1줄 + 상품 38행
    assert len(lines) == 39
    assert len(rows) == 38
    catalog = load_catalog()
    assert len(catalog.products) == 15  # (브랜드, 상품명) 기준 중복 제거
    raw_shades = {(r["brand"], r["name"], s) for r in rows for s in (r["shade1"], r["shade2"]) if s}
    assert len(catalog.shades) <= len(raw_shades)
    assert {p.category for p in catalog.products} == {"lip", "blusher", "eyeshadow"}


def test_loader_marks_estimates_and_merges_seasons():
    catalog = load_catalog()
    shades = {s.raw_name: s for s in catalog.shades}
    # 같은 상품·호수가 봄웜/가을웜 탭에 모두 나온다
    assert set(shades["리플 베이지"].season_tags) == {"spring", "autumn"}
    assert all(s.lab_source == LAB_SOURCE for s in catalog.shades)
    for product in catalog.products:
        assert product.metrics_source == "estimated"
        assert product.review_score == 0.5 and product.popularity == 0.5 and product.in_stock
        assert product.ingredients is None


def test_parse_price_and_finish():
    assert parse_price("13,200원~") == (13200, True)
    assert parse_price("58,650원") == (58650, False)
    assert infer_finish("립스틱", "제로 매트 립스틱", "10 핑크 샌드") == "matte"
    assert infer_finish("립밤", "비건 플러피 플럼퍼", "01 쉬어 로지") == "sheer"
    assert infer_finish("틴트", "레이지 팝 립 스테인", "캔디 플러프") == "satin"


def test_split_shade_name():
    assert split_shade_name("02 로지 피치") == ("02", "로지 피치", None)
    assert split_shade_name("캔디 플러프 (여쿨 추천)") == (None, "캔디 플러프", "여쿨 추천")


def test_keyword_matching_prefers_longer_words():
    keywords, modifiers = match_keywords("스트로베리 라떼")
    assert [k.word for k in keywords] == ["스트로베리"]
    assert [m.word for m in modifiers] == ["라떼"]
    keywords, _ = match_keywords("클라우드 피치")  # '클라우드' 안의 '우드'를 잡지 않는다
    assert [k.word for k in keywords] == ["피치"]


def test_classify_warm_and_cool_shades():
    coral = classify_shade("38 코랄 코티지")
    rose = classify_shade("39 로즈 코티지")
    assert coral.code == "38" and "warm" in coral.tone_tags and not coral.needs_review
    assert "cool" in rose.tone_tags
    assert coral.lab_source == "keyword_estimate"
    # 코랄(약 38°)은 로즈(약 5°)보다 노란 쪽 색상각
    assert hue_angle(coral.lab) > hue_angle(rose.lab) + 20


def test_classify_flags_ambiguous_names_for_review():
    mixed = classify_shade("05 체리 칠리")
    assert mixed.needs_review and "웜/쿨 키워드가 섞임" in mixed.review_reasons
    unknown = classify_shade("예이 오어 네이", ["코랄", "피치", "살구"])
    assert unknown.needs_review and unknown.confidence == 0.3
    assert "warm" in unknown.tone_tags
    assert unknown.matched_keywords == [] and unknown.fallback_keywords == ["코랄", "피치", "살구"]
    assert "호수명에 색 단어 없음 → 시트 탭 키워드로 추정" in unknown.review_reasons
    nothing = classify_shade("예이 오어 네이")
    assert nothing.needs_review and nothing.confidence == 0.0


def test_second_pass_classifier_used_only_when_review_needed():
    calls: list[str] = []

    class FakeSecondPass:
        def classify(self, raw_name: str, context_keywords: list[str]) -> ShadeEstimate | None:
            calls.append(raw_name)
            return ShadeEstimate(
                name=raw_name,
                code=None,
                lab=(50.0, 30.0, 20.0),
                hex="#A0604F",
                tone_tags=["warm"],
                matched_keywords=[],
                confidence=0.7,
                needs_review=False,
                lab_source="second_pass",
            )

    assert classify_shade("38 코랄 코티지", second_pass=FakeSecondPass()).lab_source == LAB_SOURCE
    revised = classify_shade("05 체리 칠리", second_pass=FakeSecondPass())
    assert revised.lab_source == "second_pass"
    assert calls == ["05 체리 칠리"]


def test_season_conflict_with_sheet_tab_or_memo_needs_review():
    assert note_seasons("봄웜 추천") == {"spring"}
    agrees = classify_shade("38 코랄 코티지", sheet_seasons={"spring"})
    assert not agrees.needs_review
    tab_conflict = classify_shade("38 코랄 코티지", sheet_seasons={"winter"})
    assert tab_conflict.needs_review and tab_conflict.confidence <= 0.5
    assert "키워드 계절(spring)이 시트 탭(winter)과 다름" in tab_conflict.review_reasons
    memo_conflict = classify_shade("베리 스프링 (봄웜 추천)")
    assert memo_conflict.needs_review
    assert any("메모(spring)" in r for r in memo_conflict.review_reasons)


def test_loader_flags_season_conflicts_from_sheet():
    catalog = load_catalog()
    shades = {s.id: s for s in catalog.shades}
    berry = shades["p01-s1"]  # 베리 스프링 (봄웜 추천): 키워드는 겨울
    assert berry.needs_review
    assert any("시트 탭" in r for r in berry.review_reasons)
    assert any("메모" in r for r in berry.review_reasons)
    spiced = shades["p01-s6"]  # 스파이스드 업: 키워드는 가을, 탭은 겨울
    assert spiced.needs_review and any("winter" in r for r in spiced.review_reasons)
    fallback = shades["p01-s2"]  # 예이 오어 네이
    assert fallback.fallback_keywords and fallback.matched_keywords == []


def test_catalog_purchase_urls_match_collected_products():
    from tint_theory.services.catalog import OliveYoungSearchLinkProvider

    products = load_catalog().products
    provider = OliveYoungSearchLinkProvider()
    first = next(p for p in products if p.brand == "3CE")
    assert first.oliveyoung_url == "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=A000001005079"
    assert provider.product_link(first) == first.oliveyoung_url
    missing = next(p for p in products if p.oliveyoung_url is None)
    assert provider.product_link(missing).startswith(provider.base_url)
