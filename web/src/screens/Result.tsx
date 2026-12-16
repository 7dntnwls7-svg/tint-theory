// Figma 08-6 셀프 진단 결과(564:49116 외 계절별 3종). 판정은 서버(POST /diagnoses 응답)를 그대로 쓴다.
// 웜/쿨을 먼저 보여 주고 계절은 확신도와 함께 둔다(기기·조명이 바뀌면 계절 판정이 웜/쿨보다 더 흔들린다).
import { useState } from "react";
import { api, ApiError } from "../api/client";
import iconChevronMuted from "../assets/figma/icon-chevron-muted.svg";
import { BottomNav } from "../components/BottomNav";
import { NavBar } from "../components/NavBar";
import { SeasonUnit } from "../components/SeasonUnit";
import { QUADRANT, SEASONS, seasonOf } from "../data/seasons";
import { SELF_QUESTIONS, findOption, matchCount } from "../data/selfDiagnosis";
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useCart, useLastDiagnosis, useSelfieReference } from "../lib/store";
import { CONFIDENCE_LABEL, DEVICE_LABEL, UNDERTONE_SIDE } from "./Selfie";

const RECOMMEND_COUNT = 4;
const LOW_CONFIDENCE = 0.6;

/** 추천 립을 받아 장바구니에 담는다. 연결 실패(네트워크·5xx)는 "network"로 돌려 00-9n으로 보낸다. */
export function useAddRecommendations() {
  const { addMany } = useCart();
  const [busy, setBusy] = useState(false);
  const run = async (): Promise<"ok" | "network" | string> => {
    setBusy(true);
    try {
      const rec = await api.recommendations(RECOMMEND_COUNT);
      addMany(rec.items.map((item) => ({ product: item.product, shade: item.shade })));
      navigate("/cart");
      return "ok";
    } catch (e) {
      return e instanceof ApiError && e.status < 500 ? e.message : "network";
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

export function Result() {
  const [last] = useLastDiagnosis();
  const [selfie] = useSelfieReference();
  const { busy, run } = useAddRecommendations();
  const [error, setError] = useState<string | null>(null);

  if (!last) {
    return (
      <>
        <div className="screen screen--with-nav">
          <NavBar title={tx("진단 결과", "Result")} />
          <div className="body stack-16">
            <p className="t-title-l">{tx("아직 진단 결과가 없어요", "No result yet")}</p>
            <p className="t-body c-sub">{tx("질문 4개에 답하면 내 톤을 알려드려요.", "Answer 4 questions to find your tone.")}</p>
            <button type="button" className="btn-primary" onClick={() => navigate("/diagnosis/self/1")}>
              {tx("1분 만에 내 톤 찾기", "Find your tone in 1 min")}
            </button>
          </div>
        </div>
        <BottomNav active="result" />
      </>
    );
  }

  const { answers, response } = last;
  const season = seasonOf(response.result.tone_id);
  const info = SEASONS[season];
  const matched = matchCount(answers, season);
  const total = SELF_QUESTIONS.length;
  const undertone = response.result.undertone === "warm" ? tx("웜톤", "Warm tone") : tx("쿨톤", "Cool tone");
  const confidence = Math.round(response.confidence * 100);

  // 셀카 참고값은 이 질문 진단 결과에 붙인 것만 보여 준다(다시 진단하면 숨김).
  const selfieRef = selfie?.diagnosisId === response.id ? selfie.reference : null;

  const addRecommendations = async () => {
    setError(null);
    const outcome = await run();
    if (outcome === "network") navigate("/result/retry");
    else if (outcome !== "ok") setError(outcome);
  };

  return (
    <div className="screen">
      <NavBar title={tx("진단 결과", "Result")} onBack={() => navigate("/diagnosis")} />
      <div className="body stack-24" style={{ paddingBottom: 40 }}>
        <section className="card card--28 result-hero stack-16">
          <p className="t-eyebrow">{tx("질문 기반 퍼스널컬러 진단 결과", "Question-based personal color result")}</p>
          <p className="t-title-l">
            <span className="c-berry">{undertone}</span>{tx("에 가까워요", " likely")}
          </p>
          <h2 className="t-headline">
            {tx(`${info.name}에`, `Closest to`)}
            <br />
            {tx("가까워요", info.name)}
          </h2>
          <p className="t-body c-sub">
            {tx(`${total}개 답변 중 ${matched}개가 ${info.feel} 톤을 가리켰어요.`, `${matched} of ${total} answers point to a ${info.feel} tone.`)}
          </p>
          <p className="t-body c-sub" style={{ opacity: 0.8 }}>
            {tx(`판정 근거 · 질문 답변 ${total}개 (사진 분석 결과 아님)`, `Based on ${total} question answers (not a photo analysis)`)}
          </p>
          <div className="chips">
            {SELF_QUESTIONS.map((q) => (
              <span key={q.key} className="chip">
                {q.summary} · {findOption(q, answers[q.key])?.tag}
              </span>
            ))}
          </div>
          <div className="stack-8">
            <div className="row-between">
              <span className="t-caption-m c-sub">{tx("일치도", "Match")}</span>
              <span className="t-en-caption-sb c-berry">
                {matched} / {total}
              </span>
            </div>
            <div className="match-track">
              <div className="match-fill" style={{ width: `${(matched / total) * 100}%` }} />
            </div>
          </div>
          <div className="stack-8">
            <div className="row-between">
              <span className="t-caption-m c-sub">{tx("확신도", "Confidence")}</span>
              <span className="t-en-caption-sb c-berry">{confidence}%</span>
            </div>
            <div className="match-track">
              <div className="match-fill" style={{ width: `${confidence}%` }} />
            </div>
            <p className="t-caption c-muted">
              {response.confidence < LOW_CONFIDENCE
                ? tx("답변이 웜/쿨 한쪽으로 모이지 않았어요. 계절보다 웜/쿨을 먼저 참고하세요.", "Your answers didn't lean clearly warm or cool. Rely on warm/cool more than the season.")
                : tx("답변이 웜/쿨 한쪽을 가리킨 정도예요. 셀프 진단은 최대 80%예요.", "How strongly your answers point to warm or cool. Self diagnosis tops out at 80%.")}
            </p>
          </div>
        </section>

        {!selfieRef && (
          <p className="note" role="status">{tx("AI 셀카 참고 분석 미완료 · 현재 톤은 질문 답변으로 산출된 결과예요.", "AI selfie reference not done · Your tone is based on your question answers.")}</p>
        )}
        {selfieRef && (
          <div className="selfie-row selfie-row--ref" aria-label={tx("셀카 참고값", "Selfie reference")}>
            <div className="selfie-row__text">
              <p className="t-body-b">
                {tx("셀카 참고", "Selfie reference")} ·{" "}
                {selfieRef.undertone === "neutral"
                  ? tx("웜/쿨 뚜렷하지 않음", "Warm/cool unclear")
                  : tx(`${UNDERTONE_SIDE[selfieRef.undertone]} 쪽`, `Leans ${UNDERTONE_SIDE[selfieRef.undertone]}`)}
                {selfieRef.undertone !== "neutral" &&
                  (selfieRef.undertone === response.result.undertone
                    ? tx(" · 질문 결과와 같은 방향", " · Same direction as your answers")
                    : tx(" · 질문 결과와 다른 방향", " · Different from your answers"))}
              </p>
              <p className="t-body c-sub">
                {tx(
                  `확신도 ${CONFIDENCE_LABEL[selfieRef.confidence_level]} · ${DEVICE_LABEL[selfieRef.device]} 기준 · 모델 추정값이라 판정에는 쓰지 않아요`,
                  `Confidence ${CONFIDENCE_LABEL[selfieRef.confidence_level]} · Based on ${DEVICE_LABEL[selfieRef.device]} · Model estimate, not used for the result`,
                )}
              </p>
            </div>
          </div>
        )}
        <button type="button" className="selfie-row" onClick={() => navigate("/selfie")}>
          <span className="selfie-row__text">
            <span className="t-body-b">{tx("셀카로 한 번 더 보기 (선택)", "Check with a selfie (optional)")}</span>
            <span className="t-body c-sub">{tx("한국인 858명 사진으로 학습한 모델 · 웜/쿨 참고 · 1분", "Model trained on 858 Korean faces · warm/cool reference · 1 min")}</span>
          </span>
          <img src={iconChevronMuted} alt="" width={20} height={20} />
        </button>

        <section className="card card--28 quadrant">
          <div className="row" style={{ gap: 8 }}>
            <span className="t-body-b">{tx("내 위치", "Your spot")}</span>
            <span className="t-caption c-muted">{tx("웜/쿨 × 밝음/깊음", "Warm/Cool × Light/Deep")}</span>
          </div>
          <div className="row" style={{ gap: 8, alignItems: "stretch" }}>
            <div className="quadrant__axis t-micro-m c-muted">
              <span>{tx("밝음", "Light")}</span>
              <span>{tx("깊음", "Deep")}</span>
            </div>
            <div className="stack-8">
              {QUADRANT.map((row, r) => (
                <div key={r} className="row" style={{ gap: 8 }}>
                  {row.map((s) => (
                    <div key={s} className={`quad-tile${s === season ? " quad-tile--me" : ""}`}>
                      {s === season && <span className="quad-tile__me t-micro-b">{tx("나", "Me")}</span>}
                      <SeasonUnit season={s} size={44} className={s === season ? undefined : "is-dim"} />
                      <span className={s === season ? "t-micro-b" : "t-micro c-muted"}>{SEASONS[s].tile}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="row t-micro-m c-muted" style={{ gap: 8 }}>
            <span style={{ width: 30 }} />
            <span className="quadrant__x">{tx("웜", "Warm")}</span>
            <span className="quadrant__x">{tx("쿨", "Cool")}</span>
          </div>
        </section>

        <section className="card stack-12" style={{ padding: 20 }}>
          <p className="t-body-b">{tx("잘 어울리는 색", "Colors that suit you")}</p>
          <div className="chips">
            {info.good.map((chip) => (
              <span key={chip.label} className="chip">
                <img src={chip.dot} alt="" className="chip__dot" />
                {chip.label}
              </span>
            ))}
          </div>
          <p className="t-body-b">{tx("피하면 좋은 색", "Colors to avoid")}</p>
          <div className="chips">
            {info.avoid.map((chip) => (
              <span key={chip.label} className="chip">
                <img src={chip.dot} alt="" className="chip__dot" />
                {chip.label}
              </span>
            ))}
          </div>
          <p className="t-caption c-muted">{tx("피하면 좋은 색도 립밤이나 글로스로 가볍게 바르면 괜찮아요.", "Colors to avoid are fine as a light lip balm or gloss.")}</p>
        </section>

        <div className="row" style={{ gap: 12 }}>
          <button type="button" className="btn-pill grow" onClick={() => navigate("/share/me")}>
            {tx("결과 카드 저장·공유", "Save / share card")}
          </button>
          <button type="button" className="btn-pill grow" onClick={() => navigate("/diagnosis/self/1")}>
            {tx("다시 진단하기", "Retake")}
          </button>
        </div>

        <section className="card answers">
          <p className="t-subhead answers__title">{tx("내 답변", "Your answers")}</p>
          {SELF_QUESTIONS.map((q, i) => {
            const option = findOption(q, answers[q.key]);
            return (
              <div key={q.key} className="answers__row">
                <span className="t-en-caption-sb c-muted" style={{ letterSpacing: 0.72 }}>
                  Q{i + 1}
                </span>
                <span className="grow t-small c-sub">{q.summary}</span>
                <span className="t-small-m nowrap">{option?.label}</span>
                <span className="answers__tag t-micro-m">{option?.tag}</span>
              </div>
            );
          })}
        </section>

        <p className="note">
          {tx(
            "셀프 진단·사진 판정은 참고용이에요. 기기·조명에 따라 달라질 수 있어요. 더 정확한 결과가 필요하면 전문 컨설팅을 받아보세요.",
            "Self diagnosis and photo results are for reference only and may vary with device and lighting. For a more accurate result, try a professional consultation.",
          )}
        </p>
        {error && <p className="error-box">{error}</p>}
        <div className="stack-12">
          <button type="button" className="btn-primary" disabled={busy} onClick={addRecommendations}>
            {busy
              ? tx("추천 립을 고르는 중…", "Picking lips for you…")
              : tx(`추천 립 ${RECOMMEND_COUNT}종 장바구니에 담기`, `Add ${RECOMMEND_COUNT} recommended lips to cart`)}
          </button>
        </div>
      </div>
    </div>
  );
}
