"""`data/catalog_source.tsv`(시트 원본) → Product·Shade 시드, `data/skincare_source.tsv` → 스킨케어.

시트는 '계절 × 상품' 행 구조라 같은 상품·쉐이드가 여러 계절 탭에 다시 나온다.
(brand, name)으로 상품을, (상품, 호수명)으로 쉐이드를 합치고 계절은 season_tags로 모은다.
리뷰·인기·재고는 시트에 없으므로 모델 기본값(중립 0.5, 재고 있음, metrics_source='estimated')을 쓴다.
"""

from __future__ import annotations

import csv
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

from tint_theory.catalog.shade_classifier import classify_shade, split_shade_name
from tint_theory.core.tones import SHEET_SEASON
from tint_theory.models import Product, Shade, SkincareProduct

DEFAULT_SOURCE = Path(__file__).resolve().parents[3] / "data" / "catalog_source.tsv"
SKINCARE_SOURCE = DEFAULT_SOURCE.with_name("skincare_source.tsv")
SKINCARE_STEPS = ("토너", "세럼", "크림", "선케어")

CATEGORY_MAP = {"립": "lip", "블러셔": "blusher", "섀도우": "eyeshadow"}

_FINISH_RULES: tuple[tuple[str, str], ...] = (
    ("매트", "matte"),
    ("블러링", "matte"),
    ("글로스", "glossy"),
    ("글로이", "glossy"),
    ("글로우", "glossy"),
    ("글레이즈", "glossy"),
    ("쉬어", "sheer"),
)
_SUBTYPE_FINISH = {
    "립밤": "sheer",
    "틴트": "satin",
    "립스틱": "satin",
    "크림 블러셔": "satin",
    "파우더 블러셔": "matte",
    "블러셔": "matte",
    "기획세트": "matte",
    "팔레트": "matte",
    "싱글 섀도우": "matte",
}


@dataclass
class Catalog:
    products: list[Product]
    shades: list[Shade]


def parse_price(text: str) -> tuple[int, bool]:
    """'13,200원~' → (13200, True)."""
    digits = re.sub(r"[^\d]", "", text)
    if not digits:
        raise ValueError(f"가격을 읽을 수 없다: {text!r}")
    return int(digits), text.strip().endswith("~")


def infer_finish(subtype: str, product_name: str, shade_name: str) -> str:
    """피니시를 상품명·호수명 키워드 → 서브타입 기본값 순으로 정한다(규칙 기반)."""
    text = f"{product_name} {shade_name}"
    for word, finish in _FINISH_RULES:
        if word in text:
            return finish
    return _SUBTYPE_FINISH.get(subtype, "satin")


def _context_keywords(cell: str) -> list[str]:
    return [part.strip() for part in cell.split("·") if part.strip()]


def load_catalog(path: Path | str = DEFAULT_SOURCE) -> Catalog:
    """시트 TSV를 읽어 결정적인 id(p01, p01-s1 …)로 Product·Shade를 만든다."""
    products: dict[tuple[str, str], Product] = {}
    pending: dict[tuple[str, str], dict[str, Any]] = {}
    with open(path, encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle, delimiter="\t"))

    for row in rows:
        season = SHEET_SEASON[row["season"].strip()].value
        category = CATEGORY_MAP[row["category"].strip()]
        key = (row["brand"].strip(), row["name"].strip())
        price, is_starting = parse_price(row["sale_price"])
        product = products.get(key)
        if product is None:
            product = Product(
                id=f"p{len(products) + 1:02d}",
                brand=key[0],
                name=key[1],
                category=category,
                subtype=row["subtype"].strip(),
                launched_at=date.fromisoformat(row["launched_at"].strip()),
                discount_pct=int(row["discount_pct"]),
                sale_price=price,
                price_is_starting=is_starting,
                season_tags=[],
                tips={},
            )
            products[key] = product
        if season not in product.season_tags:
            product.season_tags.append(season)
        product.tips[season] = row["tip"].strip()

        context = _context_keywords(row["tone_keywords"])
        for raw in (row["shade1"], row["shade2"]):
            raw = raw.strip()
            if not raw:
                continue
            code, name, _ = split_shade_name(raw)
            shade_key = (product.id, f"{code or ''} {name}".strip())
            entry = pending.get(shade_key)
            if entry is None:
                shade_id = f"{product.id}-s{len(product.shade_ids) + 1}"
                entry = {"id": shade_id, "product": product, "raw": raw, "context": context}
                entry["seasons"] = []
                pending[shade_key] = entry
                product.shade_ids.append(shade_id)
            if season not in entry["seasons"]:
                entry["seasons"].append(season)

    # 계절 탭을 모두 모은 뒤 분류해야 '키워드 계절 ↔ 시트 탭' 충돌을 정확히 판단한다.
    shades: list[Shade] = []
    for entry in pending.values():
        product = entry["product"]
        estimate = classify_shade(
            entry["raw"], entry["context"], sheet_seasons=set(entry["seasons"])
        )
        shades.append(
            Shade(
                id=entry["id"],
                product_id=product.id,
                code=estimate.code,
                name=estimate.name,
                raw_name=entry["raw"],
                hex=estimate.hex,
                lab=estimate.lab,
                finish=infer_finish(product.subtype, product.name, estimate.name),
                tone_tags=estimate.tone_tags,
                season_tags=list(entry["seasons"]),
                lab_source=estimate.lab_source,
                classifier_confidence=estimate.confidence,
                needs_review=estimate.needs_review,
                matched_keywords=estimate.matched_keywords,
                note=estimate.note,
                fallback_keywords=estimate.fallback_keywords,
                review_reasons=estimate.review_reasons,
            )
        )
    return Catalog(products=list(products.values()), shades=shades)


def load_skincare(path: Path | str = SKINCARE_SOURCE) -> list[SkincareProduct]:
    """스킨케어 TSV → 상품 목록. 파일이 없으면 빈 목록(스킨케어 추천만 비활성)."""
    path = Path(path)
    if not path.exists():
        return []
    items: list[SkincareProduct] = []
    with path.open(encoding="utf-8", newline="") as f:
        for i, row in enumerate(csv.DictReader(f, delimiter="	"), start=1):
            step = row["step"].strip()
            if step not in SKINCARE_STEPS:
                raise ValueError(f"{path.name} {i}행: step은 {SKINCARE_STEPS} 중 하나여야 합니다.")
            price = row["price_krw"].replace(",", "").strip()
            items.append(
                SkincareProduct(
                    id=f"sk{i:02d}",
                    step=step,
                    brand=row["brand"].strip(),
                    name=row["name"].strip(),
                    price_krw=int(price) if price.isdigit() else None,
                    price_kind=row["price_kind"].strip(),
                    keywords=tuple(k.strip() for k in row["keywords"].split("·") if k.strip()),
                    url=row["olive_young_url"].strip() or None,
                    seen_date=row["seen_date"].strip(),
                )
            )
    return items
