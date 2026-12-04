"""core.color: 변환 왕복, ΔE2000(Sharma 2005 테스트 벡터), ITA."""

from __future__ import annotations

import numpy as np
import pytest

from tint_theory.core.color import (
    chroma,
    delta_e_2000,
    hex_to_lab,
    hex_to_rgb,
    hue_angle,
    ita,
    lab_to_hex,
    lab_to_rgb,
    rgb_to_hex,
    rgb_to_lab,
)

# Sharma, Wu, Dalal (2005) "The CIEDE2000 color-difference formula" 표 1의 일부 쌍
SHARMA_PAIRS = [
    ((50.0, 2.6772, -79.7751), (50.0, 0.0, -82.7485), 2.0425),
    ((50.0, 3.1571, -77.2803), (50.0, 0.0, -82.7485), 2.8615),
    ((50.0, 2.8361, -74.0200), (50.0, 0.0, -82.7485), 3.4412),
    ((50.0, 0.0, 0.0), (50.0, -1.0, 2.0), 2.3669),
    ((50.0, 2.4900, -0.0010), (50.0, -2.4900, 0.0009), 7.1792),
    ((50.0, 2.5, 0.0), (73.0, 25.0, -18.0), 27.1492),
    ((50.0, 2.5, 0.0), (61.0, -5.0, 29.0), 22.8977),
    ((50.0, 2.5, 0.0), (56.0, -27.0, -3.0), 31.9030),
    ((50.0, 2.5, 0.0), (58.0, 24.0, 15.0), 19.4535),
    ((60.2574, -34.0099, 36.2677), (60.4626, -34.1751, 39.4387), 1.2644),
]


@pytest.mark.parametrize(("lab1", "lab2", "expected"), SHARMA_PAIRS)
def test_delta_e_2000_matches_sharma_vectors(lab1, lab2, expected):
    assert delta_e_2000(lab1, lab2) == pytest.approx(expected, abs=1e-4)
    assert delta_e_2000(lab2, lab1) == pytest.approx(expected, abs=1e-4)


def test_delta_e_2000_vectorized():
    a = np.array([p[0] for p in SHARMA_PAIRS])
    b = np.array([p[1] for p in SHARMA_PAIRS])
    expected = np.array([p[2] for p in SHARMA_PAIRS])
    np.testing.assert_allclose(delta_e_2000(a, b), expected, atol=1e-4)


def test_white_and_black_lab():
    assert hex_to_lab("#FFFFFF") == pytest.approx((100.0, 0.0, 0.0), abs=1e-3)
    assert hex_to_lab("#000000") == pytest.approx((0.0, 0.0, 0.0), abs=1e-3)


def test_srgb_lab_round_trip():
    rng = np.random.default_rng(1)
    rgb = rng.integers(0, 256, size=(200, 3)).astype(float)
    np.testing.assert_allclose(lab_to_rgb(rgb_to_lab(rgb)), rgb, atol=1e-6)


def test_hex_helpers():
    assert hex_to_rgb("#C86450") == (200, 100, 80)
    assert rgb_to_hex((200, 100, 80)) == "#C86450"
    assert lab_to_hex(hex_to_lab("#C86450")) == "#C86450"
    with pytest.raises(ValueError):
        hex_to_rgb("#12345")


def test_ita_hue_chroma():
    # b* > 0에서 ITA = arctan((L-50)/b)
    assert ita((60.0, 10.0, 15.0)) == pytest.approx(np.degrees(np.arctan(10 / 15)))
    assert hue_angle((0.0, 0.0, 10.0)) == pytest.approx(90.0)
    assert hue_angle((0.0, 10.0, -0.001)) == pytest.approx(360.0, abs=0.01)
    assert chroma((50.0, 3.0, 4.0)) == pytest.approx(5.0)
