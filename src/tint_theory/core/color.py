"""색 공간 변환과 색차 계산.

sRGB(감마) ↔ 선형 RGB ↔ XYZ ↔ CIELAB(D65, 2°) 변환, CIEDE2000 색차,
hex 변환, ITA(개인 유형각), 색상각·채도를 제공한다. 모든 함수는 마지막 축이
3인 numpy 배열을 받아 같은 모양으로 돌려준다(스칼라 튜플도 허용).
"""

from __future__ import annotations

import math
from collections.abc import Sequence

import numpy as np

# D65 기준 백색점(2° 관찰자), Y=1 정규화
D65_WHITE = np.array([0.95047, 1.0, 1.08883])

_RGB_TO_XYZ = np.array(
    [
        [0.4124564, 0.3575761, 0.1804375],
        [0.2126729, 0.7151522, 0.0721750],
        [0.0193339, 0.1191920, 0.9503041],
    ]
)
_XYZ_TO_RGB = np.linalg.inv(_RGB_TO_XYZ)

_EPSILON = 216 / 24389
_KAPPA = 24389 / 27


def _as_array(values: Sequence[float] | np.ndarray) -> np.ndarray:
    return np.asarray(values, dtype=np.float64)


def srgb_to_linear(rgb01: np.ndarray) -> np.ndarray:
    """감마가 적용된 sRGB(0~1)를 선형 RGB로 바꾼다."""
    c = _as_array(rgb01)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(linear: np.ndarray) -> np.ndarray:
    """선형 RGB를 감마가 적용된 sRGB(0~1)로 바꾼다."""
    c = np.clip(_as_array(linear), 0.0, None)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def rgb_to_xyz(rgb255: Sequence[float] | np.ndarray) -> np.ndarray:
    """sRGB(0~255)를 XYZ(Y=1 기준)로 바꾼다."""
    linear = srgb_to_linear(_as_array(rgb255) / 255.0)
    return linear @ _RGB_TO_XYZ.T


def xyz_to_rgb(xyz: Sequence[float] | np.ndarray) -> np.ndarray:
    """XYZ를 sRGB(0~255, 실수, 범위 밖은 잘라냄)로 바꾼다."""
    linear = _as_array(xyz) @ _XYZ_TO_RGB.T
    return np.clip(linear_to_srgb(linear), 0.0, 1.0) * 255.0


def xyz_to_lab(xyz: Sequence[float] | np.ndarray) -> np.ndarray:
    """XYZ를 CIELAB(D65)으로 바꾼다."""
    ratio = _as_array(xyz) / D65_WHITE
    f = np.where(ratio > _EPSILON, np.cbrt(ratio), (_KAPPA * ratio + 16) / 116)
    lightness = 116 * f[..., 1] - 16
    a = 500 * (f[..., 0] - f[..., 1])
    b = 200 * (f[..., 1] - f[..., 2])
    return np.stack([lightness, a, b], axis=-1)


def lab_to_xyz(lab: Sequence[float] | np.ndarray) -> np.ndarray:
    """CIELAB(D65)을 XYZ로 바꾼다."""
    lab = _as_array(lab)
    fy = (lab[..., 0] + 16) / 116
    fx = fy + lab[..., 1] / 500
    fz = fy - lab[..., 2] / 200
    xr = np.where(fx**3 > _EPSILON, fx**3, (116 * fx - 16) / _KAPPA)
    yr = np.where(lab[..., 0] > _KAPPA * _EPSILON, fy**3, lab[..., 0] / _KAPPA)
    zr = np.where(fz**3 > _EPSILON, fz**3, (116 * fz - 16) / _KAPPA)
    return np.stack([xr, yr, zr], axis=-1) * D65_WHITE


def rgb_to_lab(rgb255: Sequence[float] | np.ndarray) -> np.ndarray:
    """sRGB(0~255)를 CIELAB으로 바꾼다."""
    return xyz_to_lab(rgb_to_xyz(rgb255))


def lab_to_rgb(lab: Sequence[float] | np.ndarray) -> np.ndarray:
    """CIELAB을 sRGB(0~255, 실수)로 바꾼다."""
    return xyz_to_rgb(lab_to_xyz(lab))


def hex_to_rgb(hex_code: str) -> tuple[int, int, int]:
    """'#RRGGBB' 또는 'RRGGBB'를 (R, G, B) 정수로 바꾼다."""
    code = hex_code.strip().lstrip("#")
    if len(code) != 6:
        raise ValueError(f"hex 색은 6자리여야 한다: {hex_code!r}")
    return int(code[0:2], 16), int(code[2:4], 16), int(code[4:6], 16)


def rgb_to_hex(rgb255: Sequence[float] | np.ndarray) -> str:
    """(R, G, B) 0~255 값을 '#RRGGBB'로 바꾼다."""
    r, g, b = (int(round(float(v))) for v in np.clip(_as_array(rgb255), 0, 255))
    return f"#{r:02X}{g:02X}{b:02X}"


def hex_to_lab(hex_code: str) -> tuple[float, float, float]:
    """hex 색을 Lab 튜플로 바꾼다."""
    lab = rgb_to_lab(hex_to_rgb(hex_code))
    return float(lab[0]), float(lab[1]), float(lab[2])


