"""4계절·16톤 판정(파이프라인 1 ⑥). CatchTone(YBIGTA) 사례처럼 웜/쿨을 여러 지표의 투표로
정하고, 밝기·채도·눈 대비로 계절과 서브톤을 고른 뒤 신뢰도를 낸다. 입력은 수치뿐이다.

웜/쿨 투표(+ = 웜)
  1. 피부 색상각: 노란 기(h↑)면 웜
  2. 피부 b*: 노란 기가 강하면 웜
  3. 피부 a*/b*: 붉은 기가 노란 기보다 강하면 쿨
  4. 입술 색상각: 코랄·오렌지(h↑)면 웜, 핑크·로즈(h↓)면 쿨 (입술 지표가 있을 때)
임계값은 한국인 피부 Lab 분포를 염두에 둔 경험값이며 실측 데이터로 보정되지 않았다.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from tint_theory.core.color import chroma, hue_angle
from tint_theory.core.tones import SEASON_UNDERTONE, Season, SubTone, Undertone, tone_id_for

LOW_CONFIDENCE = 0.6


@dataclass
class SeasonFeatures:
    skin_lab: tuple[float, float, float]
    lip_lab: tuple[float, float, float] | None = None
    eye_l: float | None = None


@dataclass
class SeasonResult:
    tone_id: str
    season: Season
    sub: SubTone
    undertone: Undertone
    warmth: float  # -1(쿨) ~ +1(웜)
    confidence: float
    votes: dict[str, float] = field(default_factory=dict)
    axes: dict[str, float] = field(default_factory=dict)

    @property
    def low_confidence(self) -> bool:
        return self.confidence < LOW_CONFIDENCE


def _clip(value: float) -> float:
    return float(np.clip(value, -1.0, 1.0))


def _signed_hue(h: float) -> float:
    """0~360 색상각을 (-180, 180]로(핑크 계열 350°가 -10°로 이어지게)."""
    return h - 360.0 if h > 180.0 else h


def warmth_votes(features: SeasonFeatures) -> dict[str, float]:
    skin_l, skin_a, skin_b = features.skin_lab
    votes = {
        "skin_hue": _clip((float(hue_angle(features.skin_lab)) - 55.0) / 8.0),
        "skin_b": _clip((skin_b - 17.0) / 5.0),
        "skin_ab_ratio": _clip((0.85 - skin_a / max(skin_b, 1e-6)) / 0.3),
    }
    if features.lip_lab is not None:
        lip_h = _signed_hue(float(hue_angle(features.lip_lab)))
        votes["lip_hue"] = _clip((lip_h - 22.0) / 12.0)
    return votes


def classify_season(features: SeasonFeatures) -> SeasonResult:
    votes = warmth_votes(features)
    values = np.array(list(votes.values()))
    warmth = float(values.mean())
    sign = 1.0 if warmth >= 0 else -1.0
    agreement = float(np.mean(np.sign(values) == sign))

    skin_l = features.skin_lab[0]
    skin_c = float(chroma(features.skin_lab))
    light = _clip((skin_l - 64.0) / 8.0)
    sat = _clip((skin_c - 20.0) / 6.0)
    if features.lip_lab is not None:
        sat = _clip(0.5 * sat + 0.5 * (float(chroma(features.lip_lab)) - 35.0) / 12.0)
    contrast = (
        _clip(((skin_l - features.eye_l) - 40.0) / 15.0) if features.eye_l is not None else 0.0
    )

    if sign > 0:
        axis = 0.6 * light + 0.4 * sat  # + 봄 / - 가을
        season = Season.SPRING if axis >= 0 else Season.AUTUMN
    else:
        axis = 0.6 * contrast + 0.4 * sat - 0.3 * light  # + 겨울 / - 여름
        season = Season.WINTER if axis >= 0 else Season.SUMMER

    sub_scores = {
        SubTone.LIGHT: light - 0.3 * contrast,
        SubTone.DEEP: -light + 0.3 * contrast,
        SubTone.BRIGHT: sat + 0.3 * contrast,
        SubTone.MUTE: -sat - 0.3 * contrast,
    }
    sub = max(sub_scores, key=lambda key: sub_scores[key])

    warm_strength = min(1.0, abs(warmth) / 0.6)
    confidence = (0.5 * agreement + 0.5 * warm_strength) * (0.7 + 0.3 * min(1.0, abs(axis) / 0.5))
    undertone = SEASON_UNDERTONE[season] if abs(warmth) >= 0.1 else Undertone.NEUTRAL
    return SeasonResult(
        tone_id=tone_id_for(season, sub),
        season=season,
        sub=sub,
        undertone=undertone,
        warmth=round(warmth, 4),
        confidence=round(float(np.clip(confidence, 0.0, 1.0)), 4),
        votes={k: round(v, 4) for k, v in votes.items()},
        axes={
            "lightness": round(light, 4),
            "saturation": round(sat, 4),
            "contrast": round(contrast, 4),
            "season_axis": round(axis, 4),
        },
    )
