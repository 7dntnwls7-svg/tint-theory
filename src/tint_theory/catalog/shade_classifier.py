"""호수 키워드 분류: 호수명 → 대표 Lab 추정 + tone_tags.

시트 '퍼컬 ppt' 9행 방침("호수명 키워드(코랄·피치·로즈·브릭·베리 등) 룰 + 애매하면 LLM 2차
+ 사람 검수")을 따른다. 색 이름에서 색을 떠올리는 접근은 Kawakami et al.(EMNLP 2016,
문자 단위 색 이름→색 모델)의 아이디어를 근거로 삼되, 여기서는 학습 모델 대신
사람이 정한 키워드 → LCh 앵커 표를 쓴다.

결과 Lab은 **실측이 아닌 키워드 추정치**이므로 항상 `lab_source="keyword_estimate"`를 붙인다.
키워드가 없거나 웜/쿨 키워드가 섞이면 `needs_review=True`로 표시한다. LLM 2차 분류는
`SecondPassClassifier` 프로토콜로만 열어 두고, 기본값은 호출하지 않는다.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Protocol

from tint_theory.core.color import lab_to_hex, lch_to_lab

LAB_SOURCE = "keyword_estimate"


@dataclass(frozen=True)
class ColorKeyword:
    """색 키워드 하나의 대표 색(LCh)과 태그."""

    word: str
    lch: tuple[float, float, float]
    undertone: str  # warm | cool | neutral
    seasons: tuple[str, ...]


@dataclass(frozen=True)
class Modifier:
    """색 자체가 아닌 밝기·채도 수식어(밀키·라떼 등)."""

    word: str
    d_lightness: float
    chroma_scale: float


def _kw(word: str, lch: tuple[float, float, float], undertone: str, *seasons: str) -> ColorKeyword:
    return ColorKeyword(word, lch, undertone, seasons)


# 키워드 → 대표 LCh (설계 추정치). 긴 단어부터 매칭해 '스트로베리'가 '베리'로 잘리지 않게 한다.
COLOR_KEYWORDS: tuple[ColorKeyword, ...] = (
    _kw("코랄", (63, 50, 38), "warm", "spring"),
    _kw("피치", (72, 35, 55), "warm", "spring"),
    _kw("살구", (70, 36, 60), "warm", "spring"),
    _kw("애프리콧", (70, 36, 60), "warm", "spring"),
    _kw("홍시", (58, 55, 45), "warm", "spring", "autumn"),
    _kw("로즈", (58, 38, 5), "cool", "summer"),
    _kw("로지", (60, 34, 8), "cool", "summer"),
    _kw("핑크", (68, 35, 355), "cool", "summer"),
    _kw("피오니", (65, 35, 350), "cool", "summer"),
    _kw("아젤레아", (60, 42, 355), "cool", "summer"),
    _kw("블라썸", (72, 28, 355), "cool", "summer"),
    _kw("캔디", (66, 45, 0), "cool", "summer"),
    _kw("라벤더", (65, 25, 315), "cool", "summer"),
    _kw("라일락", (65, 25, 315), "cool", "summer"),
    _kw("모브", (55, 22, 330), "cool", "summer"),
    _kw("브릭", (45, 40, 40), "warm", "autumn"),
    _kw("브라운", (42, 25, 55), "warm", "autumn"),
    _kw("무화과", (40, 28, 10), "warm", "autumn"),
    _kw("피그", (40, 28, 10), "warm", "autumn"),
    _kw("모카", (45, 20, 55), "warm", "autumn"),
    _kw("시나몬", (48, 32, 50), "warm", "autumn"),
    _kw("우드", (48, 22, 55), "warm", "autumn"),
    _kw("칠리", (42, 50, 35), "warm", "autumn"),
    _kw("스파이스", (45, 40, 40), "warm", "autumn"),
    _kw("베이지", (68, 18, 65), "neutral", "spring", "autumn"),
    _kw("누드", (62, 22, 50), "neutral", "autumn"),
    _kw("누디", (64, 22, 48), "neutral", "spring", "summer"),
    _kw("샌드", (62, 22, 55), "neutral", "summer", "autumn"),
    _kw("레드", (45, 60, 25), "neutral", "winter"),
    _kw("스트로베리", (52, 55, 15), "cool", "summer", "winter"),
    _kw("체리", (42, 55, 15), "cool", "winter"),
    _kw("베리", (40, 45, 355), "cool", "winter"),
    _kw("플럼", (35, 30, 335), "cool", "winter"),
    _kw("바이올렛", (40, 35, 310), "cool", "winter"),
)

MODIFIERS: tuple[Modifier, ...] = (
    Modifier("밀키", 6.0, 0.8),
    Modifier("라떼", 5.0, 0.8),
    Modifier("쉬어", 4.0, 0.85),
    Modifier("클라우드", 5.0, 0.85),
    Modifier("뮤트", -2.0, 0.65),
    Modifier("소이", -3.0, 0.8),
    Modifier("딥", -8.0, 1.0),
)

_PAREN = re.compile(r"\(([^)]*)\)")
_LEADING_CODE = re.compile(r"^\s*(\d{1,3})\s+")


@dataclass
class ShadeEstimate:
    """호수명 하나에 대한 추정 결과."""

    name: str
    code: str | None
    lab: tuple[float, float, float]
    hex: str
    tone_tags: list[str]
    matched_keywords: list[str]
    confidence: float
    needs_review: bool
    lab_source: str = LAB_SOURCE
    note: str | None = None
    review_reasons: list[str] = field(default_factory=list)
    # 호수명에 색 단어가 없어 시트 탭 톤 키워드로 대체했을 때 쓴 단어(matched_keywords와 구분)
    fallback_keywords: list[str] = field(default_factory=list)


class SecondPassClassifier(Protocol):
    """애매한 호수명을 다시 판정하는 2차 분류기(예: LLM). 기본 구성에서는 쓰지 않는다."""

    def classify(self, raw_name: str, context_keywords: list[str]) -> ShadeEstimate | None:
        """2차 판정 결과를 돌려준다. 판정하지 못하면 None."""
        ...


def split_shade_name(raw: str) -> tuple[str | None, str, str | None]:
    """'02 로지 피치 (봄웜 추천)' → ('02', '로지 피치', '봄웜 추천')."""
    note_match = _PAREN.search(raw)
    note = note_match.group(1).strip() if note_match else None
    text = _PAREN.sub("", raw).strip()
    code_match = _LEADING_CODE.match(text)
    code = code_match.group(1) if code_match else None
    name = text[code_match.end() :].strip() if code_match else text
    return code, name, note


def match_keywords(text: str) -> tuple[list[ColorKeyword], list[Modifier]]:
    """수식어를 먼저, 그다음 긴 색 키워드부터 매칭한다.

    매칭된 글자는 공백으로 지워 짧은 키워드가 다시 잡히지 않게 한다
    (예: '클라우드'의 '우드', '스트로베리'의 '베리').
    """
    remaining = text
    modifiers: list[Modifier] = []
    for modifier in MODIFIERS:
        if modifier.word in remaining:
            modifiers.append(modifier)
            remaining = remaining.replace(modifier.word, " " * len(modifier.word))
    found: list[tuple[int, ColorKeyword]] = []
    for keyword in sorted(COLOR_KEYWORDS, key=lambda k: len(k.word), reverse=True):
        pos = remaining.find(keyword.word)
        while pos != -1:
            found.append((pos, keyword))
            remaining = (
                remaining[:pos] + " " * len(keyword.word) + remaining[pos + len(keyword.word) :]
            )
            pos = remaining.find(keyword.word)
    found.sort(key=lambda item: item[0])
    return [k for _, k in found], modifiers


def _average_lch(keywords: list[ColorKeyword]) -> tuple[float, float, float]:
    """색상각은 원형 평균, 밝기·채도는 산술 평균."""
    lightness = sum(k.lch[0] for k in keywords) / len(keywords)
    chroma_value = sum(k.lch[1] for k in keywords) / len(keywords)
    x = sum(math.cos(math.radians(k.lch[2])) for k in keywords)
    y = sum(math.sin(math.radians(k.lch[2])) for k in keywords)
    hue = math.degrees(math.atan2(y, x)) % 360
    return lightness, chroma_value, hue


SEASONS = ("spring", "summer", "autumn", "winter")
# 호수명 메모('봄웜 추천' 등)의 계절 표기
_NOTE_SEASON_WORDS: dict[str, str] = {
    "봄웜": "spring",
    "봄 웜": "spring",
    "여쿨": "summer",
    "여름쿨": "summer",
    "여름 쿨": "summer",
    "갈웜": "autumn",
    "가을웜": "autumn",
    "가을 웜": "autumn",
    "겨쿨": "winter",
    "겨울쿨": "winter",
    "겨울 쿨": "winter",
}


def note_seasons(note: str | None) -> set[str]:
    """'봄웜 추천' → {'spring'}."""
    if not note:
        return set()
    return {season for word, season in _NOTE_SEASON_WORDS.items() if word in note}


def season_conflicts(
    tone_tags: list[str], sheet_seasons: set[str], memo_seasons: set[str]
) -> list[str]:
    """키워드로 판정한 계절이 시트 탭이나 메모와 겹치지 않으면 그 사유를 돌려준다."""
    keyword_seasons = {t for t in tone_tags if t in SEASONS}
    if not keyword_seasons:
        return []
    reasons = []
    label = "·".join(sorted(keyword_seasons))
    if sheet_seasons and not keyword_seasons & sheet_seasons:
        reasons.append(f"키워드 계절({label})이 시트 탭({'·'.join(sorted(sheet_seasons))})과 다름")
    if memo_seasons and not keyword_seasons & memo_seasons:
        reasons.append(f"키워드 계절({label})이 메모({'·'.join(sorted(memo_seasons))})와 다름")
    return reasons


def classify_shade(
    raw_name: str,
    context_keywords: list[str] | None = None,
    second_pass: SecondPassClassifier | None = None,
    sheet_seasons: set[str] | None = None,
) -> ShadeEstimate:
    """호수명을 키워드 규칙으로 분류해 대표 Lab과 tone_tags를 추정한다.

    context_keywords: 호수명에 색 키워드가 없을 때 쓸 보조 키워드(시트의 톤 키워드 열).
    sheet_seasons: 이 호수가 실린 시트 탭의 계절들. 키워드 계절과 겹치지 않으면 검수 대상.
    """
    code, name, note = split_shade_name(raw_name)
    keywords, modifiers = match_keywords(name)
    reasons: list[str] = []
    confidence = 0.8
    fallback = False
    if not keywords:
        reasons.append("호수명에 색 단어 없음 → 시트 탭 키워드로 추정")
        context_text = " ".join(context_keywords or [])
        keywords, _ = match_keywords(context_text)
        modifiers = []
        confidence = 0.3
        fallback = True
    undertones = {k.undertone for k in keywords} - {"neutral"}
    if len(undertones) > 1:
        reasons.append("웜/쿨 키워드가 섞임")
        confidence = min(confidence, 0.5)

    if not keywords:
        estimate = ShadeEstimate(
            name=name,
            code=code,
            lab=(60.0, 0.0, 0.0),
            hex=lab_to_hex((60.0, 0.0, 0.0)),
            tone_tags=[],
            matched_keywords=[],
            confidence=0.0,
            needs_review=True,
            note=note,
            review_reasons=[*reasons, "보조 키워드도 없음 → 중립 회색으로 둠"],
        )
    else:
        lightness, chroma_value, hue = _average_lch(keywords)
        for modifier in modifiers:
            lightness += modifier.d_lightness
            chroma_value *= modifier.chroma_scale
        lab = lch_to_lab(min(95.0, max(10.0, lightness)), chroma_value, hue)
        lab = (round(lab[0], 2), round(lab[1], 2), round(lab[2], 2))
        tags: list[str] = []
        for keyword in keywords:
            for tag in (keyword.undertone, *keyword.seasons):
                if tag not in tags:
                    tags.append(tag)
        conflicts = season_conflicts(tags, set(sheet_seasons or ()), note_seasons(note))
        if conflicts:
            reasons.extend(conflicts)
            confidence = min(confidence, 0.5)
        words = [k.word for k in keywords]
        estimate = ShadeEstimate(
            name=name,
            code=code,
            lab=lab,
            hex=lab_to_hex(lab),
            tone_tags=tags,
            matched_keywords=[] if fallback else words + [m.word for m in modifiers],
            confidence=confidence,
            needs_review=bool(reasons),
            note=note,
            review_reasons=reasons,
            fallback_keywords=words if fallback else [],
        )

    if estimate.needs_review and second_pass is not None:
        revised = second_pass.classify(raw_name, list(context_keywords or []))
        if revised is not None:
            return revised
    return estimate
