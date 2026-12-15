// Figma 10-3 피부 진단 결과(564:56354) · 10-4 바우만 16타입 지도(564:56449) · 10-5 맞춤 스킨케어(564:56550).
// 타입·점수·성분은 서버 판정(POST /diagnoses 응답)을, 루틴은 GET /recommendations?category=skincare를 그대로 쓴다.
// 질문 답(자기 보고)이나 사진 모델 추정(method=model)으로 정한 타입이라 측정값처럼 보이지 않게 서버 note를 함께 보여 준다.
import { Fragment, useEffect, useState } from "react";
import { ApiError, api, type SkincareItem, type SkincareRoutine } from "../api/client";
import { NavBar } from "../components/NavBar";
import {
  AXIS_DOTS,
  MAP_COLS,
  MAP_ROWS,
  ROUTINE_STEP_DESC,
  SKIN_AXES,
  SKIN_BARS,
  SKIN_CAUTIONS,
  SKIN_LETTERS,
  typeName,
} from "../data/skin";
import { navigate } from "../lib/router";
import { useLastSkin } from "../lib/store";
import { won } from "./Cart";

const SELF_REPORT_NOTE = "질문 답(자기 보고)으로 정한 타입이에요. 피부를 측정한 값이 아니에요.";
/** 사진 갈래(POST /diagnoses method=model) 출처 표시 */
const MODEL_SOURCE_LABEL = "사진 기반 추정(ResNet18)";

function SkinEmpty({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="screen">
      <NavBar title={title} onBack={onBack} />
      <div className="body stack-16">
        <p className="t-title-l">아직 피부 진단 결과가 없어요</p>
        <p className="t-body c-sub">질문 4단계에 답하면 바우만 16타입 중 내 타입을 알려드려요.</p>
        <button type="button" className="btn-primary" onClick={() => navigate("/skin")}>
          피부 진단 시작하기
        </button>
      </div>
    </div>
  );
}

export function SkinResult() {
  const [last] = useLastSkin();
  if (!last) return <SkinEmpty title="진단 결과" onBack={() => navigate("/diagnosis")} />;

  const { result } = last.response;
  const letters = [...result.bauman];
  const cautions = SKIN_CAUTIONS.filter((caution) => [...caution.letters].some((letter) => result.bauman.includes(letter)));

  return (
    <div className="screen">
      <NavBar title="진단 결과" onBack={() => navigate("/diagnosis")} />
      <div className="body stack-24" style={{ paddingBottom: 40 }}>
        <section className="card card--28 skin-hero stack-16">
          <p className="t-eyebrow c-sub">MY SKIN TYPE</p>
          {last.response.method === "model" && <span className="pill pill--surface">{MODEL_SOURCE_LABEL}</span>}
          <div className="row" style={{ gap: 8 }} aria-label={`바우만 타입 ${result.bauman}`}>
            {letters.map((letter, i) => (
              <span key={i} className="skin-letter" aria-hidden>
                {letter}
              </span>
            ))}
          </div>
          <h2 className="t-title-m">{typeName(result.bauman)} 타입</h2>
          <ul className="skin-lines t-body c-sub">
            {letters.map((letter, i) => SKIN_LETTERS[letter] && <li key={i}>{SKIN_LETTERS[letter].line}</li>)}
          </ul>
          <p className="t-caption c-muted">{result.note || SELF_REPORT_NOTE}</p>
        </section>

        <section className="card skin-bars stack-16">
          <p className="t-subhead">축별 점수</p>
          {SKIN_BARS.map((bar) => {
            const value = Math.min(1, Math.max(0, bar.value(result.scores)));
            const leftIsMine = result.bauman.includes(bar.left);
            return (
              <div key={bar.left} className="stack-8">
                <div className="row-between c-sub">
                  <span className={leftIsMine ? "t-caption-b" : "t-caption"}>{SKIN_LETTERS[bar.left].label}</span>
                  <span className={leftIsMine ? "t-caption" : "t-caption-b"}>{SKIN_LETTERS[bar.right].label}</span>
                </div>
                <div
                  className="skin-track"
                  role="meter"
                  aria-label={`${SKIN_LETTERS[bar.left].label} 쪽 정도`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(value * 100)}
                >
                  <div className="skin-track__fill" style={{ width: `${value * 100}%` }} />
                </div>
              </div>
            );
          })}
        </section>

        <section className="card stack-12" style={{ padding: 20 }}>
          <p className="t-subhead">이런 성분을 찾아보세요</p>
          <div className="chips">
            {result.ingredients.map((name) => (
              <span key={name} className="skin-chip">
                {name}
              </span>
            ))}
          </div>
          {cautions.length > 0 && (
            <>
              <p className="t-subhead">주의해서 시작하세요</p>
              <div className="chips">
                {cautions.map((caution) => (
                  <span key={caution.label} className="skin-chip skin-chip--caution">
                    {caution.label}
                  </span>
                ))}
              </div>
            </>
          )}
        </section>

        <div className="stack-12">
          <button type="button" className="btn-primary" onClick={() => navigate("/skin/routine")}>
            내 타입 맞춤 스킨케어 보기
          </button>
          <button type="button" className="btn-secondary glass" onClick={() => navigate("/skin/map")}>
            16타입 한눈에 보기
          </button>
          <button type="button" className="skin-retry t-small-m c-sub" onClick={() => navigate("/skin")}>
            다시 진단하기
          </button>
        </div>
      </div>
    </div>
  );
}

