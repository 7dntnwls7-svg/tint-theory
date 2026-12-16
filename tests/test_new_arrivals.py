"""신상 립 RAG(`services/new_arrivals.py`) — 네트워크 없이 가짜 Gemini로 확인한다."""

from __future__ import annotations

import io
import json
import urllib.error
from dataclasses import replace
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from conftest import CAMERA_METRICS
from tint_theory.api.app import create_app
from tint_theory.api.deps import build_container
from tint_theory.catalog.loader import load_new_arrivals
from tint_theory.models import NewArrival
from tint_theory.repositories.new_arrivals import InMemoryNewArrivalStore, JsonNewArrivalStore
from tint_theory.services.errors import ExternalServiceError
from tint_theory.services.gemini import QUERY, GeminiAnswer, GeminiClient, WebSource
from tint_theory.services.new_arrivals import (
    CollectResult,
    GeminiSearchCollector,
    parse_json_array,
)
from tint_theory.services.recommendation import closeness_word

TODAY = date(2026, 12, 11)
USER = {"X-User-Id": "user_rag"}
URL = "/recommendations?category=lip&context=new_arrivals"
PARAMS = {"category": "lip", "context": "new_arrivals"}  # params=를 주면 URL 쿼리는 무시된다


def arrival(brand, name, shades, launched, seller="oliveyoung", url=None, price=12000):
    return NewArrival(
        brand=brand,
        name=name,
        shades=tuple(shades),
        price_krw=price,
        price_kind="정가",
        launched_at=launched,
        seller=seller,
        seller_name="올리브영" if seller == "oliveyoung" else "무신사 뷰티",
        url=url,
        sources=("https://example.com/news",),
        seen_date="2026-12-11",
        collected_by="seed_file",
    )


ARRIVALS = [
    arrival("웜브랜드", "코랄 틴트", ["01 코랄 피치", "02 살구 브릭"], date(2026, 12, 1)),
    arrival(
        "쿨브랜드",
        "로즈 글로스",
        ["01 쿨 핑크", "02 라벤더 로즈"],
        date(2026, 12, 5),
        seller="other",
        url="https://brand.example/rose",
    ),
    arrival("무색브랜드", "립 오일", [], date(2026, 11, 20)),
    arrival("옛날브랜드", "레드 립스틱", ["레드"], date(2026, 9, 1)),  # 1개월 밖
    arrival("날짜없음", "누드 립", ["누드"], None),  # 출시일 미확인
    arrival("웜브랜드", "코랄 틴트", ["01 코랄 피치"], date(2026, 12, 1)),  # 중복
]


class FakeCollector:
    name = "seed_file"

    def __init__(self, arrivals=ARRIVALS, fail=False):
        self.arrivals = list(arrivals)
        self.fail = fail
        self.calls = 0

    def collect(self, today):
        self.calls += 1
        if self.fail:
            raise ExternalServiceError("수집 실패")
        return CollectResult(list(self.arrivals))


class FakeGemini:
    """키워드로 결정적인 벡터를 만든다: [웜, 쿨, 글로스]."""

    embed_model = "fake-embed"

    def __init__(self, answer="코랄 틴트[1]가 잘 어울려요.", fail_generate=False, fail_embed=False):
        self.answer = answer
        self.fail_generate = fail_generate
        self.fail_embed = fail_embed
        self.prompts: list[str] = []
        self.embedded: list[tuple[str, str]] = []

    def embed(self, texts, task):
        if self.fail_embed:
            raise ExternalServiceError("임베딩 실패")
        out = []
        for text in texts:
            self.embedded.append((task, text))
            out.append(
                (
                    1.0 if ("코랄" in text or "웜" in text) else 0.0,
                    1.0 if ("로즈" in text or "쿨" in text or "핑크" in text) else 0.0,
                    1.0 if ("글로스" in text or "광" in text) else 0.1,
                )
            )
        return out

    def generate(self, prompt, *, search=False, temperature=0.2):
        self.prompts.append(prompt)
        if self.fail_generate:
            raise ExternalServiceError("생성 실패")
        return GeminiAnswer(text=self.answer)


class Clock:
    def __init__(self):
        self.now = datetime(2026, 12, 11, 9, 0, tzinfo=UTC)

    def __call__(self):
        return self.now


