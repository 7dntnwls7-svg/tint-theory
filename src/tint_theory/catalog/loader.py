"""`data/catalog_source.tsv`(시트 원본) → Product·Shade 시드, `data/skincare_source.tsv` → 스킨케어,
`data/new_arrivals_source.csv`(올리브영 신상 목록 원본 복사본) → 최근 1개월 신상 립(RAG 시드).

시트는 '계절 × 상품' 행 구조라 같은 상품·쉐이드가 여러 계절 탭에 다시 나온다.
(brand, name)으로 상품을, (상품, 호수명)으로 쉐이드를 합치고 계절은 season_tags로 모은다.
리뷰·인기·재고는 시트에 없으므로 모델 기본값(중립 0.5, 재고 있음, metrics_source='estimated')을 쓴다.
"""

from __future__ import annotations

import csv
import os
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

from tint_theory.catalog.shade_classifier import classify_shade, split_shade_name
from tint_theory.core.tones import SHEET_SEASON
from tint_theory.models import NewArrival, Product, Shade, SkincareProduct

DEFAULT_SOURCE = Path(__file__).resolve().parents[3] / "data" / "catalog_source.tsv"
SKINCARE_SOURCE = DEFAULT_SOURCE.with_name("skincare_source.tsv")
SKINCARE_STEPS = ("토너", "세럼", "크림", "선케어")
NEW_ARRIVALS_SOURCE = DEFAULT_SOURCE.with_name("new_arrivals_source.csv")
# 신상 CSV를 모은 날(가격은 이날 할인 적용가). 파일을 바꾸면 TINT_NEW_ARRIVALS_SEEN_DATE로 알려 준다.
NEW_ARRIVALS_SEEN_DATE = "2026-11-30"
SEASON_WORDS = {
    "봄 웜톤": "spring",
    "여름 쿨톤": "summer",
    "가을 웜톤": "autumn",
    "겨울 쿨톤": "winter",
}
_TAG_PREFIX = re.compile(r"^\s*(?:\[[^\]]*\]\s*)+")
OLIVE_YOUNG = "oliveyoung"
OLIVE_YOUNG_NAME = "올리브영"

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


def _catalog_purchase_urls(path: Path) -> dict[tuple[str, str], str]:
    """Match exact brand and normalized product name in the collected source."""
    if not path.exists():
        return {}
    candidates: dict[tuple[str, str], set[str]] = {}
    with path.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            brand = row["브랜드"].strip()
            name = _product_name(row["상품명"], brand)
            url = row["상품링크"].strip()
            if re.fullmatch(
                r"https://www\.oliveyoung\.co\.kr/store/goods/getGoodsDetail\.do\?goodsNo=A[0-9]+",
                url,
            ):
                candidates.setdefault((brand, name), set()).add(url)
    return {key: next(iter(urls)) for key, urls in candidates.items() if len(urls) == 1}


def load_catalog(path: Path | str = DEFAULT_SOURCE) -> Catalog:
    """시트 TSV를 읽어 결정적인 id(p01, p01-s1 …)로 Product·Shade를 만든다."""
    purchase_urls = _catalog_purchase_urls(Path(path).with_name(NEW_ARRIVALS_SOURCE.name))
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
                oliveyoung_url=purchase_urls.get(key),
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


def parse_seller(text: str) -> tuple[str, str]:
    """'oliveyoung' → ('oliveyoung', '올리브영'), 'other:무신사 뷰티' → ('other', '무신사 뷰티')."""
    text = text.strip()
    if text in (OLIVE_YOUNG, OLIVE_YOUNG_NAME):
        return OLIVE_YOUNG, OLIVE_YOUNG_NAME
    name = text.split(":", 1)[1].strip() if text.startswith("other:") else text
    return "other", name or "외부 판매처"


def parse_date(text: str | None) -> date | None:
    """YYYY-MM-DD만 받는다. 형식이 다르거나 비어 있으면 None(출시일 미확인)."""
    try:
        return date.fromisoformat((text or "").strip())
    except ValueError:
        return None


