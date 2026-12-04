"""립 리컬러(직접 구현). face-makeup.PyTorch처럼 '입술 마스크 영역만 색을 바꾼다'는 방식을 따르되,
HSV 치환 대신 Lab 공간에서 a*·b*를 목표 색으로 옮기고 L*은 질감(명암 변화)을 남긴 채
평균만 이동한다. 마스크 경계는 박스 블러로 부드럽게 섞는다.
"""

from __future__ import annotations

import numpy as np

from tint_theory.core.color import lab_to_rgb, rgb_to_lab
from tint_theory.tryon.base import TryOnError
from tint_theory.vision.parsing import FaceParser, HeuristicFaceParser


def box_blur(mask: np.ndarray, radius: int) -> np.ndarray:
    """적분 영상으로 구현한 (2r+1)² 박스 블러. 0~1 float를 돌려준다."""
    m = mask.astype(np.float64)
    if radius <= 0:
        return m
    k = 2 * radius + 1
    padded = np.pad(m, radius, mode="edge")
    integral = np.pad(padded.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    total = integral[k:, k:] - integral[:-k, k:] - integral[k:, :-k] + integral[:-k, :-k]
    return total / (k * k)


def recolor_lips(
    image: np.ndarray,
    lip_mask: np.ndarray,
    shade_lab: tuple[float, float, float],
    intensity: float = 0.8,
    feather: int = 2,
) -> np.ndarray:
    """입술 영역을 shade_lab 쪽으로 intensity(0~1)만큼 옮긴다. 입술 밖 픽셀은 그대로 둔다."""
    if not lip_mask.any():
        raise TryOnError("입술 영역이 비어 있어 발색할 수 없다.")
    intensity = float(np.clip(intensity, 0.0, 1.0))
    lab = rgb_to_lab(image)
    target = np.asarray(shade_lab, dtype=np.float64)
    lip_l_mean = float(lab[..., 0][lip_mask].mean())

    recolored = lab.copy()
    recolored[..., 0] = lab[..., 0] + (target[0] - lip_l_mean)  # 명암 질감 유지
    recolored[..., 1] = target[1]
    recolored[..., 2] = target[2]

    alpha = box_blur(lip_mask, feather) * intensity
    mixed = lab * (1 - alpha[..., None]) + recolored * alpha[..., None]
    out = np.clip(np.round(lab_to_rgb(mixed)), 0, 255).astype(np.uint8)
    untouched = alpha <= 0
    out[untouched] = image[untouched]
    return out


class LipRecolorEngine:
    """파서로 입술을 찾고 `recolor_lips`로 색을 입히는 기본 VTO 엔진."""

    name = "lip_recolor"

    def __init__(self, parser: FaceParser | None = None, intensity: float = 0.8) -> None:
        self.parser = parser or HeuristicFaceParser()
        self.intensity = intensity

    def apply(
        self,
        source: np.ndarray,
        *,
        shade_lab: tuple[float, float, float] | None = None,
        reference: np.ndarray | None = None,
    ) -> np.ndarray:
        if shade_lab is None:
            raise ValueError("lip_recolor 엔진에는 shade_lab이 필요하다.")
        parsing = self.parser.parse(source)
        if not parsing.face_found:
            raise TryOnError("얼굴을 찾지 못했다.")
        return recolor_lips(source, parsing.lips, shade_lab, self.intensity)