def make_client(collector=None, gemini=None, store=None, clock=None):
    container = build_container(
        new_arrival_store=store or InMemoryNewArrivalStore(),
        new_arrival_collector=collector or FakeCollector(),
        gemini=gemini,
    )
    service = container.new_arrivals
    service._today = lambda: TODAY
    if clock is not None:
        service._now = clock
    return TestClient(create_app(container)), container


def diagnose(client, tone_id):
    response = client.post(
        "/diagnoses",
        headers=USER,
        json={
            "type": "personal_color",
            "method": "camera",
            "metrics": {**CAMERA_METRICS, "tone_id": tone_id},
            "consent": True,
        },
    )
    assert response.status_code == 201, response.text


# ── 시드 파일 ─────────────────────────────────────────────────────


CSV_HEADER = (
    "카테고리그룹,세부카테고리,판매시작일,브랜드,상품명,정가,현재가,상품코드,상품링크,이미지,"
    "옵션(호수),추천 퍼스널컬러,톤별 추천 호수,바우만 태그,피부 고민 키워드"
)


def test_load_new_arrivals_parses_oliveyoung_csv(tmp_path: Path):
    path = tmp_path / "seed.csv"
    rows = [
        '립,립틴트,2026-11-27,롬앤,[NEW][어워즈] 롬앤 쥬시 틴트,"13,000원 ~","8,900원 ~",A1,'
        "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=A1,https://img/1.jpg,"
        "[어워즈기획] 03 베어 그레이프 | [NEW] 45 밀크 베리 | [쿠로미 기획] 03 베어 그레이프,"
        '여름 쿨톤 / 겨울 쿨톤,"여름 쿨톤: [어워즈기획] 03 베어 그레이프 ; 겨울 쿨톤: [NEW] 45 밀크 베리",,',
        '스킨케어,토너,2026-11-20,브랜드,토너,"10,000원","9,000원",S1,https://x,https://i,,,,,',
        '립,컬러립밤,2026-11-18,비레디,비레디 트루톤 립밤 3g,"9,000원","9,000원",B1,'
        "https://www.oliveyoung.co.kr/x,https://img/2.jpg,,,,,",
    ]
    path.write_text("\n".join([CSV_HEADER, *rows]) + "\n", encoding="utf-8")
    first, second = load_new_arrivals(path, seen_date="2026-11-30")
    assert first.name == "쥬시 틴트"  # 판촉 태그와 앞쪽 브랜드명을 뗀다
    assert first.shades == ("03 베어 그레이프", "45 밀크 베리")  # 태그를 떼고 중복 제거
    assert (first.price_krw, first.regular_price_krw, first.price_is_starting) == (
        8900,
        13000,
        True,
    )
    assert first.price_kind == "할인가" and first.seller == "oliveyoung"
    assert first.season_picks == {"summer": ("03 베어 그레이프",), "winter": ("45 밀크 베리",)}
    assert first.image_url == "https://img/1.jpg" and first.product_code == "A1"
    assert first.subtype == "립틴트" and first.seen_date == "2026-11-30"
    assert second.price_kind == "정가" and second.shades == () and second.season_picks == {}


def test_repository_seed_file_is_valid():
    """저장소의 신상 CSV(올리브영 신상 목록 복사본): 립 행은 모두 링크·출시일·출처가 있다."""
    items = load_new_arrivals()
    assert len(items) >= 30, "data/new_arrivals_source.csv의 립 행이 너무 적다"
    for item in items:
        assert item.url and "oliveyoung.co.kr" in item.url, item.name
        assert item.launched_at is not None and item.sources, item.name
        assert set(item.season_picks) <= {"spring", "summer", "autumn", "winter"}


def test_seed_window_is_anchored_to_collection_date():
    """수집일(11/30) 기준 최근 1개월. 오늘(12/11) 기준으로 자르지 않는다."""
    _, container = make_client(collector=SeedFileCollectorForTest())
    snapshot = container.new_arrivals.refresh()
    assert snapshot.window_to == date(2026, 11, 30)
    assert snapshot.window_from == date(2026, 10, 30)
    assert len(snapshot.docs) == len(load_new_arrivals())  # 모두 10/30~11/27 판매 시작
    assert all(d.arrival.image_url for d in snapshot.docs)


class SeedFileCollectorForTest:
    name = "seed_file"

    def collect(self, today):
        return CollectResult(load_new_arrivals())


