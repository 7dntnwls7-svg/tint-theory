"""4계절·16톤 판정(파이프라인 1 ⑥). CatchTone(YBIGTA) 사례처럼 웜/쿨을 여러 지표의 투표로
정하고, 밝기·채도·눈 대비로 계절과 서브톤을 고른 뒤 신뢰도를 낸다. 입력은 수치뿐이다.

웜/쿨 투표(+ = 웜)
  1. 피부 색상각: 노란 기(h↑)면 웜
  2. 피부 b*: 노란 기가 강하면 웜
  3. 피부 a*/b*: 붉은 기가 노란 기보다 강하면 쿨
  4. 입술 색상각: 코랄·오렌지(h↑)면 웜, 핑크·로즈(h↓)면 쿨 (입술 지표가 있을 때)

피부 기준(1~3)과 밝기·채도 기준은 한국인 기준값(`vision.calibration`, AI Hub 028 train 858명,
정면, white balance loops)의 기기별 중앙값이다. 정답 라벨 없이 구한 분포 중앙값이라 "한국인
평균보다 웜/쿨·밝은가"를 뜻하며, 전문가 진단과의 일치는 검증되지 않았다.
점수 스케일은 같은 분포의 사분위 범위(IQR)다: 중앙값에서 IQR만큼 떨어지면 ±1에 닿고,
Q1·Q3 근처는 대략 ±0.5다. 바꾸기 전 경험값의 스케일(b* 5, L* 8, 채도 6)도 IQR(all 기준
5.7, 7.8, 6.1)과 비슷했다.
입술 색상각·입술 채도·눈 대비 기준은 028에 해당 지표가 없어(입술 기준 없음, 눈은 가림 처리)
기존 경험값을 그대로 둔다.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from tint_theory.core.color import chroma, hue_angle
from tint_theory.core.tones import (
    DEFAULT_CALIBRATION_DEVICE,
    SEASON_UNDERTONE,
    Season,
    SubTone,
    Undertone,
    tone_id_for,
)
from tint_theory.vision.calibration import DeviceCalibration, device_calibration

LOW_CONFIDENCE = 0.6

# 028에 기준이 없는 지표의 경험값(보정되지 않음)
LIP_HUE_CENTER, LIP_HUE_SCALE = 22.0, 12.0
LIP_CHROMA_CENTER, LIP_CHROMA_SCALE = 35.0, 12.0
CONTRAST_CENTER, CONTRAST_SCALE = 40.0, 15.0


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
    device: str = DEFAULT_CALIBRATION_DEVICE
    calibration_source: str = ""  # 한국인 기준값 id(data/korean_skin_calibration.json)

    @property
    def low_confidence(self) -> bool:
        return self.confidence < LOW_CONFIDENCE


def _clip(value: float) -> float:
    return float(np.clip(value, -1.0, 1.0))


def _signed_hue(h: float) -> float:
    """0~360 색상각을 (-180, 180]로(핑크 계열 350°가 -10°로 이어지게)."""
    return h - 360.0 if h > 180.0 else h


def warmth_votes(
    features: SeasonFeatures, calibration: DeviceCalibration | None = None
) -> dict[str, float]:
    cal = calibration or device_calibration()
    _, skin_a, skin_b = features.skin_lab
    votes = {
        "skin_hue": _clip(
            (float(hue_angle(features.skin_lab)) - cal.hue_threshold) / cal.iqr("hue")
        ),
        "skin_b": _clip((skin_b - cal.median("skin_b")) / cal.iqr("skin_b")),
        "skin_ab_ratio": _clip(
            (cal.ab_ratio_median - skin_a / max(skin_b, 1e-6)) / cal.ab_ratio_iqr
        ),
    }
    if features.lip_lab is not None:
        lip_h = _signed_hue(float(hue_angle(features.lip_lab)))
        votes["lip_hue"] = _clip((lip_h - LIP_HUE_CENTER) / LIP_HUE_SCALE)
    return votes


def classify_season(
    features: SeasonFeatures, device: str = DEFAULT_CALIBRATION_DEVICE
) -> SeasonResult:
    """device는 사진을 찍은 기기 종류(all·camera·pad·phone). 그 기기의 한국인 기준값으로 판정한다."""
    cal = device_calibration(device)
    votes = warmth_votes(features, cal)
    values = np.array(list(votes.values()))
    warmth = float(values.mean())
    sign = 1.0 if warmth >= 0 else -1.0
    agreement = float(np.mean(np.sign(values) == sign))

    skin_l = features.skin_lab[0]
    skin_c = float(chroma(features.skin_lab))
    light = _clip((skin_l - cal.l_threshold) / cal.iqr("skin_L"))
    sat = _clip((skin_c - cal.median("chroma")) / cal.iqr("chroma"))
    if features.lip_lab is not None:
        lip_sat = (float(chroma(features.lip_lab)) - LIP_CHROMA_CENTER) / LIP_CHROMA_SCALE
        sat = _clip(0.5 * sat + 0.5 * lip_sat)
    contrast = (
        _clip(((skin_l - features.eye_l) - CONTRAST_CENTER) / CONTRAST_SCALE)
        if features.eye_l is not None
        else 0.0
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
        device=cal.device,
        calibration_source=cal.source_id,
    )
