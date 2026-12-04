"""가상 발색 엔진 공통 프로토콜."""

from __future__ import annotations

from typing import Protocol

import numpy as np

from tint_theory.core.errors import EngineUnavailable

__all__ = ["EngineUnavailable", "TryOnEngine", "TryOnError"]


class TryOnError(RuntimeError):
    """엔진은 있으나 실행이 실패했을 때."""


class TryOnEngine(Protocol):
    """얼굴 이미지에 립 색(또는 참조 메이크업)을 입힌 새 이미지를 돌려준다.

    - shade_lab: 입힐 립 색(Lab). 색 치환 엔진(recolor)이 쓴다.
    - reference: 참조 메이크업 얼굴 이미지. GAN 기반 메이크업 전이 엔진이 쓴다.
    입력·출력 모두 RGB uint8 H×W×3이며, 엔진은 이미지를 영구 저장하지 않는다.
    """

    name: str

    def apply(
        self,
        source: np.ndarray,
        *,
        shade_lab: tuple[float, float, float] | None = None,
        reference: np.ndarray | None = None,
    ) -> np.ndarray:
        """발색 결과 이미지를 돌려준다."""
        ...