def test_season_picks_lead_ranking_and_reasons():
    picked = NewArrival(
        **{
            **ARRIVALS[2].__dict__,
            "name": "추천 오일",
            "shades": ("01 모브",),
            "season_picks": {"summer": ("01 모브",)},
        }
    )
    client, _ = make_client(collector=FakeCollector([*ARRIVALS[:2], picked]))
    diagnose(client, "summer_light")
    items = client.get(URL, headers=USER).json()["items"]
    by_name = {i["name"]: i for i in items}
    assert by_name["추천 오일"]["season_picks"] == ["01 모브"]
    assert by_name["추천 오일"]["components"]["season_pick"] == 1.0
    assert by_name["추천 오일"]["reasons"][0].startswith("자료의 여름 쿨 추천 호수")
    assert items[0]["name"] == "추천 오일"


# ── 색인 ─────────────────────────────────────────────────────────


def test_refresh_filters_window_dedupes_and_embeds():
    gemini = FakeGemini()
    _, container = make_client(gemini=gemini)
    snapshot = container.new_arrivals.refresh()
    names = [d.arrival.name for d in snapshot.docs]
    assert names == [
        "로즈 글로스",
        "코랄 틴트",
        "립 오일",
    ]  # 최신 출시순, 중복·기간 밖·날짜 없음 제외
    reasons = {e["name"]: e["reason"] for e in snapshot.excluded}
    assert reasons["옛날브랜드 레드 립스틱"] == "출시일이 최근 1개월 밖"
    assert reasons["날짜없음 누드 립"] == "출시일 미확인"
    assert snapshot.window_from == TODAY - timedelta(days=31)
    coral = next(d for d in snapshot.docs if d.arrival.name == "코랄 틴트")
    assert {"warm", "spring"} <= set(coral.shades[0].tone_tags)
    oil = next(d for d in snapshot.docs if d.arrival.name == "립 오일")
    assert oil.shades == ()  # 색 단어가 없으면 색을 추정하지 않는다
    assert all(d.embedding for d in snapshot.docs) and snapshot.embed_model == "fake-embed"


def test_refresh_reuses_embeddings_when_text_unchanged():
    gemini = FakeGemini()
    _, container = make_client(gemini=gemini)
    container.new_arrivals.refresh()
    first = len(gemini.embedded)
    container.new_arrivals.refresh()
    assert len(gemini.embedded) == first


def test_refresh_without_gemini_has_no_embeddings():
    _, container = make_client(gemini=None)
    snapshot = container.new_arrivals.refresh()
    assert snapshot.embed_model is None and all(d.embedding is None for d in snapshot.docs)


def test_refresh_keeps_previous_snapshot_when_collect_fails():
    collector = FakeCollector()
    _, container = make_client(collector=collector)
    container.new_arrivals.refresh()
    collector.fail = True
    snapshot = container.new_arrivals.refresh()
    assert len(snapshot.docs) == 3 and snapshot.last_error == "수집 실패"


def test_first_collect_failure_is_503():
    client, _ = make_client(collector=FakeCollector(fail=True))
    response = client.get(URL, headers=USER)
    assert response.status_code == 503


def test_json_store_roundtrip(tmp_path: Path):
    store = JsonNewArrivalStore(tmp_path / "index.json")
    _, container = make_client(gemini=FakeGemini(), store=store)
    saved = container.new_arrivals.refresh()
    loaded = JsonNewArrivalStore(tmp_path / "index.json").load()
    assert loaded == saved
    data = json.loads((tmp_path / "index.json").read_text(encoding="utf-8"))
    assert "user" not in json.dumps(data)  # 색인에는 사용자 정보가 없다


def test_json_store_ignores_broken_file(tmp_path: Path):
    path = tmp_path / "index.json"
    path.write_text("{broken", encoding="utf-8")
    assert JsonNewArrivalStore(path).load() is None


# ── API ──────────────────────────────────────────────────────────


def test_api_without_diagnosis_lists_latest_first():
    client, _ = make_client()
    response = client.get(URL, headers=USER)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["context"] == "new_arrivals" and body["tone"] is None
    assert [i["name"] for i in body["items"]] == ["로즈 글로스", "코랄 틴트", "립 오일"]
    assert body["window"] == {"from": "2026-11-10", "to": "2026-12-11"}
    assert body["answer"] is None and body["total"] == 3 and body["excluded_count"] == 2


