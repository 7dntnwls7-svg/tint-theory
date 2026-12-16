// Figma MOOD PICK R 무드 추천(730:36643 · 730:36837 · 730:37025).
// 인사이트·주간 점은 GET /me/mood-logs, 컬러·루틴은 GET /recommendations?context=mood 결과로만 채운다.
import { useEffect, useState } from "react";
import { ApiError, api, type MoodLogItem, type RecommendationItem } from "../api/client";
import { MoodOrb, MoodTexture, Pending, ProductImage, WeekDots } from "../components/Mood";
import { NavBar } from "../components/NavBar";
import { BANDS, TEXTURES, emotionLabel, factorLabel, levelInfo, moodInsight } from "../data/mood";
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useCart, useMoodDraft } from "../lib/store";
import { won } from "./Cart";

const RECOMMEND_COUNT = 3;

type RecState =
  | { kind: "loading" }
  | { kind: "ok" }
  | { kind: "need-diagnosis" }
  | { kind: "need-mood" }
  | { kind: "empty" }
  | { kind: "error"; message: string };

/** StrictMode 이중 실행에도 같은 기록으로 추천을 두 번 만들지 않게 진행 중 요청을 나눠 쓴다. */
const pending = new Map<string, Promise<{ id: string; items: RecommendationItem[] }>>();

function fetchMoodRecommendations(logId: string) {
  let request = pending.get(logId);
  if (!request) {
    request = api.recommendations(RECOMMEND_COUNT, "mood").then((r) => ({ id: r.id, items: r.items }));
    pending.set(logId, request);
    request.finally(() => pending.delete(logId)).catch(() => undefined);
  }
  return request;
}

/** 쉐이드 색이 실측이 아닌지(lab_source가 measured가 아니면 이름 키워드 추정치) */
export const hasEstimatedColor = (items: RecommendationItem[]) => items.some((item) => item.shade.lab_source !== "measured");

/** '연애, 친구의 영향이 컸어요' · '날씨의 영향이 있었어요' (영어: 'Love, Friends had a big impact') */
function factorLine(log: MoodLogItem): string | null {
  if (log.factors.length === 0) return null;
  const names = log.factors.map(factorLabel).join(", ");
  return log.factors.length > 1 ? tx(`${names}의 영향이 컸어요`, `${names} had a big impact`) : tx(`${names}의 영향이 있었어요`, `${names} had an impact`);
}

