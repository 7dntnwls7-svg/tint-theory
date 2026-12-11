"""셀카 참고 결과(Figma 00-9r): 모델 추정 피부 Lab → 웜/쿨 참고값.

셀카는 **선택 보조 지표**다. 최종 톤(계절·16톤)은 질문 진단(POST /diagnoses self)이 정하고, 여기서는
웜/쿨 방향·확신도 구간·질문 결과와 같은 방향인지만 낸다. 계절은 결과에 넣지 않는다(Figma: "계절은 질문 결과로").

입력 Lab은 파인튜닝 ResNet18의 **추정값**(`vision.skintone_model`, lab_source="resnet18_kr_estimate")이고,
판정 기준은 같은 측정 방식(BiSeNet + white balance loops)으로 구한 한국인 기준값(`vision.calibration`)이다.
모델을 못 쓰거나 얼굴을 못 찾으면 휴리스틱 측정으로 대신 판정하지 않는다(호출부가 실패로 처리).
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Literal

from tint_theory.core.tones import DEFAULT_CALIBRATION_DEVICE, Undertone
from tint_theory.vision.season import LOW_CONFIDENCE, SeasonFeatures, classify_season
from tint_theory.vision.skintone_model import MODEL_LAB_SOURCE

# 확신도 구간. 낮음은 계절 판정과 같은 LOW_CONFIDENCE(0.6) 미만이다.
# 높음 기준 0.8은 LOW_CONFIDENCE와 최댓값 1.0의 중간으로 정한 설계 추정치이며, 정답 라벨로 검증하지 않았다.
HIGH_CONFIDENCE = 0.8

# 밝기 구간. season.classify_season의 lightness 축은 한국인 기준값 중앙값에서 IQR만큼 떨어지면 ±1이고
# 사분위(Q1·Q3) 근처가 대략 ±0.5이므로, ±0.5를 넘으면 "평균보다 밝음/어두움"으로 본다.
LIGHTNESS_BAND = 0.5

ConfidenceLevel = Literal["high", "medium", "low"]
Direction = Literal["same", "different", "unclear"]
Lightness = Literal["brighter", "average", "deeper"]


@dataclass(frozen=True)
class SelfieReference:
    undertone: str  # warm·cool·neutral(|warmth| < 0.1)
    warmth: float  # -1(쿨) ~ +1(웜)
    confidence: float
    confidence_level: ConfidenceLevel
    lightness: Lightness  # 한국인 기준값 대비 피부 밝기
    question_undertone: str | None  # 질문 진단 결과의 웜/쿨(없으면 None)
    direction: Direction | None  # 질문 결과와 같은/다른 방향(질문 결과가 없으면 None)
    device: str  # 기준값을 고른 기기 종류
    skin_lab: tuple[float, float, float]  # 모델 추정 Lab(실측 아님)
    lab_source: str
    calibration_source: str

    def to_dict(self) -> dict:
        return asdict(self)


def confidence_level(confidence: float) -> ConfidenceLevel:
    if confidence < LOW_CONFIDENCE:
        return "low"
    return "high" if confidence >= HIGH_CONFIDENCE else "medium"


def _direction(selfie: str, question: str | None) -> Direction | None:
    if question is None:
        return None
    if Undertone.NEUTRAL in (selfie, question):
        return "unclear"  # 어느 한쪽이 중립이면 같다/다르다고 말하지 않는다
    return "same" if selfie == question else "different"


def _lightness(axis: float) -> Lightness:
    if axis >= LIGHTNESS_BAND:
        return "brighter"
    return "deeper" if axis <= -LIGHTNESS_BAND else "average"


def selfie_reference(
    lab: tuple[float, float, float],
    device: str = DEFAULT_CALIBRATION_DEVICE,
    question_undertone: str | None = None,
    lab_source: str = MODEL_LAB_SOURCE,
) -> SelfieReference:
    """모델 추정 피부 Lab과 촬영 기기 → 셀카 참고 결과. question_undertone은 질문 진단의 warm·cool."""
    if question_undertone is not None and question_undertone not in tuple(Undertone):
        raise ValueError(
            f"question_undertone은 {tuple(Undertone)} 중 하나여야 한다: {question_undertone!r}"
        )
    # 입술·눈 지표 없이 피부 Lab만으로 판정한다(셀카 모델은 피부 Lab만 추정).
    season = classify_season(SeasonFeatures(skin_lab=lab), device)
    undertone = str(season.undertone)
    return SelfieReference(
        undertone=undertone,
        warmth=season.warmth,
        confidence=season.confidence,
        confidence_level=confidence_level(season.confidence),
        lightness=_lightness(season.axes["lightness"]),
        question_undertone=question_undertone,
        direction=_direction(undertone, question_undertone),
        device=season.device,
        skin_lab=(round(lab[0], 2), round(lab[1], 2), round(lab[2], 2)),
        lab_source=lab_source,
        calibration_source=season.calibration_source,
    )