def test_api_marks_external_sellers_and_links():
    client, _ = make_client()
    items = {i["name"]: i for i in client.get(URL, headers=USER).json()["items"]}
    rose, coral = items["로즈 글로스"], items["코랄 틴트"]
    assert rose["external"] is True and rose["url"] == "https://brand.example/rose"
    assert rose["link_kind"] == "product"
    assert "외부 링크" in rose["reasons"][-1]
    assert coral["external"] is False and coral["link_kind"] == "search"
    assert coral["url"].startswith("https://www.oliveyoung.co.kr/store/search/")
    assert all(s["lab_source"] == "keyword_estimate" for s in coral["shades"])


@pytest.mark.parametrize(
    ("tone_id", "first"), [("spring_bright", "코랄 틴트"), ("summer_light", "로즈 글로스")]
)
def test_api_ranks_by_tone(tone_id, first):
    client, _ = make_client()
    diagnose(client, tone_id)
    body = client.get(URL, headers=USER).json()
    assert body["tone"]["id"] == tone_id
    assert body["items"][0]["name"] == first
    top = body["items"][0]
    assert top["best_shade"]["delta_e"] >= 0 and "ΔE" in top["reasons"][0]
    assert body["items"][-1]["name"] == "립 오일"  # 색을 모르는 상품은 뒤로


def test_api_question_uses_embeddings_and_grounded_answer():
    gemini = FakeGemini()
    client, _ = make_client(gemini=gemini)
    diagnose(client, "spring_bright")
    response = client.get(
        "/recommendations", params={**PARAMS, "q": "쿨한 핑크 글로스 있어?"}, headers=USER
    )
    body = response.json()
    assert body["items"][0]["name"] == "로즈 글로스"  # 질문 유사도가 톤보다 크게 반영된다
    assert body["items"][0]["components"].keys() == {"tone", "season_pick", "query"}
    assert body["answer"]["source"] == "gemini"
    assert body["answer"]["citations"] == [body["items"][0]["id"]]
    assert (QUERY, "쿨한 핑크 글로스 있어?") in gemini.embedded


def test_answer_prompt_sends_only_tone_label_and_question():
    gemini = FakeGemini()
    client, _ = make_client(gemini=gemini)
    diagnose(client, "spring_bright")
    client.get("/recommendations", params={**PARAMS, "q": "데일리 립 추천"}, headers=USER)
    (prompt,) = gemini.prompts
    assert "봄 웜 브라이트" in prompt and "데일리 립 추천" in prompt
    assert "user_rag" not in prompt
    for value in CAMERA_METRICS.values():  # 진단 수치는 보내지 않는다
        if isinstance(value, float):
            assert f"{value}" not in prompt.split("[자료]")[0]


def test_answer_is_cached_per_tone_and_question():
    gemini = FakeGemini()
    client, _ = make_client(gemini=gemini)
    for _ in range(3):
        client.get("/recommendations", params={**PARAMS, "q": "글로스"}, headers=USER)
    assert len(gemini.prompts) == 1


def test_answer_falls_back_to_template_when_gemini_fails():
    client, _ = make_client(gemini=FakeGemini(fail_generate=True))
    body = client.get("/recommendations", params={**PARAMS, "q": "글로스"}, headers=USER).json()
    assert body["answer"]["source"] == "template"
    assert body["answer"]["citations"]


def test_failed_answer_is_not_cached_and_retries_next_time():
    gemini = FakeGemini(fail_generate=True)
    client, _ = make_client(gemini=gemini)
    first = client.get("/recommendations", params={**PARAMS, "q": "글로스"}, headers=USER).json()
    assert first["answer"]["source"] == "template"
    gemini.fail_generate = False  # 일시 장애가 풀렸다
    second = client.get("/recommendations", params={**PARAMS, "q": "글로스"}, headers=USER).json()
    assert second["answer"]["source"] == "gemini"
    client.get("/recommendations", params={**PARAMS, "q": "글로스"}, headers=USER)
    assert len(gemini.prompts) == 2  # 성공한 답변부터는 캐시된다


def test_question_without_embeddings_notes_tone_only():
    client, _ = make_client(gemini=None)
    body = client.get("/recommendations", params={**PARAMS, "q": "글로스"}, headers=USER).json()
    assert body["notes"] and body["answer"]["source"] == "template"


