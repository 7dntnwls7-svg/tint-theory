"""한국인 기준값(AI Hub 028 한국인 피부상태 측정 데이터) 조회.

`data/korean_skin_calibration.json`에서 기기(all·camera·pad·phone)별 피부 Lab 분포의 분위수와
웜/쿨(색상각)·밝기(L*) 기준을 읽는다. 기준은 정답 라벨 없이 구한 **한국인 분포 중앙값**이라
"한국인 평균보다 웜/쿨·밝은가"를 뜻할 뿐 전문가 진단과의 일치는 검증되지 않았다.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from tint_theory.core.tones import CALIBRATION_DEVICES, DEFAULT_CALIBRATION_DEVICE

CALIBRATION_PATH = Path(__file__).resolve().parents[3] / "data" / "korean_skin_calibration.json"


@dataclass(frozen=True)
class DeviceCalibration:
    """기기 하나의 한국인 기준값. quantiles는 {지표: {"0.05"…"0.95": 값}}."""

    device: str
    source_id: str
    hue_threshold: float
    l_threshold: float
    quantiles: dict[str, dict[str, float]]
    n_images: int
    n_subjects: int

    def median(self, key: str) -> float:
        return float(self.quantiles[key]["0.5"])

    def iqr(self, key: str) -> float:
        """사분위 범위(Q3 − Q1). 투표 점수의 스케일로 쓴다."""
        return float(self.quantiles[key]["0.75"] - self.quantiles[key]["0.25"])

    @property
    def ab_ratio_median(self) -> float:
        """a*/b* 기준: a* 중앙값 / b* 중앙값(all 0.622).

        a*/b* 자체의 중앙값은 cot(색상각 중앙값)(all 0.574)이라 그 값을 쓰면 이 투표가 색상각 투표와
        부호가 항상 같아진다. 중앙값의 비는 색상각 약 58°에 해당해 두 투표가 경계 근처에서 갈린다.
        """
        return self.median("skin_a") / self.median("skin_b")

    @property
    def ab_ratio_iqr(self) -> float:
        """a*/b* 비의 사분위 범위.

        a*/b* = cot(색상각)이고 단조 변환은 분위수를 보존하므로 색상각 Q1·Q3에서 바로 구한다
        (a*·b* 각각의 분위수로는 비의 분위수를 알 수 없다).
        """
        q1, q3 = self.quantiles["hue"]["0.25"], self.quantiles["hue"]["0.75"]
        return 1.0 / math.tan(math.radians(q1)) - 1.0 / math.tan(math.radians(q3))


@lru_cache(maxsize=4)
def load_calibration(path: str | None = None) -> dict[str, Any]:
    """기준값 JSON 전체를 읽는다(경로별 캐시)."""
    with open(path or CALIBRATION_PATH, encoding="utf-8") as f:
        return json.load(f)


def device_calibration(
    device: str = DEFAULT_CALIBRATION_DEVICE, path: str | None = None
) -> DeviceCalibration:
    """기기별 기준값. 모르는 기기 이름은 조용히 all로 바꾸지 않고 ValueError로 알린다."""
    if device not in CALIBRATION_DEVICES:
        raise ValueError(f"기기는 {CALIBRATION_DEVICES} 중 하나여야 한다: {device!r}")
    data = load_calibration(path)
    entry = data["by_device"][device]
    return DeviceCalibration(
        device=device,
        source_id=data["id"],
        hue_threshold=float(entry["hue_threshold"]),
        l_threshold=float(entry["L_threshold"]),
        quantiles=entry["quantiles"],
        n_images=int(entry["n_images"]),
        n_subjects=int(entry["n_subjects"]),
    )
