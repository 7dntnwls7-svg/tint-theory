"""Shade Conversion: 호수·쉐이드 매핑.

1. 쉐이드 변환: 어떤 쉐이드(또는 Lab·hex)와 가장 가까운 다른 상품의 쉐이드를 ΔE2000으로 찾는다.
   카탈로그 Lab이 키워드 추정치이므로 결과에도 lab_source를 그대로 붙인다.
2. 베이스 호수 추정: 피부 L*을 국내 파운데이션 호수 구간(13~27호)에 대응시킨 규칙.
   제조사마다 호수 기준이 달라 '추정'으로 표기한다.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

from tint_theory.core.color import delta_e_2000, hex_to_lab
from tint_theory.repositories.memory import CatalogRepository
from tint_theory.services.errors import InvalidInputError, NotFoundError

BASE_HOSU_SOURCE = "lstar_rule_estimate"
# (최소 L*, 호수) — 밝은 쪽부터
_HOSU_BANDS: tuple[tuple[float, str], ...] = (
    (72.0, "13호"),
    (69.0, "17호"),
    (66.0, "19호"),
    (63.0, "21호"),
    (60.0, "23호"),
    (57.0, "25호"),
)


def validate_lab(lab: tuple[float, float, float]) -> tuple[float, float, float]:
    """유한한 값이고 L 0~100, a·b -128~128 범위인지 확인한다(API 스키마와 같은 규칙)."""
    if len(lab) != 3 or not all(math.isfinite(float(v)) for v in lab):
        raise InvalidInputError("lab은 유한한 숫자 3개여야 합니다.")
    lightness, a, b = (float(v) for v in lab)
    if not (0.0 <= lightness <= 100.0 and -128.0 <= a <= 128.0 and -128.0 <= b <= 128.0):
        raise InvalidInputError("lab 범위는 L 0~100, a·b -128~128입니다.")
    return lightness, a, b


def estimate_base_hosu(skin_l: float) -> str:
    """피부 L*로 베이스 호수를 추정한다(규칙 기반)."""
    for threshold, hosu in _HOSU_BANDS:
        if skin_l >= threshold:
            return hosu
    return "27호 이상"


@dataclass
class ShadeMatch:
    product_id: str
    shade_id: str
    brand: str
    product_name: str
    shade_name: str
    hex: str
    delta_e: float
    lab_source: str


class ShadeConversionService:
    def __init__(self, catalog: CatalogRepository) -> None:
        self._catalog = catalog

    def resolve_source_lab(
        self,
        shade_id: str | None = None,
        lab: tuple[float, float, float] | None = None,
        hex_code: str | None = None,
    ) -> tuple[tuple[float, float, float], str, str | None]:
        """(Lab, 출처, 원본 쉐이드 id)를 정한다. 셋 중 정확히 하나만 받는다."""
        given = [v is not None for v in (shade_id, lab, hex_code)]
        if sum(given) != 1:
            raise InvalidInputError("source_shade_id, lab, hex 중 하나만 지정하세요.")
        if shade_id is not None:
            shade = self._catalog.get_shade(shade_id)
            if shade is None:
                raise NotFoundError(f"쉐이드가 없습니다: {shade_id}")
            return shade.lab, shade.lab_source, shade.id
        if lab is not None:
            return validate_lab(lab), "client_measured", None
        assert hex_code is not None
        try:
            return hex_to_lab(hex_code), "client_hex", None
        except ValueError as exc:
            raise InvalidInputError(str(exc)) from exc

    def convert(
        self,
        *,
        source_shade_id: str | None = None,
        lab: tuple[float, float, float] | None = None,
        hex_code: str | None = None,
        target_product_id: str | None = None,
        target_brand: str | None = None,
        category: str | None = None,
        limit: int = 3,
    ) -> dict[str, Any]:
        source_lab, source_kind, source_id = self.resolve_source_lab(source_shade_id, lab, hex_code)
        if target_product_id and self._catalog.get_product(target_product_id) is None:
            raise NotFoundError(f"상품이 없습니다: {target_product_id}")
        matches: list[ShadeMatch] = []
        for shade in self._catalog.list_shades(category):
            if shade.id == source_id:
                continue
            product = self._catalog.get_product(shade.product_id)
            assert product is not None
            if target_product_id and product.id != target_product_id:
                continue
            if target_brand and product.brand != target_brand:
                continue
            matches.append(
                ShadeMatch(
                    product_id=product.id,
                    shade_id=shade.id,
                    brand=product.brand,
                    product_name=product.name,
                    shade_name=shade.raw_name,
                    hex=shade.hex,
                    delta_e=round(float(delta_e_2000(source_lab, shade.lab)), 3),
                    lab_source=shade.lab_source,
                )
            )
        matches.sort(key=lambda m: m.delta_e)
        return {
            "source": {
                "lab": [round(v, 3) for v in source_lab],
                "kind": source_kind,
                "shade_id": source_id,
            },
            "matches": [m.__dict__ for m in matches[: max(1, limit)]],
            "note": "카탈로그 쉐이드 Lab은 호수 키워드 추정치(keyword_estimate)라 실제 발색과 다를 수 있습니다.",
        }