def test_stale_index_answers_immediately_and_refreshes_in_background():
    collector = FakeCollector()
    clock = Clock()
    client, container = make_client(collector=collector, clock=clock)
    first = client.get(URL, headers=USER).json()
    assert first["stale"] is False and collector.calls == 1
    clock.now += timedelta(hours=25)
    second = client.get(URL, headers=USER).json()
    assert second["stale"] is True and second["updated_at"] == first["updated_at"]
    container.new_arrivals.wait_for_refresh(5)
    assert collector.calls == 2
    third = client.get(URL, headers=USER).json()
    assert third["stale"] is False and third["updated_at"] != first["updated_at"]


def test_english_answer_reasons_and_labels():
    gemini = FakeGemini(answer="Coral Tint[1] suits you.")
    client, _ = make_client(gemini=gemini)
    diagnose(client, "spring_bright")
    body = client.get(
        "/recommendations", params={**PARAMS, "q": "daily lip", "lang": "en"}, headers=USER
    ).json()
    assert body["lang"] == "en" and body["tone"]["label"] == "Spring Warm Bright"
    assert body["answer"]["source"] == "gemini"
    (prompt,) = gemini.prompts
    assert "영어 2~3문장" in prompt and "daily lip" in prompt
    coral = next(i for i in body["items"] if i["name"] == "코랄 틴트")  # 상품 이름은 원문
    assert any("ΔE" in r and "Spring Warm Bright" in r for r in coral["reasons"])
    assert coral["reasons"][-1] == "Sold at Olive Young"
    ko = client.get("/recommendations", params={**PARAMS, "q": "daily lip"}, headers=USER).json()
    assert [i["id"] for i in ko["items"]] == [i["id"] for i in body["items"]]  # 순위는 언어와 무관
    assert "external links" in body["note"]
    korean = [r for item in body["items"] for r in item["reasons"]] + [body["note"]]
    for text in korean:  # 이유·안내 문구 자체는 영어(호수 이름만 원문)
        assert not any(word in text for word in ("출시", "가격", "판매", "추정", "관련도"))


def test_english_answer_is_cached_separately_and_template_is_english():
    gemini = FakeGemini(fail_generate=True)
    client, _ = make_client(gemini=gemini)
    ko = client.get("/recommendations", params={**PARAMS, "q": "글로스"}, headers=USER).json()
    en = client.get(
        "/recommendations", params={**PARAMS, "q": "글로스", "lang": "en"}, headers=USER
    ).json()
    assert ko["answer"]["text"].startswith("질문과 가까운 신상은")
    assert en["answer"]["text"].startswith("New arrivals closest to your question")
    assert len(gemini.prompts) == 2  # 언어마다 따로 만든다
    no_embed = make_client(gemini=None)[0]
    notes = no_embed.get(
        "/recommendations", params={**PARAMS, "q": "gloss", "lang": "en"}, headers=USER
    ).json()["notes"]
    assert notes and notes[0].startswith("Question search")


def test_english_reasons_price_and_without_tone():
    starting = replace(ARRIVALS[0], price_kind="할인가", price_is_starting=True)
    client, _ = make_client(collector=FakeCollector([starting]))
    (item,) = client.get(URL, params={**PARAMS, "lang": "en"}, headers=USER).json()["items"]
    assert (
        item["reasons"][-2] == "Launched 2026-12-01 · from ₩12,000 (sale price, checked 2026-12-11)"
    )
    assert not any("ΔE" in r for r in item["reasons"])  # 진단 전에는 톤 색차 이유가 없다


@pytest.mark.parametrize(
    ("de", "word"), [(10, "close"), (20, "a fair match"), (30, "a distant match")]
)
def test_closeness_word_english(de, word):
    assert closeness_word(de, "en") == word


def test_default_language_is_korean():
    client, _ = make_client()
    body = client.get(URL, headers=USER).json()
    assert body["lang"] == "ko" and body["items"][0]["reasons"][-1].endswith("외부 링크")


def test_new_arrivals_validation():
    client, _ = make_client()
    bad_category = client.get(
        "/recommendations?category=skincare&context=new_arrivals", headers=USER
    )
    assert bad_category.status_code == 422
    q_elsewhere = client.get("/recommendations?category=lip&context=tone&q=x", headers=USER)
    assert q_elsewhere.status_code == 422
    too_long = client.get("/recommendations", params={**PARAMS, "q": "가" * 201}, headers=USER)
    assert too_long.status_code == 422
    bad_lang = client.get("/recommendations", params={**PARAMS, "lang": "ja"}, headers=USER)
    assert bad_lang.status_code == 422
    en_elsewhere = client.get("/recommendations?category=lip&context=tone&lang=en", headers=USER)
    assert en_elsewhere.status_code == 422


