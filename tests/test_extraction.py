"""extraction: 속성 추출, MAVE JSONL 왕복, F1 평가."""

from __future__ import annotations

import pytest

from tint_theory.extraction.attributes import (
    extract_attributes,
    extract_from_description,
    from_mave_record,
    read_jsonl,
    to_mave_record,
    write_jsonl,
)
from tint_theory.extraction.evaluate import evaluate_files, evaluate_records


def _span(text: str, result, key: str) -> str:
    evidence = result.attributes[key][0]
    return text[evidence.begin : evidence.end]


def test_extracts_all_attributes_with_spans():
    text = "롬앤 제로 매트 립스틱 10 핑크 샌드"
    result = extract_attributes(text)
    assert result.values("brand") == ["롬앤"]
    assert result.values("category") == ["lip"]
    assert result.values("finish") == ["matte"]
    assert result.values("shade_code") == ["10"]
    assert result.values("shade_name") == ["핑크 샌드"]
    assert _span(text, result, "shade_name") == "핑크 샌드"
    assert _span(text, result, "category") == "립스틱"


def test_ignores_volume_and_color_count_numbers():
    text = "엔비피시스 쉬어 글로우 누디 틴트 9 colors 06 홍시 라떼"
    result = extract_attributes(text)
    assert result.values("shade_code") == ["06"]
    assert result.values("shade_name") == ["홍시 라떼"]
    assert extract_attributes("모우모우 36.5 무드 필터 블러셔 02 디어 피치").values(
        "shade_code"
    ) == ["02"]


def test_shade_name_without_code_uses_color_keyword():
    result = extract_attributes("3CE 레이지 팝 립 스테인 캔디 플러프")
    assert result.values("category") == ["lip"]
    assert result.values("shade_name") == ["캔디"]
    assert "shade_code" not in result.attributes


def test_brand_alias_needs_word_boundary():
    assert extract_attributes("맥주 거품 같은 틴트").values("brand") == []
    assert extract_attributes("맥 립스틱 칠 로즈").values("brand") == ["맥(MAC)"]
    assert extract_attributes("rom&nd 쥬시 래스팅 틴트").values("brand") == ["롬앤"]


def test_description_lines_are_extracted_separately():
    description = (
        "오늘 쓴 제품 정리!\n"
        "립: 롬앤 제로 매트 립스틱 10 핑크 샌드\n"
        "블러셔: 프레시안 에그라이크 크림 블러쉬 08 핑크티\n"
        "구독과 좋아요 부탁드려요\n"
    )
    results = extract_from_description(description)
    assert len(results) == 2
    assert results[1].values("category") == ["blusher"]
    assert results[1].values("brand") == ["프레시안"]


def test_mave_round_trip_and_evaluation(tmp_path):
    text = "투에이엔 멜팅 온 마이 립글로스 #02 로지 피치"
    predicted = to_mave_record("r1", "lip", extract_attributes([(text, "title")]))
    assert predicted["paragraphs"] == [{"text": text, "source": "title"}]
    restored = from_mave_record(predicted)
    assert restored.values("shade_code") == ["02"]

    gold = {
        "id": "r1",
        "category": "lip",
        "paragraphs": [{"text": text, "source": "title"}],
        "attributes": [
            {"key": "brand", "evidences": [{"value": "투에이엔", "pid": 0, "begin": 0, "end": 4}]},
            {"key": "shade_code", "evidences": [{"value": "02", "pid": 0, "begin": 19, "end": 21}]},
            {
                "key": "shade_name",
                "evidences": [{"value": "로지 피치", "pid": 0, "begin": 22, "end": 27}],
            },
            {"key": "finish", "evidences": [{"value": "sheer", "pid": 0, "begin": 0, "end": 0}]},
        ],
    }
    pred_path, gold_path = tmp_path / "pred.jsonl", tmp_path / "gold.jsonl"
    write_jsonl(pred_path, [predicted])
    write_jsonl(gold_path, [gold])
    assert read_jsonl(pred_path)[0]["id"] == "r1"

    report = evaluate_files(pred_path, gold_path)
    assert report["brand"]["f1"] == 1.0
    assert report["shade_name"]["f1"] == 1.0
    assert report["finish"]["f1"] == 0.0  # 예측 glossy, 정답 sheer
    assert report["category"]["precision"] == 0.0  # 정답에 없는 값을 예측
    micro = report["micro"]
    assert micro["tp"] == 3 and micro["fp"] == 2 and micro["fn"] == 1
    assert micro["f1"] == pytest.approx(2 * 0.6 * 0.75 / (0.6 + 0.75), abs=1e-4)


def test_missing_prediction_counts_as_false_negative():
    gold = [{"id": "x", "attributes": [{"key": "brand", "evidences": [{"value": "롬앤"}]}]}]
    report = evaluate_records([], gold)
    assert report["brand"]["recall"] == 0.0 and report["micro"]["fn"] == 1