def _price(text: str) -> tuple[int | None, bool]:
    """'13,410원 ~' → (13410, True). 숫자가 없으면 (None, False)."""
    digits = re.sub(r"[^0-9]", "", text)
    return (int(digits) if digits else None), "~" in text


def clean_label(text: str) -> str:
    """앞쪽 판촉 태그('[NEW]', '[어워즈기획]' 등)를 떼고 공백을 정리한다."""
    return " ".join(_TAG_PREFIX.sub("", text).split())


def _product_name(name: str, brand: str) -> str:
    cleaned = clean_label(name)
    return cleaned[len(brand) :].strip() if cleaned.startswith(brand + " ") else cleaned


def parse_season_picks(text: str) -> dict[str, tuple[str, ...]]:
    """'여름 쿨톤: a, b ; 가을 웜톤: c' → {'summer': ('a', 'b'), 'autumn': ('c',)}. 호수명 태그는 뗀다."""
    picks: dict[str, tuple[str, ...]] = {}
    for part in text.split(";"):
        label, _, names = part.partition(":")
        season = SEASON_WORDS.get(" ".join(label.split()))
        if season is None:
            continue
        cleaned = [clean_label(n) for n in names.split(",") if clean_label(n)]
        picks[season] = tuple(dict.fromkeys(cleaned))
    return picks


def load_new_arrivals(
    path: Path | str = NEW_ARRIVALS_SOURCE, seen_date: str | None = None
) -> list[NewArrival]:
    """올리브영 신상 목록 CSV(`oliveyoung_new_by_category.csv` 형식) → 립 NewArrival 목록.

    열: 카테고리그룹 세부카테고리 판매시작일 브랜드 상품명 정가 현재가 상품코드 상품링크 이미지
    옵션(호수) 추천 퍼스널컬러 톤별 추천 호수 … . 카테고리그룹이 '립'인 행만 쓴다.
    seen_date(수집·가격 확인일)는 파일에 없으므로 `TINT_NEW_ARRIVALS_SEEN_DATE` 또는 기본값을 쓴다.
    파일이 없으면 빈 목록.
    """
    path = Path(path)
    if not path.exists():
        return []
    seen = seen_date or os.environ.get("TINT_NEW_ARRIVALS_SEEN_DATE") or NEW_ARRIVALS_SEEN_DATE
    items: list[NewArrival] = []
    with path.open(encoding="utf-8-sig", newline="") as f:
        for i, row in enumerate(csv.DictReader(f), start=2):
            if row["카테고리그룹"].strip() != "립":
                continue
            brand = row["브랜드"].strip()
            name = _product_name(row["상품명"], brand)
            if not brand or not name:
                raise ValueError(f"{path.name} {i}행: 브랜드와 상품명은 비울 수 없습니다.")
            url = row["상품링크"].strip() or None
            seller, seller_name = (
                (OLIVE_YOUNG, OLIVE_YOUNG_NAME)
                if url is None or "oliveyoung.co.kr" in url
                else ("other", "외부 판매처")
            )
            sale, starting = _price(row["현재가"])
            regular, _ = _price(row["정가"])
            shades = [clean_label(s) for s in row["옵션(호수)"].split("|")]
            items.append(
                NewArrival(
                    brand=brand,
                    name=name,
                    shades=tuple(dict.fromkeys(s for s in shades if s)),
                    price_krw=sale,
                    price_kind="할인가" if sale and regular and sale < regular else "정가",
                    launched_at=parse_date(row["판매시작일"]),
                    seller=seller,
                    seller_name=seller_name,
                    url=url,
                    sources=tuple(
                        s for s in (url, f"올리브영 신상 목록({path.name}, {seen} 수집)") if s
                    ),
                    seen_date=seen,
                    collected_by="seed_file",
                    subtype=row["세부카테고리"].strip(),
                    regular_price_krw=regular,
                    price_is_starting=starting,
                    image_url=row["이미지"].strip() or None,
                    product_code=row["상품코드"].strip() or None,
                    season_picks=parse_season_picks(row["톤별 추천 호수"]),
                )
            )
    return items
