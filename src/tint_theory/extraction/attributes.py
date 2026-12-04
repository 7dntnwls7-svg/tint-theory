"""상품 속성 추출(MAVE 형식 입출력).

상품명이나 유튜브 설명란 한 줄에서 brand · category · shade_code · shade_name · finish를
규칙으로 뽑고, 각 값의 근거 span(문단 번호, 시작, 끝)을 함께 남긴다. 레코드 구조는
MAVE(google-research-datasets/MAVE, WSDM 2022)의 JSONL 형식
`{id, category, paragraphs:[{text, source}], attributes:[{key, evidences:[{value, pid, begin, end}]}]}`
을 따른다. 학습 모델이 아니라 규칙 기반 기준선이며, `evaluate.py`로 F1을 잰다.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from tint_theory.catalog.shade_classifier import COLOR_KEYWORDS, MODIFIERS

ATTRIBUTE_KEYS = ("brand", "category", "shade_code", "shade_name", "finish")

# 브랜드 → 별칭. 시트에 나오는 브랜드 + 흔한 영문 표기.
DEFAULT_BRANDS: dict[str, tuple[str, ...]] = {
    "3CE": ("3CE", "쓰리씨이"),
    "엔비피시스": ("엔비피시스",),
    "투에이엔": ("투에이엔", "2aN"),
    "노에트": ("노에트",),
    "정샘물": ("정샘물", "JUNGSAEMMOOL"),
    "프레시안": ("프레시안",),
    "모우모우": ("모우모우",),
    "웨이크메이크": ("웨이크메이크", "WAKEMAKE"),
    "데이지크": ("데이지크", "dasique"),
    "홀리카홀리카": ("홀리카홀리카", "Holika Holika"),
    "비온타임": ("비온타임",),
    "롬앤": ("롬앤", "rom&nd", "romand"),
    "맥(MAC)": ("맥(MAC)", "MAC", "맥"),
}

CATEGORY_WORDS: dict[str, str] = {
    "립글로스": "lip",
    "립스틱": "lip",
    "글로스": "lip",
    "립밤": "lip",
    "틴트": "lip",
    "스테인": "lip",
    "블러셔": "blusher",
    "블러쉬": "blusher",
    "치크": "blusher",
    "아이섀도우": "eyeshadow",
    "섀도우": "eyeshadow",
    "섀도": "eyeshadow",
    "팔레트": "eyeshadow",
}

FINISH_WORDS: dict[str, str] = {
    "매트": "matte",
    "벨벳": "velvet",
    "새틴": "satin",
    "글로시": "glossy",
    "글로이": "glossy",
    "글로우": "glossy",
    "글레이즈": "glossy",
    "글로스": "glossy",
    "쉬어": "sheer",
}

# 2~3자리 호수 번호 + (호) + 공백 + 한글. '9 colors', '4.5g', '36.5', '10종'은 걸리지 않는다.
_SHADE_CODE = re.compile(r"(?<![\d.])#?\s?(\d{2,3})(?:호)?(?=\s+[가-힣])")
_SHADE_NAME_STOP = re.compile(r"[/|,()\[\]\n·]| - |\d")


@dataclass(frozen=True)
class Evidence:
    value: str
    pid: int
    begin: int
    end: int


@dataclass
class ExtractionResult:
    paragraphs: list[tuple[str, str]]  # (text, source)
    attributes: dict[str, list[Evidence]] = field(default_factory=dict)

    def values(self, key: str) -> list[str]:
        return [e.value for e in self.attributes.get(key, [])]


def _is_boundary(text: str, index: int) -> bool:
    if index < 0 or index >= len(text):
        return True
    return not text[index].isalnum()


def _find_alias(text: str, alias: str) -> int:
    """앞뒤가 글자가 아닌 위치에서만 별칭을 찾는다('맥주' 안의 '맥'은 무시)."""
    lowered, target = text.lower(), alias.lower()
    start = lowered.find(target)
    while start != -1:
        end = start + len(target)
        if _is_boundary(text, start - 1) and _is_boundary(text, end):
            return start
        start = lowered.find(target, start + 1)
    return -1


def _extract_brand(text: str, pid: int, brands: dict[str, tuple[str, ...]]) -> Evidence | None:
    best: Evidence | None = None
    for brand, aliases in brands.items():
        for alias in sorted(aliases, key=len, reverse=True):
            pos = _find_alias(text, alias)
            if pos != -1 and (best is None or pos < best.begin):
                best = Evidence(brand, pid, pos, pos + len(alias))
                break
    return best


def _extract_word(text: str, pid: int, table: dict[str, str]) -> Evidence | None:
    for word in sorted(table, key=len, reverse=True):
        pos = text.find(word)
        if pos != -1:
            return Evidence(table[word], pid, pos, pos + len(word))
    return None


def _extract_shade(text: str, pid: int) -> tuple[Evidence | None, Evidence | None]:
    code_match = _SHADE_CODE.search(text)
    if code_match:
        code = Evidence(code_match.group(1), pid, code_match.start(1), code_match.end(1))
        rest_start = code_match.end()
        while rest_start < len(text) and text[rest_start].isspace():
            rest_start += 1
        stop = _SHADE_NAME_STOP.search(text, rest_start)
        rest_end = stop.start() if stop else len(text)
        words = text[rest_start:rest_end].split()[:3]
        if not words:
            return code, None
        name = " ".join(words)
        return code, Evidence(name, pid, rest_start, rest_start + len(name))

    # 번호가 없으면 색 키워드가 들어간 어절(+바로 앞 수식어 어절)을 호수명으로 본다.
    color_words = [k.word for k in COLOR_KEYWORDS] + [m.word for m in MODIFIERS]
    tokens = list(re.finditer(r"\S+", text))
    for i, token in enumerate(tokens):
        if any(word in token.group() for word in color_words):
            begin = token.start()
            if i > 0 and any(m.word in tokens[i - 1].group() for m in MODIFIERS):
                begin = tokens[i - 1].start()
            end = token.end()
            return None, Evidence(text[begin:end], pid, begin, end)
    return None, None


def extract_attributes(
    paragraphs: Iterable[tuple[str, str]] | str,
    brands: dict[str, tuple[str, ...]] | None = None,
) -> ExtractionResult:
    """문단들(또는 문자열 하나)에서 속성을 뽑는다. 속성마다 처음 찾은 근거 하나를 쓴다."""
    paras = [(paragraphs, "title")] if isinstance(paragraphs, str) else list(paragraphs)
    brand_table = brands or DEFAULT_BRANDS
    result = ExtractionResult(paragraphs=paras)
    for pid, (text, _source) in enumerate(paras):
        found: dict[str, Evidence | None] = {
            "brand": _extract_brand(text, pid, brand_table),
            "category": _extract_word(text, pid, CATEGORY_WORDS),
            "finish": _extract_word(text, pid, FINISH_WORDS),
        }
        found["shade_code"], found["shade_name"] = _extract_shade(text, pid)
        for key, evidence in found.items():
            if evidence is not None and key not in result.attributes:
                result.attributes[key] = [evidence]
    return result


def extract_from_description(
    description: str, brands: dict[str, tuple[str, ...]] | None = None
) -> list[ExtractionResult]:
    """유튜브 설명란처럼 여러 줄의 제품 목록을 줄 단위로 추출한다.

    브랜드나 카테고리가 하나도 없는 줄(인사말·링크 등)은 건너뛴다.
    """
    results = []
    for line in description.splitlines():
        line = line.strip()
        if not line:
            continue
        extracted = extract_attributes([(line, "description")], brands)
        if "brand" in extracted.attributes or "category" in extracted.attributes:
            results.append(extracted)
    return results


def to_mave_record(record_id: str, category: str, result: ExtractionResult) -> dict[str, Any]:
    return {
        "id": record_id,
        "category": category,
        "paragraphs": [{"text": text, "source": source} for text, source in result.paragraphs],
        "attributes": [
            {
                "key": key,
                "evidences": [
                    {"value": e.value, "pid": e.pid, "begin": e.begin, "end": e.end}
                    for e in evidences
                ],
            }
            for key, evidences in result.attributes.items()
        ],
    }


def from_mave_record(record: dict[str, Any]) -> ExtractionResult:
    paragraphs = [(p["text"], p.get("source", "")) for p in record.get("paragraphs", [])]
    attributes = {
        a["key"]: [
            Evidence(e["value"], e.get("pid", 0), e.get("begin", -1), e.get("end", -1))
            for e in a["evidences"]
        ]
        for a in record.get("attributes", [])
    }
    return ExtractionResult(paragraphs=paragraphs, attributes=attributes)


def write_jsonl(path: str | Path, records: Iterable[dict[str, Any]]) -> None:
    with open(path, "w", encoding="utf-8") as handle:
        for record in records:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")


def read_jsonl(path: str | Path) -> list[dict[str, Any]]:
    with open(path, encoding="utf-8") as handle:
        return [json.loads(line) for line in handle if line.strip()]
