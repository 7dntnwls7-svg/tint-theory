// 신상 립 검색(RAG): 홈 상단 검색 버튼에서 연다. Figma에 질문 입력 화면이 없어 기존 컴포넌트(NavBar·칩·카드)로 구성했다.
// 질문은 GET /recommendations?context=new_arrivals&q=…&lang=… 로 보내고, 서버가 신상 색인에서 찾은 상품과
// Gemini 근거 답변([번호] 인용)을 돌려준다. 사용자 ID·진단 수치는 Gemini로 가지 않는다(서버 규칙).
import { useState, type FormEvent } from "react";
import iconSearch from "../assets/figma/icon-search.svg";
import { api, type NewArrivalItem, type NewArrivalsResponse } from "../api/client";
import { BottomNav } from "../components/BottomNav";
import { NavBar } from "../components/NavBar";
import { locale, tx } from "../lib/i18n";
import { navigate } from "../lib/router";

const QUERY_MAX = 200; // 서버 q 최대 길이
const RESULT_COUNT = 6;

const suggestions = () => [
  tx("데일리로 쓰기 좋은 촉촉한 틴트", "A hydrating tint for everyday"),
  tx("쿨톤에 어울리는 핑크 글로스", "Pink gloss for cool tones"),
  tx("코랄 계열 컬러 립밤", "Coral tinted lip balm"),
  tx("1만원대 MLBB 립", "MLBB lip around ₩10,000–20,000"),
];

function price(item: NewArrivalItem): string {
  if (!item.price_krw) return tx("가격 미확인", "Price unverified");
  const amount = item.price_krw.toLocaleString(locale());
  return tx(`${amount}원${item.price_is_starting ? "~" : ""}`, `${item.price_is_starting ? "from " : ""}₩${amount}`);
}

function ResultCard({ item, cite }: { item: NewArrivalItem; cite: number | null }) {
  const [broken, setBroken] = useState(false);
  const swatch = item.best_shade?.hex ?? item.shades[0]?.hex ?? "#f3eee9";
  return (
    <a href={item.url} target="_blank" rel="noopener noreferrer" className="card search-item">
      {item.image_url && !broken ? (
        <img src={item.image_url} alt="" className="search-item__thumb" referrerPolicy="no-referrer" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <span className="search-item__thumb" style={{ background: swatch }} aria-hidden />
      )}
      <span className="grow stack-4">
        <span className="row" style={{ gap: 6 }}>
          {cite !== null && <span className="pill pill--ink">[{cite}]</span>}
          <span className="t-caption-m c-sub nowrap">{item.brand}</span>
        </span>
        <span className="t-small-b">{item.name}</span>
        <span className="row t-caption" style={{ gap: 6 }}>
          {item.best_shade && <span className="search-item__dot" style={{ background: item.best_shade.hex }} aria-hidden />}
          <span>{price(item)}</span>
          {item.external && <span className="c-muted">· {tx("외부 링크 ↗", "External ↗")}</span>}
        </span>
        {item.reasons.slice(0, 2).map((reason) => (
          <span key={reason} className="t-micro c-sub">
            {reason}
          </span>
        ))}
      </span>
    </a>
  );
}

export function Search() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<NewArrivalsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = (text: string) => {
    const q = text.trim().slice(0, QUERY_MAX);
    if (!q || loading) return;
    setQuery(q);
    setLoading(true);
    setError(null);
    setResult(null);
    api
      .newArrivals(RESULT_COUNT, q)
      .then(setResult)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : tx("검색하지 못했어요.", "Search failed.")))
      .finally(() => setLoading(false));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    ask(query);
  };

  // 답변의 [번호]는 서버가 넘긴 상위 자료 순서(=items 순서)다. 인용된 상품에 같은 번호를 단다.
  const citeOf = (item: NewArrivalItem): number | null => {
    if (!result?.answer?.citations.includes(item.id)) return null;
    return result.items.indexOf(item) + 1;
  };

  return (
    <>
      <div className="screen screen--with-nav">
        <NavBar title={tx("신상 립 검색", "Search new lips")} onBack={() => navigate("/")} />
        <div className="body stack-24">
          <section className="stack-8">
            <p className="t-eyebrow">AI SEARCH · NEW ARRIVALS</p>
            <p className="t-body c-sub">
              {tx(
                "최근 한 달 올리브영 신상 립 중에서 질문과 내 톤에 맞는 상품을 찾아 근거와 함께 알려 드려요.",
                "Ask about this month’s new Olive Young lips. We find matches for your question and tone, with sources.",
              )}
            </p>
          </section>

          <form className="search-box card" role="search" onSubmit={onSubmit}>
            <input
              type="search"
              value={query}
              maxLength={QUERY_MAX}
              placeholder={tx("예: 쿨톤에 어울리는 글로스", "e.g. gloss for cool tones")}
              aria-label={tx("검색어", "Search query")}
              enterKeyHint="search"
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit" aria-label={tx("검색", "Search")} disabled={!query.trim() || loading}>
              <img src={iconSearch} alt="" className="icon-20" />
            </button>
          </form>

          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {suggestions().map((text) => (
              <button key={text} type="button" className="chip chip--filter" disabled={loading} onClick={() => ask(text)}>
                {text}
              </button>
            ))}
          </div>

          {/* 스크린리더가 읽도록 live 영역은 항상 그려 두고 안의 문구만 바꾼다. */}
          <div role="status" aria-live="polite" className="t-small c-sub">
            {loading
              ? tx("신상 색인에서 찾고 답을 만드는 중이에요…", "Searching new arrivals and writing an answer…")
              : result
                ? tx(`신상 ${result.items.length}개를 찾았어요.`, `Found ${result.items.length} new arrivals.`)
                : ""}
          </div>
          {error && (
            <p className="error-box" role="alert">
              {error}
            </p>
          )}

          {result && !loading && (
            <section className="stack-16">
              {result.answer && (
                <div className="ai-insight glass search-answer">
                  <div className="stack-8">
                    <p className="t-micro-b c-sub">
                      {result.answer.source === "gemini" ? tx("AI 답변 · 아래 [번호] 상품 근거", "AI answer · based on [numbered] items below") : tx("자동 요약", "Auto summary")}
                    </p>
                    <p className="t-small">{result.answer.text}</p>
                  </div>
                </div>
              )}
              <p className="t-caption c-sub">
                {result.tone
                  ? tx(`${result.tone.label} 기준으로 함께 골랐어요.`, `Also ranked for ${result.tone.label}.`)
                  : tx("톤 진단을 하면 내 톤에 더 가까운 순서로 보여 드려요.", "Take the tone test to rank by your personal color.")}
              </p>
              {result.notes.map((note) => (
                <p key={note} className="t-caption c-muted">
                  {note}
                </p>
              ))}
              {result.items.length === 0 ? (
                <p className="t-small c-sub">{tx("조건에 맞는 신상이 없어요.", "No new arrivals match.")}</p>
              ) : (
                <div className="stack-12">
                  {result.items.map((item) => (
                    <ResultCard key={item.id} item={item} cite={citeOf(item)} />
                  ))}
                </div>
              )}
              <p className="note">{result.note}</p>
            </section>
          )}
        </div>
      </div>
      <BottomNav active="home" />
    </>
  );
}
