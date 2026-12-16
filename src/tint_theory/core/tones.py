"""16톤 정의: 4계절 × 4 서브톤(라이트·브라이트·뮤트·딥).

톤마다 립 팔레트 앵커(Lab)를 둔다. 앵커는 계절별 대표 색상각(LCh)에 서브톤 보정을
더해 계산한 **설계 추정치**이며 측정값이 아니다(`PALETTE_SOURCE`).
계절별 대표 색 계열은 시트 상품 탭의 톤 키워드(코랄·피치·살구 / 로즈·핑크·라벤더 /
브릭·브라운·무화과 / 레드·베리·플럼)를 따른다.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Literal, get_args

from tint_theory.core.color import lch_to_lab

PALETTE_SOURCE = "design_estimate"

# 한국인 기준값(data/korean_skin_calibration.json)의 촬영 기기 구분. all은 세 기기를 합친 분포다.
# 온디바이스 판정(vision.calibration)과 서버 스키마(api.schemas)가 같은 목록을 쓴다.
CalibrationDevice = Literal["all", "camera", "pad", "phone"]
CALIBRATION_DEVICES: tuple[str, ...] = get_args(CalibrationDevice)
DEFAULT_CALIBRATION_DEVICE = "all"


class Season(StrEnum):
    SPRING = "spring"
    SUMMER = "summer"
    AUTUMN = "autumn"
    WINTER = "winter"


class SubTone(StrEnum):
    LIGHT = "light"
    BRIGHT = "bright"
    MUTE = "mute"
    DEEP = "deep"


class Undertone(StrEnum):
    WARM = "warm"
    COOL = "cool"
    NEUTRAL = "neutral"


SEASON_LABEL_KO: dict[Season, str] = {
    Season.SPRING: "봄 웜",
    Season.SUMMER: "여름 쿨",
    Season.AUTUMN: "가을 웜",
    Season.WINTER: "겨울 쿨",
}
SUB_LABEL_KO: dict[SubTone, str] = {
    SubTone.LIGHT: "라이트",
    SubTone.BRIGHT: "브라이트",
    SubTone.MUTE: "뮤트",
    SubTone.DEEP: "딥",
}
# 영어 화면(lang=en)용 표기
SEASON_LABEL_EN: dict[Season, str] = {
    Season.SPRING: "Spring Warm",
    Season.SUMMER: "Summer Cool",
    Season.AUTUMN: "Autumn Warm",
    Season.WINTER: "Winter Cool",
}
SUB_LABEL_EN: dict[SubTone, str] = {
    SubTone.LIGHT: "Light",
    SubTone.BRIGHT: "Bright",
    SubTone.MUTE: "Muted",
    SubTone.DEEP: "Deep",
}
SEASON_UNDERTONE: dict[Season, Undertone] = {
    Season.SPRING: Undertone.WARM,
    Season.SUMMER: Undertone.COOL,
    Season.AUTUMN: Undertone.WARM,
    Season.WINTER: Undertone.COOL,
}
# 시트 상품 탭의 계절 이름 → Season
SHEET_SEASON: dict[str, Season] = {
    "봄웜톤": Season.SPRING,
    "여름쿨톤": Season.SUMMER,
    "가을웜톤": Season.AUTUMN,
    "겨울쿨톤": Season.WINTER,
}

# 계절별 대표 립 색 (L*, C*, h°) — 설계 추정치
_SEASON_LIP_LCH: dict[Season, tuple[tuple[float, float, float], ...]] = {
    Season.SPRING: ((63, 48, 38), (70, 36, 52), (62, 44, 30)),  # 코랄·피치·살구
    Season.SUMMER: ((60, 36, 2), (68, 32, 352), (60, 24, 320)),  # 로즈·핑크·라벤더
    Season.AUTUMN: ((45, 38, 40), (42, 24, 55), (40, 28, 12)),  # 브릭·브라운·무화과
    Season.WINTER: ((44, 56, 18), (40, 44, 356), (34, 30, 335)),  # 레드·베리·플럼
}
# 서브톤 보정: (ΔL*, 채도 배율)
_SUB_ADJUST: dict[SubTone, tuple[float, float]] = {
    SubTone.LIGHT: (8.0, 0.8),
    SubTone.BRIGHT: (2.0, 1.2),
    SubTone.MUTE: (-2.0, 0.65),
    SubTone.DEEP: (-10.0, 1.0),
}


@dataclass(frozen=True)
class Tone:
    """16톤 중 하나."""

    id: str
    season: Season
    sub: SubTone
    label_ko: str
    undertone: Undertone
    lip_anchors: tuple[tuple[float, float, float], ...]


def _build_tones() -> dict[str, Tone]:
    tones: dict[str, Tone] = {}
    for season in Season:
        for sub in SubTone:
            d_l, c_scale = _SUB_ADJUST[sub]
            anchors = tuple(
                lch_to_lab(min(95.0, max(15.0, lightness + d_l)), c * c_scale, h)
                for lightness, c, h in _SEASON_LIP_LCH[season]
            )
            tone_id = f"{season.value}_{sub.value}"
            tones[tone_id] = Tone(
                id=tone_id,
                season=season,
                sub=sub,
                label_ko=f"{SEASON_LABEL_KO[season]} {SUB_LABEL_KO[sub]}",
                undertone=SEASON_UNDERTONE[season],
                lip_anchors=anchors,
            )
    return tones


TONES: dict[str, Tone] = _build_tones()


def tone_label(tone: Tone, lang: str = "ko") -> str:
    """톤 표시 이름. lang="en"이면 영어(예: Spring Warm Bright), 그 밖에는 한국어."""
    if lang == "en":
        return f"{SEASON_LABEL_EN[tone.season]} {SUB_LABEL_EN[tone.sub]}"
    return tone.label_ko


def get_tone(tone_id: str) -> Tone:
    """톤 id로 Tone을 찾는다. 없으면 KeyError."""
    try:
        return TONES[tone_id]
    except KeyError as exc:
        raise KeyError(f"알 수 없는 톤 id: {tone_id}") from exc


def tone_id_for(season: Season, sub: SubTone) -> str:
    return f"{season.value}_{sub.value}"


def season_anchors(season: Season) -> tuple[tuple[float, float, float], ...]:
    """서브톤 보정 없이 계절 대표 립 앵커만 돌려준다."""
    return tuple(lch_to_lab(*lch) for lch in _SEASON_LIP_LCH[season])