export function MoodResult() {
  const [draft, setDraft] = useMoodDraft();
  const { addMany } = useCart();
  const log = draft.log;
  const [logs, setLogs] = useState<MoodLogItem[] | null>(null);
  const [logsError, setLogsError] = useState(false);
  const cached = log && draft.rec?.logId === log.id ? draft.rec.items : null;
  const [rec, setRec] = useState<RecState>(cached ? { kind: "ok" } : { kind: "loading" });

  useEffect(() => {
    if (!log) return;
    let active = true;
    api
      .moodLogs(30)
      .then((r) => active && setLogs(r.items))
      .catch(() => active && setLogsError(true));
    if (!cached) {
      fetchMoodRecommendations(log.id)
        .then(({ id, items }) => {
          if (!active) return;
          setDraft((prev) => ({ ...prev, rec: { logId: log.id, id, items } }));
          setRec(items.length ? { kind: "ok" } : { kind: "empty" });
        })
        .catch(async (e) => {
          if (!active) return;
          if (e instanceof ApiError && e.status === 409) {
            // 409는 Beauty ID(퍼스널컬러)가 없거나 무드 기록이 없을 때. 어느 쪽인지 확인해 안내를 나눈다.
            const beauty = await api.beautyId().catch(() => null);
            if (active) setRec({ kind: beauty?.tone ? "need-mood" : "need-diagnosis" });
          } else if (e instanceof ApiError && e.status === 404) {
            setRec({ kind: "empty" });
          } else {
            setRec({ kind: "error", message: (e as Error).message });
          }
        });
    }
    return () => {
      active = false;
    };
    // 기록이 바뀔 때만 다시 불러온다.
  }, [log?.id]);

  if (!log) {
    return (
      <div className="screen mood-screen">
        <NavBar title={tx("오늘의 무드 추천", "Today’s mood picks")} onBack={() => navigate("/mood")} />
        <div className="body mood-body stack-16">
          <p className="mood-sub">{tx("아직 오늘 기분을 기록하지 않았어요. 기분을 기록하면 그에 맞춰 추천해 드려요.", "You haven’t logged today’s mood yet. Log it and we’ll pick to match.")}</p>
          <button type="button" className="btn-mood" onClick={() => navigate("/mood/start")}>
            {tx("기분 기록 시작", "Start mood log")}
          </button>
        </div>
      </div>
    );
  }

  const info = levelInfo(log.level ?? draft.level);
  const band = BANDS[info.band];
  const texture = TEXTURES[band.texture];
  const items = cached ?? [];
  const priced = items.filter((item) => item.product.sale_price != null);
  const sum = priced.reduce((total, item) => total + (item.product.sale_price ?? 0), 0);
  const starting = items.some((item) => item.product.price_is_starting) || priced.length < items.length;
  const factors = factorLine(log);

  const addAll = () => {
    addMany(items.map(({ product, shade }) => ({ product, shade })));
    setDraft((prev) => ({ ...prev, added: items.length }));
    navigate("/mood/added");
  };

  return (
    <div className="screen mood-screen">
      <NavBar title={tx("오늘의 무드 추천", "Today’s mood picks")} onBack={() => navigate("/mood")} right={<Pending className="mood-nav-link">{tx("공유", "Share")}</Pending>} />
      <div className="body mood-body mood-result">
        <section className="mood-summary glass-mood">
          <MoodOrb band={info.band} size={80} />
          <div className="grow stack-4">
            <p className="mood-summary__eyebrow">{tx("오늘의 무드", "Today’s mood")} · {info.label}</p>
            <p className="mood-summary__title">{log.emotions.length ? log.emotions.map(emotionLabel).join(" · ") : info.label}</p>
            {factors && <p className="mood-sub">{factors}</p>}
          </div>
        </section>

        {info.band === "low" && (
          <section className="mood-care">
            <p className="mood-care__title">{tx("오늘은 쇼핑보다 쉬는 게 먼저일 수도 있어요", "Rest might come before shopping today")}</p>
            <p className="mood-sub">{tx("추천은 천천히 둘러봐도 괜찮아요. 기록만 남기고 닫을 수도 있어요.", "Feel free to browse the picks slowly, or just save your log and close.")}</p>
            <button type="button" className="mood-care__button" onClick={() => navigate("/mood")}>
              {tx("기록만 하고 닫기", "Just log and close")}
            </button>
            <p className="mood-note">{tx("힘든 마음이 2주 넘게 이어지면 가까운 사람이나 전문가와 이야기해 보세요.", "If you’ve felt down for over 2 weeks, consider talking to someone close or a professional.")}</p>
          </section>
        )}

        <section className="mood-insight glass-mood">
          <p className="mood-eyebrow-s" style={{ letterSpacing: 0.48 }}>
            {tx("감정 인사이트", "Emotion insight")}
          </p>
          <p className="mood-insight__text">
            {logs ? moodInsight(logs, logs.find((item) => item.id === log.id) ?? log) : logsError ? tx("지난 기록을 불러오지 못했어요.", "Couldn’t load past entries.") : tx("지난 기록을 불러오는 중이에요.", "Loading past entries…")}
          </p>
          {logs && <WeekDots items={logs} />}
        </section>

        {rec.kind === "loading" && <p className="mood-sub">{tx("오늘 무드에 맞는 컬러를 고르는 중이에요…", "Picking colors for today’s mood…")}</p>}
        {rec.kind === "need-diagnosis" && (
          <section className="mood-insight glass-mood">
            <p className="mood-card-title">{tx("퍼스널컬러 진단이 먼저 필요해요", "Personal color diagnosis needed first")}</p>
            <p className="mood-caption-13">{tx("무드 컬러는 내 톤(Beauty ID) 위에서 골라요. 셀프 진단은 1분이면 끝나요.", "Mood colors are picked on top of your tone (Beauty ID). Self diagnosis takes a minute.")}</p>
            <button type="button" className="btn-mood" onClick={() => navigate("/diagnosis/self/1")}>
              {tx("셀프 진단 하러 가기", "Go to self diagnosis")}
            </button>
          </section>
        )}
        {rec.kind === "need-mood" && (
          <section className="mood-insight glass-mood">
            <p className="mood-card-title">{tx("무드 기록을 찾지 못했어요", "Couldn’t find your mood entry")}</p>
            <p className="mood-caption-13">{tx("기분을 다시 기록하면 그에 맞춰 추천해 드려요.", "Log your mood again and we’ll pick to match.")}</p>
            <button type="button" className="btn-mood" onClick={() => navigate("/mood/start")}>
              {tx("다시 기록하기", "Log again")}
            </button>
          </section>
        )}
        {rec.kind === "empty" && <p className="mood-sub">{tx("지금은 추천할 립 후보가 없어요.", "No lip picks to suggest right now.")}</p>}
        {rec.kind === "error" && <p className="error-box">{rec.message}</p>}

        {items.length > 0 && (
          <>
            <section className="stack-12">
              <h3 className="mood-section-title">{tx("오늘의 무드 컬러", "Today’s mood colors")}</h3>
              <div className="mood-colors">
                {items.map((item, i) => (
                  <button key={item.shade_id} type="button" className="mood-color glass-mood" onClick={() => navigate(`/mood/product/${i}`)}>
                    <span className="mood-color__swatch" style={{ background: item.shade.hex }} />
                    <span className="mood-color__name">{item.shade.name}</span>
                    <span className="mood-micro-sub">{item.product.brand}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="stack-12" style={{ gap: 10 }}>
              <div className="row" style={{ gap: 8 }}>
                <h3 className="mood-section-title">{tx("오늘의 텍스처", "Today’s texture")}</h3>
                <Pending className="mood-pill">{tx("▶ 제형 영상", "▶ Texture video")}</Pending>
              </div>
              <div className="texture-media" style={{ height: 190 }}>
                <MoodTexture kind={band.texture} size={354} />
                <span className="texture-media__label">TEXTURE · {texture.name}</span>
              </div>
              <p className="mood-sub">
                {tx("그날 기분에 맞는 손끝 감촉", "A fingertip feel for your mood")} · {texture.name} · {band.textureFeel}
              </p>
            </section>

            <section className="stack-12">
              <div className="row-between">
                <h3 className="mood-section-title">{tx("무드 맞춤 루틴", "Mood routine")}</h3>
                <span className="mood-caption-13">{items.length}{tx("종", " items")}</span>
              </div>
              {items.map((item, i) => (
                <button key={item.shade_id} type="button" className="mood-product glass-mood" onClick={() => navigate(`/mood/product/${i}`)}>
                  <ProductImage className="mood-product__image" product={item.product} shade={item.shade} />
                  <span className="grow stack-4" style={{ gap: 3 }}>
                    <span className="mood-eyebrow-xs">LIP · {item.product.brand}</span>
                    <span className="mood-product__name">{item.product.name}</span>
                    <span className="mood-sub">{item.shade.name}</span>
                    <span className="mood-product__price">
                      {item.product.sale_price != null ? won(item.product.sale_price) : tx("가격 정보 없음", "Price unavailable")}
                      {item.product.price_is_starting ? "~" : ""}
                    </span>
                  </span>
                  <span className="mood-chevron" aria-hidden>
                    ›
                  </span>
                </button>
              ))}
              <p className="mood-note">
                {tx("기분 기록 기반 추천이에요", "Picks based on your mood log")}
                {hasEstimatedColor(items) ? tx(" · 쉐이드 색은 실측이 아닌 이름 키워드 추정치예요", " · Shade colors are estimated from names, not measured") : ""}
              </p>
            </section>

            <button type="button" className="btn-mood" onClick={addAll}>
              {tx(`루틴 ${items.length}종 담기`, `Add ${items.length} items`)}
              {sum > 0 ? ` · ${won(sum)}${starting ? "~" : ""}` : ""}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
