"""색 보정(파이프라인 1 ③): 화이트밸런스.

우선순위
1. 기준 패치: 화면에 함께 찍힌 기준 색(회색 카드 등) 영역의 평균을 기준값에 맞춘다.
2. 배경 gray-world: 얼굴 밖 배경 픽셀이 평균적으로 무채색이라고 가정한다.
   얼굴 픽셀까지 쓰면 피부의 노란/붉은 기(언더톤)가 지워지므로 얼굴은 제외한다.
게인은 과보정을 막기 위해 [0.8, 1.25]로 제한한다.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

GAIN_MIN = 0.8
GAIN_MAX = 1.25


@dataclass
class WhiteBalanceResult:
    image: np.ndarray
    gains: tuple[float, float, float]
    method: str  # reference_patch | background_gray_world | none


def apply_gains(image: np.ndarray, gains: tuple[float, float, float]) -> np.ndarray:
    out = image.astype(np.float64) * np.asarray(gains)
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


def _clamp(gains: np.ndarray) -> tuple[float, float, float]:
    clipped = np.clip(gains, GAIN_MIN, GAIN_MAX)
    return float(clipped[0]), float(clipped[1]), float(clipped[2])


def reference_patch_gains(
    image: np.ndarray,
    patch_box: tuple[int, int, int, int],
    reference_rgb: tuple[float, float, float] | None = None,
) -> tuple[float, float, float]:
    """patch_box=(y0, x0, y1, x1) 영역 평균을 reference_rgb(없으면 같은 밝기의 회색)에 맞춘다."""
    y0, x0, y1, x1 = patch_box
    patch = image[y0:y1, x0:x1].reshape(-1, 3).astype(np.float64)
    if patch.size == 0:
        raise ValueError("기준 패치 영역이 비어 있다.")
    mean = np.maximum(patch.mean(axis=0), 1.0)
    target = (
        np.asarray(reference_rgb, dtype=np.float64) if reference_rgb else np.full(3, mean.mean())
    )
    return _clamp(target / mean)


def background_gray_world_gains(
    image: np.ndarray, background: np.ndarray
) -> tuple[float, float, float]:
    """배경 픽셀 평균을 무채색으로 맞추는 게인. 배경이 너무 적으면 보정하지 않는다."""
    if background.sum() < 0.05 * background.size:
        return 1.0, 1.0, 1.0
    pixels = image[background].astype(np.float64)
    mean = np.maximum(pixels.mean(axis=0), 1.0)
    return _clamp(np.full(3, mean.mean()) / mean)


def correct_white_balance(
    image: np.ndarray,
    *,
    patch_box: tuple[int, int, int, int] | None = None,
    reference_rgb: tuple[float, float, float] | None = None,
    background: np.ndarray | None = None,
) -> WhiteBalanceResult:
    if patch_box is not None:
        gains = reference_patch_gains(image, patch_box, reference_rgb)
        method = "reference_patch"
    elif background is not None:
        gains = background_gray_world_gains(image, background)
        method = "background_gray_world"
    else:
        return WhiteBalanceResult(image, (1.0, 1.0, 1.0), "none")
    return WhiteBalanceResult(apply_gains(image, gains), gains, method)
