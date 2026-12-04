"""Scan & Match 서비스(파이프라인 2).

①입력 ②식별 ③확신도 ≥0.9이고 1·2위 차이 ≥0.05면 자동 확정(color 모드는 실측 Lab일 때만),
아니면 후보 최대 3개 ④카탈로그 매칭
⑤내 정보 연결(톤 ΔE·주의 성분·호수·파우치 중복) ⑥구매처 정렬 ⑦이벤트 로그.

서버는 사진을 받지 않는다. 모드별 입력은 모두 클라이언트가 만든 수치·텍스트다.
- barcode: GTIN 문자열(클라이언트 바코드 인식 결과)
- text: 제품 사진 OCR 텍스트 또는 상품명(→ extraction.attributes로 속성 추출)
- color: 클라이언트가 측정한 쉐이드 색(Lab 또는 hex, 이미지 임베딩 대신 색으로 매칭)
"""

from __future__ import annotations

import re
import uuid
from typing import Any

from tint_theory.core.color import delta_e_2000
from tint_theory.core.tones import get_tone
from tint_theory.extraction.attributes import extract_attributes
from tint_theory.models import Product, Scan, Shade
from tint_theory.repositories.memory import CatalogRepository, RecordRepository, UserRepository
from tint_theory.services.catalog import CatalogService, matched_ingredients
from tint_theory.services.errors import InvalidInputError
from tint_theory.services.events import EventLog
from tint_theory.services.profile import ProfileService
from tint_theory.services.shade_conversion import ShadeConversionService

AUTO_CONFIRM = 0.9
AUTO_CONFIRM_MARGIN = 0.05  # 1위와 2위 확신도 차이가 이보다 작으면 자동 확정하지 않는다
MEASURED_LAB = "measured"  # color 모드 자동 확정은 실측 Lab끼리만
MAX_CANDIDATES = 3
POUCH_DUPLICATE_DELTA_E = 5.0
COLOR_MATCH_SCALE = 10.0  # ΔE 10이면 확신도 0

# (status, product, shade, confidence, candidates)
Decision = tuple[str, Product | None, Shade | None, float, list[dict[str, Any]]]


def _tokens(text: str) -> set[str]:
    return {t for t in re.split(r"[\s/()\[\],·]+", text.lower()) if t}


def text_match_score(
    text: str, product: Product, shade: Shade, attributes: dict[str, list[str]]
) -> float:
    """브랜드 0.3 · 상품명 포함 0.25 · 호수 번호 0.2 · 호수명 0.25. 카테고리가 다르면 절반."""
    text_tokens = _tokens(text)
    score = 0.0
    if product.brand in attributes.get("brand", []):
        score += 0.3
    name_tokens = _tokens(product.name)
    if name_tokens:
        score += 0.25 * len(name_tokens & text_tokens) / len(name_tokens)
    if shade.code and shade.code in attributes.get("shade_code", []):
        score += 0.2
    shade_tokens = _tokens(shade.name)
    if shade_tokens:
        score += 0.25 * len(shade_tokens & text_tokens) / len(shade_tokens)
    categories = attributes.get("category", [])
    if categories and product.category not in categories:
        score *= 0.5
    return round(min(score, 1.0), 4)


