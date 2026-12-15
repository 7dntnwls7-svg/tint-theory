"""API 요청 스키마. 모든 모델은 `extra="forbid"`라서 `image` 같은 필드를 끼워 보내면 422로 거부된다.
이미지(바이트·base64·파일) 필드는 어디에도 없다. NaN·Inf는 받지 않고(`allow_inf_nan=False`),
자유 문자열에는 모두 길이 상한을 둔다. Lab은 L 0~100, a·b -128~128로 제한한다.
"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from tint_theory.core.tones import CalibrationDevice

Unit = Field(ge=0.0, le=1.0)

ShortText = Annotated[str, Field(max_length=32)]
Ingredient = Annotated[str, Field(min_length=1, max_length=40)]
LabL = Annotated[float, Field(ge=0.0, le=100.0, allow_inf_nan=False)]
LabAB = Annotated[float, Field(ge=-128.0, le=128.0, allow_inf_nan=False)]
LabValue = tuple[LabL, LabAB, LabAB]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class CameraPersonalColorMetrics(StrictModel):
    """온디바이스 파이프라인(vision.pipeline) 출력과 같은 키."""

    skin_l: float = Field(ge=0, le=100)
    skin_a: float = Field(ge=-128, le=128)
    skin_b: float = Field(ge=-128, le=128)
    skin_ita: float = Field(ge=-90, le=90)
    skin_hue: float = Field(ge=0, le=360)
    skin_chroma: float = Field(ge=0, le=200)
    warmth: float = Field(ge=-1, le=1)
    shine: float = Unit
    redness: float = Unit
    pigmentation: float = Unit
    quality_score: float = Unit
    tone_id: str = Field(max_length=32)
    confidence: float = Unit
    lip_l: float | None = Field(default=None, ge=0, le=100)
    lip_a: float | None = Field(default=None, ge=-128, le=128)
    lip_b: float | None = Field(default=None, ge=-128, le=128)
    lip_gloss: float | None = Field(default=None, ge=0, le=1)
    eye_l: float | None = Field(default=None, ge=0, le=100)
    contrast: float | None = Field(default=None, ge=-100, le=100)
    # 온디바이스 판정에 쓴 한국인 기준값의 촬영 기기 구분(생략하면 저장하지 않는다)
    device: CalibrationDevice | None = None


class SkinMetrics(StrictModel):
    shine: float = Unit
    redness: float = Unit
    pigmentation: float = Unit
    quality_score: float | None = Field(default=None, ge=0, le=1)


class SelfDiagnosisAnswers(StrictModel):
    vein: Literal["blue", "purple", "green", "mixed"]
    accessory: Literal["silver", "gold", "both"]
    skin_brightness: Literal["light", "medium", "deep"]
    lip_color: Literal[
        "coral_peach",
        "rose_pink",
        "nude_beige",
        "brick_brown",
        "red_berry",
        "fuchsia_plum",
        "none",
    ]


SkinFrequency = Literal["never", "sometimes", "often", "always"]


class SkinSelfAnswers(StrictModel):
    """피부 질문형 진단(Figma 10-1~10-2c) 답. 바우만 4축을 모두 정한다."""

    oil: Literal["very_tight", "slightly_tight", "t_zone_shiny", "all_shiny"]
    sting: SkinFrequency  # 새 화장품을 쓰면 따갑거나 붉어진다
    breakout: SkinFrequency  # 뾰루지·트러블이 쉽게 생긴다
    flush: SkinFrequency  # 더위·추위에 얼굴이 쉽게 달아오른다
    pigment_marks: Literal["months", "one_two_months", "few_weeks", "rarely"]
    wrinkle_marks: Literal["stays", "after_sleep", "fades_fast", "rarely"]


class SkinModelScores(StrictModel):
    """기기 안 엔진(파인튜닝 ResNet18, `/ondevice/skin`)이 사진으로 낸 바우만 4축 확률.

    축마다 앞 글자(O·S·P·W) 쪽 확률이다. 사진은 받지 않고 숫자만 받는다. 모델 추정값이며 측정값이 아니다.
    """

    oily: float = Unit
    sensitive: float = Unit
    pigmented: float = Unit
    wrinkled: float = Unit
    source: Literal["resnet18_skin4_kr"]


BodyType = Literal["straight", "wave", "natural"]


class BodySelfAnswers(StrictModel):
    """체형 질문형 진단(Figma 15-1~15-1e). 각 답은 그 선택지가 가리키는 체형이다."""

    wrist: BodyType  # 손목과 손
    collarbone: BodyType  # 쇄골과 어깨
    flesh: BodyType  # 살의 질감
    waist: BodyType  # 허리선과 무게중심
    style: BodyType  # '잘 어울린다'는 말을 들었던 옷


class BodyManualChoice(StrictModel):
    """체형 직접 선택(Figma 15-0b)."""

    body_type: BodyType


_METRIC_MODELS: dict[tuple[str, str], type[StrictModel]] = {
    ("personal_color", "camera"): CameraPersonalColorMetrics,
    ("personal_color", "self"): SelfDiagnosisAnswers,
    ("skin", "camera"): SkinMetrics,
    ("skin", "self"): SkinSelfAnswers,
    ("skin", "model"): SkinModelScores,
    ("body", "self"): BodySelfAnswers,
    ("body", "manual"): BodyManualChoice,
}


class DiagnosisRequest(StrictModel):
    """`metrics`는 수치(셀프 진단이면 4문항 답)만. 조합별 스키마로 다시 검증한다."""

    type: Literal["personal_color", "skin", "body"]
    method: Literal["camera", "self", "manual", "model"]
    metrics: dict[ShortText, float | ShortText | None] = Field(max_length=40)
    consent: bool = Field(description="진단 결과 저장 동의. false면 저장하지 않는다.")

    @model_validator(mode="after")
    def _check_metrics(self) -> DiagnosisRequest:
        model = _METRIC_MODELS.get((self.type, self.method))
        if model is None:
            raise ValueError(f"지원하지 않는 조합: type={self.type}, method={self.method}")
        try:
            validated = model.model_validate(self.metrics)
        except ValidationError as exc:
            problems = "; ".join(
                f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors()
            )
            raise ValueError(f"metrics 검증 실패 — {problems}") from None
        self.metrics = validated.model_dump(exclude_none=True)
        return self


class PreferencesUpdate(StrictModel):
    caution_ingredients: list[Ingredient] | None = Field(default=None, max_length=50)
    body_type: BodyType | None = None


class FeedbackRequest(StrictModel):
    shade_id: str = Field(max_length=32)
    action: Literal["like", "purchase", "dislike"]


class ScanRequest(StrictModel):
    """image 모드도 클라이언트가 만든 텍스트(OCR)·색(Lab/hex)만 받는다."""

    mode: Literal["barcode", "text", "color"]
    gtin: str | None = Field(default=None, pattern=r"^\d{8,14}$")
    text: str | None = Field(default=None, max_length=500)
    lab: LabValue | None = None
    hex: str | None = Field(default=None, pattern=r"^#?[0-9A-Fa-f]{6}$")
    add_to_pouch: bool = False


class ShadeConversionRequest(StrictModel):
    source_shade_id: str | None = Field(default=None, max_length=32)
    lab: LabValue | None = None
    hex: str | None = Field(default=None, pattern=r"^#?[0-9A-Fa-f]{6}$")
    target_product_id: str | None = Field(default=None, max_length=32)
    target_brand: str | None = Field(default=None, max_length=64)
    category: Literal["lip", "blusher", "eyeshadow"] | None = None
    limit: int = Field(default=3, ge=1, le=20)


class BenefitItem(StrictModel):
    product_id: str = Field(max_length=32)
    quantity: int = Field(default=1, ge=1, le=99)


class BenefitRequest(StrictModel):
    items: list[BenefitItem] = Field(min_length=1, max_length=50)
    coupon_code: str | None = Field(default=None, max_length=32)
    card_id: str | None = Field(default=None, max_length=32)


MoodFactor = Literal["일·학업", "연애", "가족", "친구", "건강", "날씨", "수면", "돈", "자기관리"]


class MoodLogRequest(StrictModel):
    mood: Literal["lovely", "fresh", "calm", "chic", "confident"] | None = Field(
        default=None, description="생략하면 level·emotions로 서버가 정한다(level 필요)."
    )
    level: int | None = Field(default=None, ge=1, le=5, description="기분 5단계(1 아주 불쾌함~5).")
    emotions: list[Annotated[str, Field(min_length=1, max_length=20)]] = Field(
        default_factory=list, max_length=10, description="감정 단어(직접 입력 포함)."
    )
    factors: list[MoodFactor] = Field(default_factory=list, max_length=9)
    shade_id: str | None = Field(default=None, max_length=32)
    note: str | None = Field(default=None, max_length=200)
    consent: bool = Field(description="무드 기록 저장 동의. false면 저장하지 않는다.")