# ── Gemini 수집기·클라이언트 ───────────────────────────────────────


def test_parse_json_array_from_fenced_or_bare_text():
    assert parse_json_array('앞말\n```json\n[{"a": 1}]\n```\n뒷말') == [{"a": 1}]
    assert parse_json_array('결과: [{"a": 2}, 3]') == [{"a": 2}]
    assert parse_json_array("JSON 없음") == []


def test_gemini_search_collector_builds_arrivals():
    text = """```json
[{"brand": "롬앤", "name": "글로스", "shades": ["01 핑크"], "price_krw": 13000,
  "launched_at": "2026-12-02", "seller": "올리브영", "url": "javascript:alert(1)"},
 {"brand": "", "name": "이름만"},
 {"brand": "B", "name": "틴트", "launched_at": "2026-12", "seller": "무신사 뷰티", "price_krw": "비쌈"}]
```"""

    class SearchGemini:
        def generate(self, prompt, *, search=False, temperature=0.2):
            assert search is True and "2026-11-10" in prompt
            return GeminiAnswer(
                text=text,
                sources=(WebSource("기사", "https://vertexaisearch.example/1"),),
                search_queries=("올리브영 신상 립",),
            )

    result = GeminiSearchCollector(SearchGemini()).collect(TODAY)
    first, second = result.arrivals
    assert first.url is None  # https가 아닌 주소는 버린다
    assert first.seller == "oliveyoung" and first.collected_by == "gemini_google_search"
    assert first.sources == ("https://vertexaisearch.example/1",)
    assert second.seller == "other" and second.price_krw is None and second.launched_at is None
    assert result.search_queries == ("올리브영 신상 립",)


def test_gemini_search_collector_raises_when_nothing_parsed():
    class Empty:
        def generate(self, prompt, *, search=False, temperature=0.2):
            return GeminiAnswer(text="찾지 못했어요")

    with pytest.raises(ExternalServiceError):
        GeminiSearchCollector(Empty()).collect(TODAY)


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.close()


def test_gemini_client_sends_key_in_header_and_parses_grounding():
    seen = {}

    def opener(request, timeout):
        seen["url"] = request.full_url
        seen["headers"] = dict(request.header_items())
        seen["body"] = json.loads(request.data)
        payload = {
            "candidates": [
                {
                    "content": {"parts": [{"text": "생각", "thought": True}, {"text": "답"}]},
                    "groundingMetadata": {
                        "webSearchQueries": ["q1"],
                        "groundingChunks": [{"web": {"uri": "https://s", "title": "t"}}, {}],
                    },
                }
            ]
        }
        return FakeResponse(json.dumps(payload).encode())

    client = GeminiClient("secret-key", model="m", opener=opener)
    answer = client.generate("질문", search=True)
    assert answer.text == "답" and answer.search_queries == ("q1",)
    assert answer.sources == (WebSource("t", "https://s"),)
    assert "secret-key" not in seen["url"]
    assert seen["headers"]["X-goog-api-key"] == "secret-key"
    assert seen["body"]["tools"] == [{"google_search": {}}]
    assert "secret-key" not in repr(client)


@pytest.mark.parametrize("code", [403, 429, 500])
def test_gemini_client_errors_do_not_leak_key(code):
    def opener(request, timeout):
        raise urllib.error.HTTPError(request.full_url, code, "err", {}, io.BytesIO(b"secret-key"))

    with pytest.raises(ExternalServiceError) as info:
        GeminiClient("secret-key", opener=opener).generate("x")
    assert "secret-key" not in str(info.value) and str(code) in str(info.value)


def test_gemini_client_embed_batches_and_checks_count():
    calls = []

    def opener(request, timeout):
        body = json.loads(request.data)
        calls.append(len(body["requests"]))
        assert body["requests"][0]["taskType"] == QUERY
        return FakeResponse(
            json.dumps({"embeddings": [{"values": [0.1, 0.2]}] * len(body["requests"])}).encode()
        )

    vectors = GeminiClient("k", opener=opener).embed([f"t{i}" for i in range(150)], QUERY)
    assert len(vectors) == 150 and calls == [100, 50]


def test_gemini_client_from_env(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assert GeminiClient.from_env() is None
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    monkeypatch.setenv("GEMINI_MODEL", "custom")
    client = GeminiClient.from_env()
    assert client is not None and client.model == "custom"