export function SkinMap() {
  const [last] = useLastSkin();
  const mine = last?.response.result.bauman ?? null;

  return (
    <div className="screen">
      <NavBar title="16타입 지도" onBack={() => navigate("/skin/result")} />
      <div className="body skin-map" style={{ paddingBottom: 36 }}>
        <h2 className="t-title-l">16가지 피부 타입</h2>
        {mine ? (
          <p className="skin-mytype">
            <span>내 타입</span>
            <span>{mine}</span>
          </p>
        ) : (
          <p className="t-small c-sub">피부 진단을 하면 내 타입을 표에서 짚어 드려요.</p>
        )}
        <p className="t-small c-sub">가로는 색소·주름, 세로는 유수분·민감도 조합이에요. 위 '내 타입' 글자를 표에서 찾아보세요.</p>
        <div className="skin-matrix">
          <div className="skin-matrix__row">
            <span className="skin-matrix__label" />
            {MAP_COLS.map((col) => (
              <span key={col} className="skin-matrix__col skin-num">
                {col}
              </span>
            ))}
          </div>
          {MAP_ROWS.map((row) => (
            <div key={row} className="skin-matrix__row">
              <span className="skin-matrix__label skin-num">{row}</span>
              {MAP_COLS.map((col) => {
                const code = row + col;
                const me = code === mine;
                return (
                  <div key={code} className={`skin-cell${me ? " skin-cell--me" : ""}`} aria-label={me ? `${code} 내 타입` : code}>
                    <span className="skin-cell__code">{code}</span>
                    <span className="t-micro c-sub">
                      {SKIN_LETTERS[row[0]].short}·{SKIN_LETTERS[row[1]].short}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="skin-legend">
          {SKIN_AXES.map((axis) => (
            <div key={axis.no} className="row" style={{ gap: 12, alignItems: "flex-start" }}>
              <span className="skin-legend__key">{axis.legend[0]}</span>
              <span className="grow t-caption c-sub">{axis.legend[1]}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** 서버 reasons('건성(D): 세라마이드 · 보습', services/skincare._item_view)를 매칭 칩으로 나눈다. */
const REASON = /^(.+?)\(([A-Z])\): (.+)$/;

function matchChips(reasons: string[]) {
  return reasons.flatMap((reason) => {
    const m = REASON.exec(reason);
    return m ? [{ name: m[1], letter: m[2], words: m[3] }] : [];
  });
}

function SkincareCard({ item }: { item: SkincareItem }) {
  const chips = matchChips(item.reasons);
  const content = (
    <>
      <span className="skin-product__image" aria-hidden>
        {item.step}
      </span>
      <span className="grow stack-4" style={{ minWidth: 0 }}>
        <span className="t-micro c-muted nowrap">
          {item.step} · {item.price_seen_date.replaceAll("-", ".")} 기준 가격
        </span>
        <span className="t-micro-m c-sub">{item.brand}</span>
        <span className="skin-product__name">{item.name}</span>
        <span className="row skin-product__price">
          <span className="c-sub">{item.price_kind}</span>
          <span>{item.price_krw != null ? won(item.price_krw) : "가격 정보 없음"}</span>
        </span>
        {chips.length > 0 ? (
          <span className="stack-8" style={{ paddingTop: 4 }}>
            <span className="t-micro-b">이래서 맞아요</span>
            <span className="chips">
              {chips.map((chip) => (
                <span key={chip.letter} className="skin-match">
                  <img src={AXIS_DOTS[chip.letter]} alt="" width={12} height={12} />
                  {chip.name} · {chip.words}
                </span>
              ))}
            </span>
          </span>
        ) : (
          <span className="t-micro c-sub" style={{ paddingTop: 4 }}>
            {item.reasons[0]}
          </span>
        )}
        {item.url && <span className="t-micro-m c-sub skin-product__link">올리브영에서 보기 ›</span>}
      </span>
    </>
  );
  return item.url ? (
    <a className="skin-product" href={item.url} target="_blank" rel="noopener noreferrer">
      {content}
    </a>
  ) : (
    <div className="skin-product">{content}</div>
  );
}

const CATEGORY_TABS = ["립", "블러셔", "섀도우", "스킨케어"];

export function SkinRoutine() {
  const [last] = useLastSkin();
  const [routine, setRoutine] = useState<SkincareRoutine | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    api.skincareRoutine().then(setRoutine, (e: Error) => {
      if (e instanceof ApiError && e.status === 409) setMissing(true);
      else setError(e.message);
    });
  }, []);

  const back = () => navigate("/skin/result");
  if (missing) return <SkinEmpty title="맞춤 루틴" onBack={back} />;

  const jump = (i: number) => {
    setActive(i);
    document.getElementById(`skin-step-${i}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="screen">
      <NavBar title={routine ? `${routine.bauman} 맞춤 루틴` : "맞춤 루틴"} onBack={back} />
      <div className="skin-tabs">
        {CATEGORY_TABS.map((tab) => (
          <span key={tab} className={`skin-tabs__tab${tab === "스킨케어" ? " skin-tabs__tab--on" : ""}`} aria-current={tab === "스킨케어" ? "page" : undefined}>
            {tab}
          </span>
        ))}
      </div>
      <div className="body stack-16" style={{ paddingBottom: 40 }}>
        {error && <p className="error-box">{error}</p>}
        {!routine && !error && <p className="t-body c-sub">내 타입에 맞는 루틴을 고르는 중…</p>}
        {routine && (
          <>
            <button type="button" className="skin-strip" onClick={back}>
              <span className="row" style={{ gap: 4 }} aria-hidden>
                {[...routine.bauman].map((letter, i) => (
                  <span key={i} className="skin-strip__letter">
                    {letter}
                  </span>
                ))}
              </span>
              <span className="grow" style={{ display: "flex", flexDirection: "column" }}>
                <span className="t-body-b nowrap">{typeName(routine.bauman)}</span>
                <span className="t-micro c-sub">
                  타입별 4단계 루틴 ·{" "}
                  {last?.response.method === "model" && last.response.result.bauman === routine.bauman
                    ? `${MODEL_SOURCE_LABEL} 기준`
                    : "질문 답(자기 보고) 기준"}
                </span>
              </span>
            </button>
            <div className="skin-steps">
              {routine.steps.map((step, i) => (
                <button key={step.step} type="button" className={`skin-step${i === active ? " skin-step--on" : ""}`} onClick={() => jump(i)}>
                  <span className="skin-num">{i + 1}</span>
                  <span className="t-caption-b">{step.step}</span>
                </button>
              ))}
            </div>
            {routine.steps.map((step, i) => (
              <Fragment key={step.step}>
                <div id={`skin-step-${i}`} className="skin-step-head">
                  <span className="t-subhead">
                    STEP {i + 1} {step.step}
                  </span>
                  <span className="t-caption c-muted">{ROUTINE_STEP_DESC[step.step]}</span>
                </div>
                {step.items.length > 0 ? (
                  step.items.map((item) => <SkincareCard key={item.product_id} item={item} />)
                ) : (
                  <p className="t-small c-sub">이 단계에서 고를 수 있는 상품이 없어요.</p>
                )}
              </Fragment>
            ))}
            {routine.excluded.length > 0 && (
              <div className="skin-caution">
                {routine.excluded.map((item) => (
                  <p key={item.product_id}>
                    {item.reason}
                    <br />
                    <span className="skin-caution__name">추천에서 뺀 상품 · {item.name}</span>
                  </p>
                ))}
              </div>
            )}
            <p className="note">{routine.note}</p>
          </>
        )}
      </div>
    </div>
  );
}
