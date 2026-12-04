"""촬영 품질 체크(파이프라인 1 ①): 조명·거리·정면·흔들림 → 재촬영 사유."""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from tint_theory.vision.parsing import FaceParsing, to_ycrcb

MIN_BRIGHTNESS = 70.0
MAX_BRIGHTNESS = 215.0
MAX_SIDE_IMBALANCE = 30.0
MIN_SHARPNESS = 40.0  # 512px 축소 기준 경험값(실사진 보정 전)
MIN_FACE_FRACTION = 0.05
MAX_FACE_FRACTION = 0.85
MIN_SYMMETRY = 0.75


@dataclass
class QualityReport:
    ok: bool
    reasons: list[str] = field(default_factory=list)
    scores: dict[str, float] = field(default_factory=dict)

    @property
    def quality_score(self) -> float:
        return max(0.0, 1.0 - 0.2 * len(self.reasons))


def laplacian_variance(gray: np.ndarray) -> float:
    """4-이웃 라플라시안 분산. 값이 작을수록 흐리다(흔들림)."""
    g = gray.astype(np.float64)
    lap = -4 * g[1:-1, 1:-1] + g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:]
    return float(lap.var()) if lap.size else 0.0


def assess_quality(image: np.ndarray, parsing: FaceParsing) -> QualityReport:
    """품질 지표를 계산하고 기준을 벗어나면 재촬영 사유를 적는다."""
    luma, _, _ = to_ycrcb(image)
    if not parsing.face_found or parsing.face_box is None:
        return QualityReport(
            False, ["얼굴을 찾지 못했어요. 얼굴이 화면 가운데 오도록 다시 찍어 주세요."]
        )

    reasons: list[str] = []
    y0, x0, y1, x1 = parsing.face_box
    face_luma = luma[parsing.face]
    brightness = float(face_luma.mean())
    if brightness < MIN_BRIGHTNESS:
        reasons.append("조명이 어두워요. 밝은 곳에서 다시 찍어 주세요.")
    elif brightness > MAX_BRIGHTNESS:
        reasons.append("빛이 너무 강해요. 직사광을 피해 다시 찍어 주세요.")

    mid = (x0 + x1) // 2
    left, right = parsing.face.copy(), parsing.face.copy()
    left[:, mid:] = False
    right[:, :mid] = False
    imbalance = (
        abs(float(luma[left].mean()) - float(luma[right].mean()))
        if left.any() and right.any()
        else 0.0
    )
    if imbalance > MAX_SIDE_IMBALANCE:
        reasons.append("조명이 한쪽으로 치우쳤어요. 정면에서 빛을 받아 주세요.")

    sharpness = laplacian_variance(luma[y0:y1, x0:x1])
    if sharpness < MIN_SHARPNESS:
        reasons.append("사진이 흔들렸어요. 기기를 고정하고 다시 찍어 주세요.")

    face_fraction = (y1 - y0) * (x1 - x0) / float(image.shape[0] * image.shape[1])
    if face_fraction < MIN_FACE_FRACTION:
        reasons.append("얼굴이 너무 멀어요. 가이드 안에 얼굴을 맞춰 주세요.")
    elif face_fraction > MAX_FACE_FRACTION:
        reasons.append("얼굴이 너무 가까워요. 조금 떨어져서 찍어 주세요.")

    skin_left = float((parsing.skin & left).sum())
    skin_right = float((parsing.skin & right).sum())
    symmetry = min(skin_left, skin_right) / max(skin_left, skin_right, 1.0)
    if symmetry < MIN_SYMMETRY:
        reasons.append("얼굴이 옆을 보고 있어요. 정면을 봐 주세요.")

    return QualityReport(
        ok=not reasons,
        reasons=reasons,
        scores={
            "brightness": round(brightness, 2),
            "side_imbalance": round(imbalance, 2),
            "sharpness": round(sharpness, 2),
            "face_fraction": round(face_fraction, 4),
            "symmetry": round(symmetry, 4),
        },
    )
