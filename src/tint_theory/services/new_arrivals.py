"""신상 립 RAG: 최근 1개월 신상을 모아 색인하고, 내 톤·질문으로 찾아 근거 있는 답을 만든다.

`GET /recommendations?category=lip&context=new_arrivals`가 이 서비스를 쓴다. 기존 추천 상품
(`catalog_source.tsv`, ΔE·리뷰 점수)과는 데이터 성격이 달라 한 목록에 섞지 않는다.

① 수집(collector, 갈아 끼울 수 있음)
   - `SeedFileCollector`: `data/new_arrivals_source.csv`(올리브영 신상 목록, 상품 링크·이미지·톤별 추천 호수
     포함, 2026-11-30 수집). 기본값.
   - `GeminiSearchCollector`: Gemini + 구글 검색 그라운딩. 키에 검색 한도가 있어야 한다
     (`TINT_NEW_ARRIVALS_COLLECTOR=gemini`).
   올리브영은 공개 API가 없고 자동 접속을 막으므로 사이트를 직접 긁지 않는다.
② 색인: 출시일이 **수집일 기준** 최근 1개월(`WINDOW_DAYS`) 안인 상품만 남기고(수집일이 오늘보다
   늦을 수는 없다), 호수명을 기존 키워드 분류기
   (`classify_shade`)로 색 추정, 문서 본문을 Gemini 임베딩으로 벡터화. 스냅샷은 저장소(JSON)에 둔다.
③ 검색: 톤 점수 = 0.7 × (내 16톤 립 앵커와 호수 추정 색의 ΔE2000 → 기존 추천과 같은 `closeness`)
   + 0.3 × (자료의 톤별 추천 호수에 내 계절이 있으면 1). 추천 호수가 있으면 그 호수들 중에서 가장 가까운
   색을 고른다. 질문이 있으면 질문 임베딩과 문서의 코사인 유사도를 0.6, 톤 점수를 0.4로 섞는다.
④ 생성: 질문이 있을 때만 상위 문서를 근거로 Gemini가 2~3문장 답을 만들고 [번호]로 출처를 단다.
   Gemini로 가는 것은 **톤 이름과 질문, 상품 자료뿐**이다(사용자 ID·진단 수치·무드 기록은 보내지 않음).
   실패하면 템플릿 문장으로 대신한다. `lang="en"`이면 답변·이유·안내 문구를 영어로 만든다(상품 자료는 원문 그대로).
⑤ 갱신: 마지막 수집이 `max_age`(기본 24시간)보다 오래되면 응답은 기존 색인으로 바로 주고
   뒤에서 한 번만 다시 수집한다. `tint rag refresh`로 언제든 직접 갱신한다.

호수 색은 실측이 아닌 키워드 추정(`lab_source="keyword_estimate"`), 가격은 확인일 기준이다.
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import math
import re
import threading
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any, Protocol
from urllib.parse import quote

from tint_theory.catalog.loader import (
    NEW_ARRIVALS_SOURCE,
    OLIVE_YOUNG,
    OLIVE_YOUNG_NAME,
    load_new_arrivals,
    parse_date,
    parse_seller,
)
from tint_theory.catalog.shade_classifier import LAB_SOURCE, classify_shade
from tint_theory.core.color import delta_e_2000
from tint_theory.core.tones import SEASON_LABEL_EN, SEASON_LABEL_KO, Tone, get_tone, tone_label
from tint_theory.models import NewArrival, NewArrivalDoc, NewArrivalShade, NewArrivalSnapshot
from tint_theory.repositories.new_arrivals import NewArrivalStore
from tint_theory.services.catalog import OliveYoungSearchLinkProvider
from tint_theory.services.errors import ExternalServiceError, ProfileRequiredError
from tint_theory.services.gemini import DOCUMENT, QUERY, GeminiClient
from tint_theory.services.profile import ProfileService
from tint_theory.services.recommendation import RecommendationConfig, closeness, closeness_word

WINDOW_DAYS = 31  # "최근 1개월"
SEASON_LABEL = {season.value: label for season, label in SEASON_LABEL_KO.items()}
SEASON_LABEL_ENGLISH = {season.value: label for season, label in SEASON_LABEL_EN.items()}
PRICE_KIND_EN = {"정가": "regular price", "할인가": "sale price", "미확인": "unverified"}
DEFAULT_MAX_AGE = timedelta(hours=24)
QUERY_WEIGHT = 0.6  # 질문이 있을 때 질문 유사도 : 톤 점수 = 0.6 : 0.4 (설계 추정치)
PICK_WEIGHT = 0.3  # 톤 점수 안에서 자료의 톤별 추천 호수 일치 비중 (설계 추정치)
ANSWER_DOCS = 5  # 답변 근거로 넘길 상위 문서 수
ANSWER_CACHE_SIZE = 64
MAX_COLLECTED = 30  # 검색 수집 결과 상한(오작동 시 색인이 커지지 않게)


@dataclass(frozen=True)
class CollectResult:
    arrivals: list[NewArrival]
    search_queries: tuple[str, ...] = ()


class NewArrivalCollector(Protocol):
    name: str

    def collect(self, today: date) -> CollectResult: ...


class SeedFileCollector:
    """공개 정보로 확인한 신상 목록 파일. 외부 호출이 없다."""

    name = "seed_file"

    def __init__(self, path: str | None = None) -> None:
        self.path = path or NEW_ARRIVALS_SOURCE

    def collect(self, today: date) -> CollectResult:
        return CollectResult(load_new_arrivals(self.path))


_SEARCH_PROMPT = """오늘은 {today}이다. 구글 검색으로 한국 올리브영(oliveyoung.co.kr)에서 {start}부터 {today} 사이에
새로 판매를 시작한 립 제품(립스틱·틴트·글로스·컬러 립밤)을 찾아라. 올리브영 외 판매처의 신상 립도 포함해도 되지만
판매처를 정확히 적어라. 검색 결과에서 확인되지 않은 값은 지어내지 말고 null로 둔다.

