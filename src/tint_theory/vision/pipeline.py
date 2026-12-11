"""파이프라인 1 카메라 진단(온디바이스): 품질 체크 → 분할 → 색 보정 → 재분할 → 지표 추출 →
분류·신뢰도 → 서버로 보낼 **수치 payload**.

이 모듈은 이미지를 저장하거나 전송하지 않는다. 결과의 `metrics`에는 숫자와 톤 id, 판정에 쓴
기기 기준(`device`)만 들어가며, `to_api_payload()`가 `POST /diagnoses` 본문을 만든다.

`skin_model`(선택, `vision.skintone_model.KoreanSkinToneModel`)을 주면 계절 판정에 모델 추정 피부 Lab을
쓴다. 기본은 이 파이프라인이 사진에서 잰 피부 Lab이다. 모델을 써도 `metrics`의 skin_* 값은 파이프라인
측정값 그대로 두고, 모델 추정값은 `PipelineResult.skin_model`에만 출처와 함께 남긴다.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

import numpy as np

from tint_theory.core.color import rgb_to_lab
from tint_theory.core.tones import DEFAULT_CALIBRATION_DEVICE
from tint_theory.vision.lip_color import extract_lip_color, eye_lightness
from tint_theory.vision.parsing import FaceParser, HeuristicFaceParser
from tint_theory.vision.quality import QualityReport, assess_quality
from tint_theory.vision.season import SeasonFeatures, SeasonResult, classify_season
from tint_theory.vision.skin_tone import extract_skin_tone, skin_surface_metrics
from tint_theory.vision.skintone_model import KoreanSkinToneModel, SkinToneModelEstimate
from tint_theory.vision.white_balance import correct_white_balance

MAX_SIDE = 512


@dataclass
class PipelineResult:
    ok: bool
    quality: QualityReport
    metrics: dict[str, float | str] = field(default_factory=dict)
    season: SeasonResult | None = None
    white_balance: str = "none"
    skin_model: SkinToneModelEstimate | None = None  # 계절 판정에 쓴 모델 추정 Lab(쓴 경우만)

    def to_api_payload(self, diagnosis_type: str = "personal_color") -> dict[str, Any]:
        """서버 `POST /diagnoses` 본문. 이미지 없이 수치만 담는다."""
        if not self.ok:
            raise ValueError("품질 체크를 통과하지 못해 보낼 지표가 없다(재촬영 필요).")
        if diagnosis_type == "skin":
            keys = ("shine", "redness", "pigmentation", "quality_score")
            return {
                "type": "skin",
                "method": "camera",
                "metrics": {k: self.metrics[k] for k in keys},
            }
        return {"type": "personal_color", "method": "camera", "metrics": dict(self.metrics)}


def downscale(image: np.ndarray, max_side: int = MAX_SIDE) -> np.ndarray:
    """긴 변이 max_side를 넘으면 정수 간격으로 줄인다(속도용, 색은 바꾸지 않음)."""
    step = math.ceil(max(image.shape[:2]) / max_side)
    return image[::step, ::step] if step > 1 else image


def run_camera_diagnosis(
    image: np.ndarray,
    *,
    parser: FaceParser | None = None,
    patch_box: tuple[int, int, int, int] | None = None,
    reference_rgb: tuple[float, float, float] | None = None,
    device: str = DEFAULT_CALIBRATION_DEVICE,
    skin_model: KoreanSkinToneModel | None = None,
) -> PipelineResult:
    """RGB uint8 H×W×3 이미지를 받아 진단 지표를 낸다.

    patch_box를 주면 그 영역(기준 패치)으로, 없으면 얼굴 밖 배경으로 화이트밸런스를 맞춘다.
    patch_box 좌표는 축소 전 원본 기준이다. device는 촬영 기기 종류(all·camera·pad·phone)로,
    그 기기의 한국인 기준값으로 계절을 판정한다.
    """
    if image.ndim != 3 or image.shape[2] != 3:
        raise ValueError("RGB 3채널 이미지가 필요하다.")
    original_h = image.shape[0]
    image = downscale(np.asarray(image, dtype=np.uint8))
    parser = parser or HeuristicFaceParser()

    # ① 품질 체크 (② 검출·랜드마크는 파서의 얼굴 상자로 대신한다)
    first = parser.parse(image)
    quality = assess_quality(image, first)
    if not quality.ok:
        return PipelineResult(ok=False, quality=quality)

    # ③ 색 보정
    if patch_box is not None:
        scale = image.shape[0] / original_h
        patch_box = tuple(int(v * scale) for v in patch_box)  # type: ignore[assignment]
    wb = correct_white_balance(
        image, patch_box=patch_box, reference_rgb=reference_rgb, background=~first.face
    )

    # ④ 영역 분할(보정 후 다시)
    parsing = parser.parse(wb.image)
    if not parsing.face_found:
        parsing = first
    lab_image = rgb_to_lab(wb.image)

    # ⑤ 지표 추출
    skin = extract_skin_tone(lab_image, parsing.skin)
    lip = extract_lip_color(lab_image, parsing.lips)
    eye_l = eye_lightness(lab_image, parsing.eyes)
    surface = skin_surface_metrics(lab_image, parsing, skin.lab)

    # ⑥ 분류·신뢰도. 모델은 학습 때와 같은 보정(loops)을 스스로 걸므로 보정 전 사진을 넘긴다.
    estimate = skin_model.estimate(image, device) if skin_model is not None else None
    season = classify_season(
        SeasonFeatures(
            skin_lab=estimate.lab if estimate else skin.lab,
            lip_lab=lip.lab if lip else None,
            eye_l=eye_l,
        ),
        device,
    )

    metrics: dict[str, float | str] = {
        "skin_l": round(skin.lab[0], 3),
        "skin_a": round(skin.lab[1], 3),
        "skin_b": round(skin.lab[2], 3),
        "skin_ita": round(skin.ita, 3),
        "skin_hue": round(skin.hue, 3),
        "skin_chroma": round(skin.chroma, 3),
        "warmth": season.warmth,
        "shine": round(surface.shine, 4),
        "redness": round(surface.redness, 4),
        "pigmentation": round(surface.pigmentation, 4),
        "quality_score": round(quality.quality_score, 4),
        "tone_id": season.tone_id,
        "confidence": season.confidence,
        "device": season.device,
    }
    if lip is not None:
        metrics.update(
            {
                "lip_l": round(lip.lab[0], 3),
                "lip_a": round(lip.lab[1], 3),
                "lip_b": round(lip.lab[2], 3),
            }
        )
        metrics["lip_gloss"] = round(lip.gloss, 4)
    if eye_l is not None:
        metrics["eye_l"] = round(eye_l, 3)
        metrics["contrast"] = round(skin.lab[0] - eye_l, 3)
    # ⑦ Beauty ID 저장은 서버가 이 수치만 받아 수행한다.
    return PipelineResult(
        ok=True,
        quality=quality,
        metrics=metrics,
        season=season,
        white_balance=wb.method,
        skin_model=estimate,
    )
