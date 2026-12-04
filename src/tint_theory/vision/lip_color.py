"""입술 색 추출(파이프라인 1 ⑤): 입술 마스크의 Lab 중앙값(하이라이트 제외)과 광택 비율."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from tint_theory.core.color import chroma, hue_angle, lab_to_hex

MIN_LIP_PIXELS = 30


@dataclass
class LipColorResult:
    lab: tuple[float, float, float]
    hex: str
    hue: float
    chroma: float
    gloss: float  # 입술 픽셀 중 하이라이트(상위 밝기) 비율 0~1


def extract_lip_color(lab_image: np.ndarray, lip_mask: np.ndarray) -> LipColorResult | None:
    """입술 픽셀이 너무 적으면 None(입술 지표 없이 진행)."""
    pixels = lab_image[lip_mask].reshape(-1, 3)
    if len(pixels) < MIN_LIP_PIXELS:
        return None
    l_values = pixels[:, 0]
    median_l = float(np.median(l_values))
    highlight = l_values > median_l + 15
    body = pixels[~highlight] if (~highlight).sum() >= MIN_LIP_PIXELS else pixels
    med = np.median(body, axis=0)
    lab = (float(med[0]), float(med[1]), float(med[2]))
    return LipColorResult(
        lab=lab,
        hex=lab_to_hex(lab),
        hue=float(hue_angle(lab)),
        chroma=float(chroma(lab)),
        gloss=float(highlight.mean()),
    )


def eye_lightness(lab_image: np.ndarray, eye_mask: np.ndarray) -> float | None:
    """눈(홍채·동공) 밝기 L* 중앙값. 눈 픽셀이 없으면 None."""
    values = lab_image[..., 0][eye_mask]
    if values.size < 5:
        return None
    return float(np.median(values))