답은 설명 없이 아래 형식의 JSON 배열 하나만 ```json 코드 블록으로 출력한다(최대 {limit}개).
[{{"brand": "브랜드", "name": "상품명", "shades": ["호수명", ...], "price_krw": 정수 또는 null,
"launched_at": "YYYY-MM-DD" 또는 null, "seller": "올리브영" 또는 판매처 이름,
"url": "상품 페이지 URL" 또는 null}}]"""


class GeminiSearchCollector:
    """Gemini + 구글 검색 그라운딩으로 최근 신상을 모은다. 결과는 모델이 옮겨 적은 값이라 검증 대상이다."""

    name = "gemini_google_search"

    def __init__(self, client: GeminiClient) -> None:
        self.client = client

    def collect(self, today: date) -> CollectResult:
        start = today - timedelta(days=WINDOW_DAYS)
        answer = self.client.generate(
            _SEARCH_PROMPT.format(today=today, start=start, limit=MAX_COLLECTED), search=True
        )
        sources = tuple(s.uri for s in answer.sources)
        arrivals = []
        for row in parse_json_array(answer.text)[:MAX_COLLECTED]:
            brand, name = str(row.get("brand") or "").strip(), str(row.get("name") or "").strip()
            if not brand or not name:
                continue
            seller, seller_name = parse_seller(str(row.get("seller") or OLIVE_YOUNG_NAME))
            price = row.get("price_krw")
            url = str(row.get("url") or "").strip()
            arrivals.append(
                NewArrival(
                    brand=brand,
                    name=name,
                    shades=tuple(str(s).strip() for s in row.get("shades") or [] if str(s).strip()),
                    price_krw=price if isinstance(price, int) and price > 0 else None,
                    price_kind="미확인",  # 검색 요약 값이라 정가·할인가를 구분하지 않는다
                    launched_at=parse_date(row.get("launched_at")),
                    seller=seller,
                    seller_name=seller_name,
                    url=url if url.startswith("https://") else None,
                    sources=sources,
                    seen_date=today.isoformat(),
                    collected_by=self.name,
                )
            )
        if not arrivals:
            raise ExternalServiceError("검색 결과에서 신상 립을 읽어 내지 못했습니다.")
        return CollectResult(arrivals, answer.search_queries)


def parse_json_array(text: str) -> list[dict[str, Any]]:
    """모델 답에서 JSON 배열을 꺼낸다(```json 블록 우선, 없으면 첫 '['부터 마지막 ']'까지)."""
    fenced = re.search(r"```(?:json)?\s*(\[.*?\])\s*```", text, re.DOTALL)
    candidate = fenced.group(1) if fenced else text[text.find("[") : text.rfind("]") + 1]
    try:
        data = json.loads(candidate)
    except ValueError:
        return []
    return [row for row in data if isinstance(row, dict)] if isinstance(data, list) else []


def doc_id(arrival: NewArrival) -> str:
    key = f"{arrival.brand}|{arrival.name}".casefold()
    return "na_" + hashlib.sha256(key.encode("utf-8")).hexdigest()[:12]


def doc_text(arrival: NewArrival, shades: tuple[NewArrivalShade, ...]) -> str:
    """임베딩·답변 근거로 쓰는 문서 본문. 사용자 정보는 들어가지 않는다."""
    tags = sorted({t for s in shades for t in s.tone_tags})
    lines = [
        f"{arrival.brand} {arrival.name}" + (f" ({arrival.subtype})" if arrival.subtype else ""),
        f"호수: {', '.join(arrival.shades) or '미확인'}",
        f"색 키워드 추정 톤: {', '.join(tags) or '없음'}",
        f"판매처: {arrival.seller_name}",
    ]
    for season, names in arrival.season_picks.items():
        lines.append(f"{SEASON_LABEL[season]} 추천 호수: {', '.join(names)}")
    if arrival.price_krw:
        lines.append(
            f"가격: {arrival.price_krw:,}원({arrival.price_kind}, {arrival.seen_date} 확인)"
        )
    if arrival.launched_at:
        lines.append(f"출시일: {arrival.launched_at.isoformat()}")
    return "\n".join(lines)


def estimate_shades(arrival: NewArrival) -> tuple[NewArrivalShade, ...]:
    """호수명마다 키워드 색 추정. 호수명이 없으면 상품명에서 색 단어를 찾는다."""
    picked = [n for names in arrival.season_picks.values() for n in names]
    names = tuple(dict.fromkeys((*arrival.shades, *picked))) or (arrival.name,)
    estimates = []
    for raw in names:
        est = classify_shade(raw)
        if not est.matched_keywords and not (arrival.shades or picked):
            continue  # 상품명에도 색 단어가 없으면 색을 모르는 상품으로 둔다
        estimates.append(
            NewArrivalShade(
                name=raw,
                code=est.code,
                hex=est.hex,
                lab=est.lab,
                tone_tags=tuple(est.tone_tags),
                confidence=est.confidence,
                needs_review=est.needs_review,
            )
        )
    return tuple(estimates)


def cosine(a: tuple[float, ...], b: tuple[float, ...]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    norm = math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b))
    return dot / norm if norm else 0.0


class NewArrivalService:
    def __init__(
        self,
        store: NewArrivalStore,
        collector: NewArrivalCollector,
        profiles: ProfileService,
        gemini: GeminiClient | None = None,
        max_age: timedelta = DEFAULT_MAX_AGE,
        today: Callable[[], date] = date.today,
        now: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self._store = store
        self._collector = collector
        self._profiles = profiles
        self._gemini = gemini
        self.max_age = max_age
        self._today = today
        self._now = now
        self._refresh_lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._answers: OrderedDict[tuple[str, str, str, str], dict[str, Any]] = OrderedDict()

    # ── ①② 수집·색인 ─────────────────────────────────────────────
    def refresh(self) -> NewArrivalSnapshot:
        """다시 수집해 색인을 바꾼다. 실패하면 이전 색인을 지키고 사유만 남긴다(이전도 없으면 예외)."""
        with self._refresh_lock:
            previous = self._store.load()
            today = self._today()
            try:
                result = self._collector.collect(today)
            except ExternalServiceError as exc:
                if previous is None:
                    raise
                previous.last_error = str(exc)
                self._store.save(previous)
                return previous
            snapshot = self._build(result, today, previous)
            self._store.save(snapshot)
            self._answers.clear()
            return snapshot

    def _build(
        self, result: CollectResult, today: date, previous: NewArrivalSnapshot | None
    ) -> NewArrivalSnapshot:
        seen_dates = [d for a in result.arrivals if (d := parse_date(a.seen_date))]
        window_to = min(today, max(seen_dates)) if seen_dates else today
        window_from = window_to - timedelta(days=WINDOW_DAYS)
        excluded: list[dict[str, str]] = []
        seen: set[str] = set()
        kept: list[tuple[str, NewArrival, tuple[NewArrivalShade, ...], str]] = []
        for arrival in result.arrivals:
            label = f"{arrival.brand} {arrival.name}"
            ident = doc_id(arrival)
            if ident in seen:
                continue
            seen.add(ident)
            if arrival.launched_at is None:
                excluded.append({"name": label, "reason": "출시일 미확인"})
                continue
            if not window_from <= arrival.launched_at <= window_to:
                excluded.append({"name": label, "reason": "출시일이 최근 1개월 밖"})
                continue
            shades = estimate_shades(arrival)
            kept.append((ident, arrival, shades, doc_text(arrival, shades)))

        embed_model = self._gemini.embed_model if self._gemini else None
        vectors: list[tuple[float, ...] | None] = [None] * len(kept)
        last_error = None
        if self._gemini and kept:
            # 본문이 같고 모델이 같으면 이전 임베딩을 다시 쓴다(24시간 갱신 때 호출을 줄임).
            reuse = {}
            if previous and previous.embed_model == embed_model:
                reuse = {d.text: d.embedding for d in previous.docs if d.embedding}
            missing = [i for i, (_, _, _, text) in enumerate(kept) if text not in reuse]
            for i, (_, _, _, text) in enumerate(kept):
                vectors[i] = reuse.get(text)
            if missing:
                try:
                    fresh = self._gemini.embed([kept[i][3] for i in missing], DOCUMENT)
                    for i, vector in zip(missing, fresh, strict=True):
                        vectors[i] = vector
                except ExternalServiceError as exc:
                    last_error = f"임베딩 실패, 톤 색차로만 찾습니다: {exc}"
        docs = [
            NewArrivalDoc(id=ident, arrival=arrival, shades=shades, text=text, embedding=vector)
            for (ident, arrival, shades, text), vector in zip(kept, vectors, strict=True)
        ]
        docs.sort(key=lambda d: d.arrival.launched_at or date.min, reverse=True)
        return NewArrivalSnapshot(
            updated_at=self._now(),
            collected_by=self._collector.name,
            window_from=window_from,
            window_to=window_to,
            docs=docs,
            embed_model=embed_model if any(vectors) else None,
            search_queries=result.search_queries,
            excluded=excluded,
            last_error=last_error,
        )

    # ── ⑤ 갱신 주기 ─────────────────────────────────────────────
    def _current(self) -> tuple[NewArrivalSnapshot, bool]:
        """색인을 돌려준다. 없으면 지금 수집하고, 오래됐으면 뒤에서 한 번만 다시 수집한다."""
        snapshot = self._store.load()
        if snapshot is None:
            return self.refresh(), False
        stale = self._now() - snapshot.updated_at > self.max_age
        if stale and not self.refreshing:
            self._thread = threading.Thread(target=self._refresh_quietly, daemon=True)
            self._thread.start()
        return snapshot, stale

    def _refresh_quietly(self) -> None:
        # 이전 색인이 있으면 refresh가 사유만 남기고, 없을 때의 실패는 다음 조회 때 다시 시도한다.
        with contextlib.suppress(ExternalServiceError):
            self.refresh()

    @property
    def refreshing(self) -> bool:
        return self._thread is not None and self._thread.is_alive()

    def wait_for_refresh(self, timeout: float | None = None) -> None:
        if self._thread is not None:
            self._thread.join(timeout)

    # ── ③④ 검색·생성 ─────────────────────────────────────────────
    def _tone(self, user_id: str) -> Tone | None:
        try:
            profile = self._profiles.require(user_id)
        except ProfileRequiredError:
            return None
        return get_tone(profile.tone_id) if profile.tone_id else None

    def recommend(
        self, user_id: str, q: str | None = None, limit: int = 6, lang: str = "ko"
    ) -> dict[str, Any]:
        """lang="en"이면 답변·이유·안내 문구를 영어로 만든다. 순위·점수는 언어와 무관하다."""
        en = lang == "en"
        snapshot, stale = self._current()
        tone = self._tone(user_id)
        query = (q or "").strip() or None
        query_vec = None
        notes: list[str] = []
        if query and self._gemini and snapshot.embed_model:
            try:
                query_vec = self._gemini.embed([query], QUERY)[0]
            except ExternalServiceError:
                notes.append(
                    "Question search (embedding) failed, so picks are by tone color distance only."
                    if en
                    else "질문 검색(임베딩)에 실패해 톤 색차로만 골랐어요."
                )
        elif query:
            notes.append(
                "Question search (embedding) is unavailable, so picks are by tone color distance only."
                if en
                else "질문 검색(임베딩)을 쓸 수 없어 톤 색차로만 골랐어요."
            )

        scale = RecommendationConfig.delta_e_scale
        ranked = []
        for doc in snapshot.docs:
            components: dict[str, float] = {}
            best = None
            picks: tuple[str, ...] = ()
            tone_score = None
            if tone is not None:
                # 자료에 내 계절 추천 호수가 있으면 그 호수들 중에서, 없으면 전체 호수에서 가장 가까운 색
                picks = doc.arrival.season_picks.get(tone.season.value, ())
                pool = [s for s in doc.shades if s.name in picks] or list(doc.shades)
                if pool:
                    best = min(
                        ((s, min(delta_e_2000(s.lab, a) for a in tone.lip_anchors)) for s in pool),
                        key=lambda pair: pair[1],
                    )
                    components["tone"] = round(closeness(best[1], scale), 4)
                components["season_pick"] = 1.0 if picks else 0.0
                tone_score = (1 - PICK_WEIGHT) * components.get(
                    "tone", 0.0
                ) + PICK_WEIGHT * components["season_pick"]
            if query_vec is not None and doc.embedding is not None:
                components["query"] = round(max(0.0, cosine(query_vec, doc.embedding)), 4)
            if "query" in components and tone_score is not None:
                score = QUERY_WEIGHT * components["query"] + (1 - QUERY_WEIGHT) * tone_score
            else:
                score = components.get("query", tone_score or 0.0)
            ranked.append((round(score, 4), doc, best, components, picks))
        ranked.sort(key=lambda r: (r[0], r[1].arrival.launched_at or date.min), reverse=True)
        top = ranked[:limit]
        items = [
            _item_view(doc, b, comps, score, tone, picks, lang)
            for score, doc, b, comps, picks in top
        ]
        answer = self._answer(snapshot, tone, query, [r[1] for r in top], lang) if query else None
        return {
            "category": "lip",
            "context": "new_arrivals",
            "tone": None if tone is None else {"id": tone.id, "label": tone_label(tone, lang)},
            "lang": "en" if en else "ko",
            "query": query,
            "window": {
                "from": snapshot.window_from.isoformat(),
                "to": snapshot.window_to.isoformat(),
            },
            "data_age_days": (self._today() - snapshot.window_to).days,
            "updated_at": snapshot.updated_at.isoformat(),
            "collected_by": snapshot.collected_by,
            "stale": stale,
            "refreshing": self.refreshing,
            "last_error": snapshot.last_error,
            "search_queries": list(snapshot.search_queries),
            "total": len(snapshot.docs),
            "excluded_count": len(snapshot.excluded),
            "items": items,
            "answer": answer,
            "notes": notes,
            "note": (
                "Shade colors are estimated from name keywords, and prices are as of the "
                "checked date. Items sold outside Olive Young open as external links."
                if en
                else "호수 색은 이름 키워드로 추정한 값이고, 가격은 확인일 기준이에요. "
                "올리브영 외 판매처 상품은 외부 링크로 열려요."
            ),
        }

    def _answer(
        self,
        snapshot: NewArrivalSnapshot,
        tone: Tone | None,
        query: str,
        docs: list[NewArrivalDoc],
        lang: str = "ko",
    ) -> dict[str, Any]:
        key = (snapshot.updated_at.isoformat(), tone.id if tone else "", query, lang)
        if key in self._answers:
            self._answers.move_to_end(key)
            return self._answers[key]
        context = docs[:ANSWER_DOCS]
        answer = None
        if self._gemini and context:
            try:
                text = self._gemini.generate(build_answer_prompt(tone, query, context, lang)).text
                if text:
                    cited = sorted({int(n) for n in re.findall(r"\[(\d+)\]", text)})
                    answer = {
                        "text": text,
                        "source": "gemini",
                        "citations": [context[n - 1].id for n in cited if 1 <= n <= len(context)],
                    }
            except ExternalServiceError:
                answer = None
        if answer is None:
            names = ", ".join(f"{d.arrival.brand} {d.arrival.name}" for d in context[:3])
            if lang == "en":
                text = (
                    f"New arrivals closest to your question: {names}."
                    if names
                    else "No new arrivals match your question."
                )
            else:
                text = (
                    f"질문과 가까운 신상은 {names}예요." if names else "조건에 맞는 신상이 없어요."
                )
            answer = {
                "text": text,
                "source": "template",
                "citations": [d.id for d in context[:3]],
            }
            # 일시 장애로 만든 대체 답변은 캐시하지 않는다. 다음 요청에서 Gemini를 다시 부른다.
            return answer
        self._answers[key] = answer
        if len(self._answers) > ANSWER_CACHE_SIZE:
            self._answers.popitem(last=False)
        return answer


def build_answer_prompt(
    tone: Tone | None, query: str, docs: list[NewArrivalDoc], lang: str = "ko"
) -> str:
    """Gemini로 보내는 프롬프트. 톤 이름·질문·상품 자료만 담는다(사용자 ID·진단 수치 없음).

    lang="en"이면 영어로 답하라고 지시한다. 브랜드·상품·호수 이름은 자료 원문(한국어)을 그대로 쓰게 한다.
    """
    material = "\n\n".join(f"[{i}] {doc.text}" for i, doc in enumerate(docs, start=1))
    answer_lang = (
        "영어 2~3문장으로 답한다(브랜드·상품·호수 이름은 자료 원문 그대로 쓴다)"
        if lang == "en"
        else "한국어 2~3문장으로 답한다"
    )
    return (
        f"너는 립 제품 추천 도우미다. 아래 [자료]에 있는 상품만 근거로 질문에 {answer_lang}. "
        "자료에 없는 상품·가격·효능은 만들지 않는다. 언급한 상품 뒤에 [번호]를 붙인다. "
        "호수 색은 이름으로 추정한 값이므로 단정하지 않는다. 자료로 답할 수 없으면 그렇다고 말한다.\n\n"
        f"퍼스널컬러: {tone.label_ko if tone else '미진단'}\n"
        f"질문: {query}\n\n[자료]\n{material}"
    )


def _link(arrival: NewArrival) -> tuple[str, str]:
    """(url, 종류). 상품 페이지가 없으면 올리브영 상품은 올리브영 검색 링크로 대신한다."""
    if arrival.url:
        return arrival.url, "product"
    if arrival.seller == OLIVE_YOUNG:
        return (
            OliveYoungSearchLinkProvider.base_url + quote(f"{arrival.brand} {arrival.name}"),
            "search",
        )
    return "https://www.google.com/search?q=" + quote(
        f"{arrival.seller_name} {arrival.brand} {arrival.name}"
    ), "search"


def _item_view(
    doc: NewArrivalDoc,
    best: tuple[NewArrivalShade, float] | None,
    components: dict[str, float],
    score: float,
    tone: Tone | None,
    picks: tuple[str, ...] = (),
    lang: str = "ko",
) -> dict[str, Any]:
    arrival = doc.arrival
    url, link_kind = _link(arrival)
    external = arrival.seller != OLIVE_YOUNG
    reasons = _reasons(doc, best, components, tone, picks, external, lang)
    return {
        "id": doc.id,
        "brand": arrival.brand,
        "name": arrival.name,
        "price_krw": arrival.price_krw,
        "price_kind": arrival.price_kind,
        "price_is_starting": arrival.price_is_starting,
        "regular_price_krw": arrival.regular_price_krw,
        "price_seen_date": arrival.seen_date,
        "subtype": arrival.subtype,
        "image_url": arrival.image_url,
        "season_picks": list(picks),
        "launched_at": arrival.launched_at.isoformat() if arrival.launched_at else None,
        "seller": arrival.seller,
        "seller_name": arrival.seller_name,
        "external": external,
        "url": url,
        "link_kind": link_kind,
        "sources": list(arrival.sources),
        "collected_by": arrival.collected_by,
        "shades": [
            {
                "name": s.name,
                "hex": s.hex,
                "tone_tags": list(s.tone_tags),
                "lab_source": LAB_SOURCE,
                "needs_review": s.needs_review,
            }
            for s in doc.shades
        ],
        "best_shade": None
        if best is None
        else {"name": best[0].name, "hex": best[0].hex, "delta_e": round(best[1], 2)},
        "score": score,
        "components": components,
        "reasons": reasons,
    }


def _reasons(
    doc: NewArrivalDoc,
    best: tuple[NewArrivalShade, float] | None,
    components: dict[str, float],
    tone: Tone | None,
    picks: tuple[str, ...],
    external: bool,
    lang: str = "ko",
) -> list[str]:
    """추천 이유 문구. 분기는 한 벌이고 lang="en"이면 문구만 영어로 고른다."""
    en = lang == "en"
    arrival = doc.arrival
    reasons = []
    if picks and tone is not None:
        shades = ", ".join(picks[:3])
        season = tone.season.value
        reasons.append(
            f"Listed {SEASON_LABEL_ENGLISH[season]} shades: {shades}"
            if en
            else f"자료의 {SEASON_LABEL[season]} 추천 호수: {shades}"
        )
    if best is not None and tone is not None:
        shade, de = best
        reasons.append(
            f"{shade.name}: ΔE {de:.1f} from the {tone_label(tone, 'en')} lip reference, "
            f"{closeness_word(de, 'en')} (estimated from shade-name keywords)"
            if en
            else f"{shade.name}: {tone.label_ko} 립 기준 색과 ΔE {de:.1f}로 {closeness_word(de)}"
            " (호수명 키워드 추정)"
        )
    elif not doc.shades:
        reasons.append(
            "No color words in the shade or product name, so tone distance is unknown."
            if en
            else "호수명·상품명에 색 단어가 없어 톤 색차를 계산하지 못했어요."
        )
    if "query" in components:
        relevance = f"{components['query']:.2f}"
        reasons.append(
            f"Relevance to your question {relevance}" if en else f"질문과의 관련도 {relevance}"
        )
    if not arrival.price_krw:
        price = "price unverified" if en else "가격 미확인"
    elif en:
        kind = PRICE_KIND_EN.get(arrival.price_kind, arrival.price_kind)
        starting = "from " if arrival.price_is_starting else ""
        price = f"{starting}₩{arrival.price_krw:,} ({kind}, checked {arrival.seen_date})"
    else:
        price = (
            f"{arrival.price_krw:,}원{'~' if arrival.price_is_starting else ''}"
            f"({arrival.price_kind}, {arrival.seen_date} 확인)"
        )
    launched = arrival.launched_at.isoformat() if arrival.launched_at else None
    if en:
        launched_text = f"Launched {launched}" if launched else "Launch date unverified"
    else:
        launched_text = f"{launched or '출시일 미확인'} 출시"
    reasons.append(f"{launched_text} · {price}")
    if en:
        seller = (
            f"Sold by {arrival.seller_name} · external link" if external else "Sold at Olive Young"
        )
    else:
        seller = f"외부 판매처({arrival.seller_name}) · 외부 링크" if external else "올리브영 판매"
    reasons.append(seller)
    return reasons