def lab_to_hex(lab: Sequence[float]) -> str:
    """Lab 값을 hex 색으로 바꾼다(sRGB 범위 밖은 잘라냄)."""
    return rgb_to_hex(lab_to_rgb(lab))


def chroma(lab: Sequence[float] | np.ndarray) -> np.ndarray | float:
    """채도 C*ab = sqrt(a² + b²)."""
    arr = _as_array(lab)
    out = np.hypot(arr[..., 1], arr[..., 2])
    return float(out) if out.ndim == 0 else out


def hue_angle(lab: Sequence[float] | np.ndarray) -> np.ndarray | float:
    """색상각 h_ab(도, 0~360)."""
    arr = _as_array(lab)
    out = np.degrees(np.arctan2(arr[..., 2], arr[..., 1])) % 360.0
    return float(out) if out.ndim == 0 else out


def ita(lab: Sequence[float] | np.ndarray) -> np.ndarray | float:
    """ITA(Individual Typology Angle, 도) = arctan((L* − 50) / b*) · 180/π.

    b* ≤ 0에서도 정의되도록 atan2를 쓴다(b* > 0이면 원식과 같다).
    """
    arr = _as_array(lab)
    out = np.degrees(np.arctan2(arr[..., 0] - 50.0, arr[..., 2]))
    return float(out) if out.ndim == 0 else out


def lch_to_lab(lightness: float, chroma_value: float, hue_deg: float) -> tuple[float, float, float]:
    """LCh(도)를 Lab 튜플로 바꾼다."""
    rad = math.radians(hue_deg)
    return lightness, chroma_value * math.cos(rad), chroma_value * math.sin(rad)


def delta_e_2000(
    lab1: Sequence[float] | np.ndarray,
    lab2: Sequence[float] | np.ndarray,
    k_l: float = 1.0,
    k_c: float = 1.0,
    k_h: float = 1.0,
) -> np.ndarray | float:
    """CIEDE2000 색차(Sharma, Wu, Dalal 2005 구현 노트를 따른다)."""
    l1, a1, b1 = np.moveaxis(_as_array(lab1), -1, 0)
    l2, a2, b2 = np.moveaxis(_as_array(lab2), -1, 0)

    c1 = np.hypot(a1, b1)
    c2 = np.hypot(a2, b2)
    c_bar = (c1 + c2) / 2
    c_bar7 = c_bar**7
    g = 0.5 * (1 - np.sqrt(c_bar7 / (c_bar7 + 25.0**7)))
    a1p = (1 + g) * a1
    a2p = (1 + g) * a2
    c1p = np.hypot(a1p, b1)
    c2p = np.hypot(a2p, b2)
    h1p = np.degrees(np.arctan2(b1, a1p)) % 360.0
    h2p = np.degrees(np.arctan2(b2, a2p)) % 360.0
    h1p = np.where((a1p == 0) & (b1 == 0), 0.0, h1p)
    h2p = np.where((a2p == 0) & (b2 == 0), 0.0, h2p)

    d_lp = l2 - l1
    d_cp = c2p - c1p
    c_prod = c1p * c2p
    dh = h2p - h1p
    dh = np.where(dh > 180, dh - 360, dh)
    dh = np.where(dh < -180, dh + 360, dh)
    dh = np.where(c_prod == 0, 0.0, dh)
    d_hp = 2 * np.sqrt(c_prod) * np.sin(np.radians(dh / 2))

    l_bar = (l1 + l2) / 2
    cp_bar = (c1p + c2p) / 2
    h_sum = h1p + h2p
    h_bar = np.where(
        np.abs(h1p - h2p) <= 180,
        h_sum / 2,
        np.where(h_sum < 360, (h_sum + 360) / 2, (h_sum - 360) / 2),
    )
    h_bar = np.where(c_prod == 0, h_sum, h_bar)

    t = (
        1
        - 0.17 * np.cos(np.radians(h_bar - 30))
        + 0.24 * np.cos(np.radians(2 * h_bar))
        + 0.32 * np.cos(np.radians(3 * h_bar + 6))
        - 0.20 * np.cos(np.radians(4 * h_bar - 63))
    )
    d_theta = 30 * np.exp(-(((h_bar - 275) / 25) ** 2))
    cp_bar7 = cp_bar**7
    r_c = 2 * np.sqrt(cp_bar7 / (cp_bar7 + 25.0**7))
    s_l = 1 + (0.015 * (l_bar - 50) ** 2) / np.sqrt(20 + (l_bar - 50) ** 2)
    s_c = 1 + 0.045 * cp_bar
    s_h = 1 + 0.015 * cp_bar * t
    r_t = -np.sin(np.radians(2 * d_theta)) * r_c

    term_l = d_lp / (k_l * s_l)
    term_c = d_cp / (k_c * s_c)
    term_h = d_hp / (k_h * s_h)
    out = np.sqrt(term_l**2 + term_c**2 + term_h**2 + r_t * term_c * term_h)
    return float(out) if out.ndim == 0 else out
