"""테스트용 합성 얼굴 이미지(numpy만 사용). 실제 사람 사진을 쓰지 않는다."""

from __future__ import annotations

import numpy as np

WARM_SKIN = (228, 186, 150)
COOL_SKIN = (236, 200, 198)
CORAL_LIP = (214, 104, 82)
ROSE_LIP = (190, 86, 112)
BACKGROUND = (150, 150, 150)
EYE = (55, 42, 38)


def _ellipse(h: int, w: int, cy: float, cx: float, ry: float, rx: float) -> np.ndarray:
    yy, xx = np.mgrid[0:h, 0:w]
    return ((yy - cy) / ry) ** 2 + ((xx - cx) / rx) ** 2 <= 1.0


def make_face(
    skin=WARM_SKIN,
    lip=CORAL_LIP,
    background=BACKGROUND,
    size: int = 240,
    noise: float = 3.0,
    seed: int = 0,
) -> np.ndarray:
    """회색 배경 위 피부색 타원 + 두 눈 + 입술 타원. 약한 잡음으로 질감을 준다."""
    h = w = size
    img = np.zeros((h, w, 3), dtype=np.float64)
    img[:] = background
    face = _ellipse(h, w, h * 0.5, w * 0.5, h * 0.36, w * 0.27)
    img[face] = skin
    for cx in (w * 0.40, w * 0.60):
        img[_ellipse(h, w, h * 0.42, cx, h * 0.025, w * 0.04)] = EYE
    img[_ellipse(h, w, h * 0.70, w * 0.5, h * 0.035, w * 0.09)] = lip
    rng = np.random.default_rng(seed)
    img += rng.normal(0, noise, img.shape)
    return np.clip(np.round(img), 0, 255).astype(np.uint8)