class ScanService:
    def __init__(
        self,
        catalog: CatalogRepository,
        users: UserRepository,
        records: RecordRepository,
        catalog_service: CatalogService,
        profiles: ProfileService,
        conversion: ShadeConversionService,
        events: EventLog,
    ) -> None:
        self._catalog = catalog
        self._users = users
        self._records = records
        self._catalog_service = catalog_service
        self._profiles = profiles
        self._conversion = conversion
        self._events = events

    def scan(
        self,
        user_id: str,
        mode: str,
        *,
        gtin: str | None = None,
        text: str | None = None,
        lab: tuple[float, float, float] | None = None,
        hex_code: str | None = None,
        add_to_pouch: bool = False,
    ) -> Scan:
        notes: list[str] = []
        if mode == "barcode":
            if not gtin:
                raise InvalidInputError("barcode 모드에는 gtin이 필요합니다.")
            status, product, shade, confidence, candidates = self._decide_barcode(gtin, notes)
        elif mode in ("text", "color"):
            if mode == "text":
                if not text or not text.strip():
                    raise InvalidInputError("text 모드에는 text(OCR·상품명)가 필요합니다.")
                ranked = self._by_text(text)
            else:
                source_lab, _, _ = self._conversion.resolve_source_lab(None, lab, hex_code)
                ranked = self._by_color(source_lab)
            status, product, shade, confidence, candidates = self._decide_ranked(
                mode, ranked, notes
            )
        else:
            raise InvalidInputError("mode는 barcode, text, color 중 하나여야 합니다.")

        pouch_added = False
        if add_to_pouch:
            if status == "confirmed" and shade is not None:
                self._profiles.add_to_pouch(user_id, shade.id)
                pouch_added = True
            else:
                notes.append("쉐이드가 확정되지 않아 파우치에 넣지 않았어요.")

        scan = Scan(
            id=f"sc_{uuid.uuid4().hex[:12]}",
            user_id=user_id,
            mode=mode,
            status=status,
            confidence=round(confidence, 4),
            product_id=product.id if product else None,
            shade_id=shade.id if shade else None,
            candidates=candidates,
            my_info=self._my_info(user_id, product, shade),
            purchase_options=self._purchase_options(user_id, product) if product else [],
            lab_source=shade.lab_source if shade else None,
            pouch_added=pouch_added,
            notes=notes,
        )
        self._records.add_scan(scan)
        self._events.record(
            "scan",
            user_id,
            scan_id=scan.id,
            mode=mode,
            status=status,
            confidence=scan.confidence,
            product_id=scan.product_id,
        )
        return scan

    @staticmethod
    def _candidate(product: Product, shade: Shade, confidence: float | None) -> dict[str, Any]:
        return {
            "product_id": product.id,
            "shade_id": shade.id,
            "brand": product.brand,
            "product_name": product.name,
            "shade_name": shade.raw_name,
            "confidence": confidence,
            "lab_source": shade.lab_source,
        }

    def _decide_barcode(self, gtin: str, notes: list[str]) -> Decision:
        """GTIN은 상품을 식별한다. 쉐이드가 하나면 확정, 여럿이면 상품만 확정하고 쉐이드를 후보로 준다."""
        product = self._catalog.find_by_gtin(gtin)
        if product is None:
            notes.append("등록된 GTIN이 아니에요.")
            return "not_found", None, None, 0.0, []
        shades = [s for s in (self._catalog.get_shade(i) for i in product.shade_ids) if s]
        if len(shades) == 1:
            return "confirmed", product, shades[0], 1.0, []
        notes.append("상품은 확정했지만 쉐이드가 여러 개예요. 쉐이드를 골라 주세요.")
        candidates = [self._candidate(product, s, None) for s in shades]
        return "product_confirmed", product, None, 1.0, candidates

    def _decide_ranked(
        self, mode: str, ranked: list[tuple[Product, Shade, float]], notes: list[str]
    ) -> Decision:
        """자동 확정 조건: 확신도 ≥ 0.9, 1·2위 차이 ≥ 0.05, color 모드는 비교 대상 Lab이 실측일 때만."""
        if not ranked or ranked[0][2] <= 0.0:
            return "not_found", None, None, 0.0, []
        top_product, top_shade, confidence = ranked[0]
        margin = confidence - (ranked[1][2] if len(ranked) > 1 else 0.0)
        blocked = False
        if confidence < AUTO_CONFIRM:
            blocked = True
        if margin < AUTO_CONFIRM_MARGIN:
            notes.append(
                f"1·2위 확신도 차이 {margin:.2f}가 {AUTO_CONFIRM_MARGIN}보다 작아 자동 확정하지 않았어요."
            )
            blocked = True
        if mode == "color" and top_shade.lab_source != MEASURED_LAB:
            notes.append(
                f"쉐이드 색이 실측이 아닌 추정치({top_shade.lab_source})라 색 매칭은 후보로만 보여 드려요."
            )
            blocked = True
        if not blocked:
            return "confirmed", top_product, top_shade, confidence, []
        candidates = [self._candidate(p, s, c) for p, s, c in ranked[:MAX_CANDIDATES] if c > 0]
        return "candidates", None, None, confidence, candidates

    def _by_text(self, text: str) -> list[tuple[Product, Shade, float]]:
        extracted = extract_attributes(text)
        attributes = {k: extracted.values(k) for k in extracted.attributes}
        ranked = []
        for shade in self._catalog.list_shades():
            product = self._catalog.get_product(shade.product_id)
            assert product is not None
            ranked.append((product, shade, text_match_score(text, product, shade, attributes)))
        ranked.sort(key=lambda r: r[2], reverse=True)
        return ranked

    def _by_color(self, lab: tuple[float, float, float]) -> list[tuple[Product, Shade, float]]:
        ranked = []
        for shade in self._catalog.list_shades():
            product = self._catalog.get_product(shade.product_id)
            assert product is not None
            delta_e = float(delta_e_2000(lab, shade.lab))
            ranked.append((product, shade, round(max(0.0, 1.0 - delta_e / COLOR_MATCH_SCALE), 4)))
        ranked.sort(key=lambda r: r[2], reverse=True)
        return ranked

    def _my_info(
        self, user_id: str, product: Product | None, shade: Shade | None
    ) -> dict[str, Any]:
        profile = self._users.get_profile(user_id)
        info: dict[str, Any] = {"base_hosu": profile.base_hosu if profile else None}
        if product is None:
            return info
        if product.ingredients is None:
            info["caution_ingredients"] = {
                "status": "unknown",
                "message": "성분 정보가 없어 확인하지 못했어요.",
            }
        else:
            hits = matched_ingredients(
                profile.caution_ingredients if profile else [], product.ingredients
            )
            info["caution_ingredients"] = {"status": "warning" if hits else "ok", "matched": hits}
        if shade is None:
            return info
        if profile and profile.tone_id:
            tone = get_tone(profile.tone_id)
            delta_e = float(min(delta_e_2000(shade.lab, a) for a in tone.lip_anchors))
            verdict = (
                "잘 어울려요"
                if delta_e < 15
                else "무난해요"
                if delta_e < 25
                else "톤과 거리가 있어요"
            )
            info["tone"] = {
                "tone_id": tone.id,
                "delta_e": round(delta_e, 3),
                "verdict": verdict,
                "lab_source": shade.lab_source,
            }
        duplicates = []
        for owned_id in profile.pouch if profile else []:
            owned = self._catalog.get_shade(owned_id)
            if owned is None or owned.id == shade.id:
                continue
            delta_e = float(delta_e_2000(owned.lab, shade.lab))
            if delta_e < POUCH_DUPLICATE_DELTA_E:
                duplicates.append({"shade_id": owned.id, "delta_e": round(delta_e, 3)})
        info["pouch_duplicates"] = duplicates
        info["already_in_pouch"] = bool(profile and shade.id in profile.pouch)
        return info

    def _purchase_options(self, user_id: str, product: Product) -> list[dict[str, Any]]:
        link = self._catalog_service.product_link(product.id, user_id)
        options = [
            {
                "partner": link["partner"],
                "partnership": link["partnership"],
                "url": link["url"],
                "price": product.sale_price,
                "price_is_starting": product.price_is_starting,
                "discount_pct": product.discount_pct,
                "in_stock": product.in_stock,
                "stock_source": product.metrics_source,
            }
        ]
        return sorted(options, key=lambda o: (not o["in_stock"], o["price"]))
