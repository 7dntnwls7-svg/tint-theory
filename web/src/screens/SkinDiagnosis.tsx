// Figma 10-0 피부 진단 시작(564:56167) · 10-1 유수분 · 10-2 민감도 · 10-2b 색소 · 10-2c 주름(564:56235 · 56289 · 57878 · 57932).
// 마지막 질문(10-2c)에서 저장 동의를 받고 POST /diagnoses(type=skin, method=self)로 보낸다. 판정은 서버가 한다.
import { useState } from "react";
import auraLilac from "../assets/figma/skin-aura-lilac.svg";
import auraPink from "../assets/figma/skin-aura-pink.svg";
import radioOn from "../assets/figma/skin-radio-on.svg";
import { api } from "../api/client";
import { NavBar } from "../components/NavBar";
import { SEASON_ORDER } from "../data/seasons";
import { FREQUENCIES, SKIN_AXES, SKIN_LETTERS, SKIN_STEPS, stepKeys, type SkinAnswers, type SkinKey } from "../data/skin";
import { navigate } from "../lib/router";
import { clearSkinAnswers, useLastSkin, useSkinAnswers } from "../lib/store";
import { Analyzing } from "./Analyzing";
import { MIN_ANALYZING_MS } from "./SelfQuestion";

/** 10-0 축 카드의 글자 알약 색(Figma 그대로, 축마다 고정 예시) */
const PAIR_TONES: [string, string][] = [
  ["ink", "ink"],
  ["berry", "ink"],
  ["berry", "line"],
  ["ink", "berry"],
];

const ANALYZING_STEPS = ["답변 4단계 정리하기", "유수분·민감도 점수 계산하기", "색소·주름 점수 계산하기", "바우만 16타입과 비교하기"];

export function SkinStart() {
  return (
    <div className="screen skin-start">
      <img src={auraLilac} alt="" className="skin-aura" />
      <img src={auraPink} alt="" className="skin-aura" />
      <NavBar title="피부 타입 진단" close onBack={() => navigate("/diagnosis")} />
      <div className="body stack-24 skin-start__body">
        <div className="stack-12">
          <p className="t-eyebrow c-sub">SKIN TYPE · BAUMANN 16</p>
          <h2 className="t-title-l">
            내 피부를 4가지 기준으로
            <br />
            정확하게 알아볼게요
          </h2>
          <p className="t-body c-sub">피부과 전문의 바우만 박사의 분류법으로, 4개 축의 조합에 따라 16가지 타입 중 하나로 알려드려요.</p>
        </div>
        <div className="skin-axes">
          {SKIN_AXES.map((axis, i) => (
            <div key={axis.no} className="skin-axis">
              <div className="row" style={{ gap: 8 }}>
                <span className="skin-num">{axis.no}</span>
                <span className="t-subhead nowrap">{axis.name}</span>
              </div>
              <div className="skin-pair">
                {axis.pair.map((letter, j) => (
                  <span key={letter} className={`skin-pair__side skin-pair__side--${PAIR_TONES[i][j]}`}>
                    {SKIN_LETTERS[letter].label}
                  </span>
                ))}
              </div>
              <p className="t-micro c-sub nowrap">{axis.desc}</p>
            </div>
          ))}
        </div>
        <div className="skin-meta">
          {[
            ["4단계", "질문"],
            ["약 2분", "소요"],
            ["16타입", "결과"],
          ].map(([value, label]) => (
            <div key={label} className="skin-meta__kv">
              <span className="t-subhead nowrap">{value}</span>
              <span className="t-micro c-sub">{label}</span>
            </div>
          ))}
        </div>
        <button type="button" className="btn-primary" onClick={() => navigate("/skin/q/1")}>
          피부 진단 시작하기
        </button>
      </div>
    </div>
  );
}

export function SkinQuestion({ index }: { index: number }) {
  const step = SKIN_STEPS[index];
  const total = SKIN_STEPS.length;
  const isLast = index === total - 1;
  const [answers, setAnswers] = useSkinAnswers();
  const [, setLastSkin] = useLastSkin();
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<"ask" | "analyzing">("ask");
  const [error, setError] = useState<string | null>(null);
  const answered = stepKeys(step).every((key) => answers[key]);

  const back = () => navigate(index === 0 ? "/skin" : `/skin/q/${index}`);
  const choose = (key: SkinKey, value: string) => setAnswers({ ...answers, [key]: value } as Partial<SkinAnswers>);

  const submit = async () => {
    const complete = SKIN_STEPS.every((s) => stepKeys(s).every((key) => answers[key]));
    if (!complete) {
      setError("앞 질문에 답하지 않은 항목이 있어요.");
      return;
    }
    setError(null);
    setPhase("analyzing");
    const started = Date.now();
    try {
      const response = await api.submitSkinDiagnosis(answers as SkinAnswers, consent);
      const wait = MIN_ANALYZING_MS - (Date.now() - started);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      setLastSkin({ answers: answers as SkinAnswers, response });
      clearSkinAnswers();
      navigate("/skin/result");
    } catch (e) {
      setPhase("ask");
      setError((e as Error).message);
    }
  };

  if (phase === "analyzing") {
    return (
      <Analyzing
        title="내 피부 타입을 분석하고 있어요"
        badge="답변을 바우만 4축으로 정리하는 중"
        steps={ANALYZING_STEPS}
        note="질문 답만 보내요 · 사진은 쓰지 않아요"
        loader={SKIN_AXES.map((axis, i) => (
          <span key={axis.no} className={`skin-loader-tile loader-unit loader-unit--${SEASON_ORDER[i]}`}>
            {axis.pair.join("")}
          </span>
        ))}
      />
    );
  }

  return (
    <div className="screen question-screen">
      <NavBar title="피부 타입 진단" onBack={back} right={<span className="t-en-small-m c-muted nowrap">{index + 1}/{total}</span>} />
      <div className="body stack-24 grow" style={{ paddingBottom: 36 }}>
        <div className="skin-stepper" aria-hidden>
          {SKIN_STEPS.map((s, i) => (
            <div
              key={s.axis}
              className={`skin-stepper__step${i <= index ? " skin-stepper__step--done" : ""}${i === index ? " skin-stepper__step--on" : ""}`}
            >
              <span className="skin-stepper__bar" />
              <span className="skin-stepper__label">{s.axis}</span>
            </div>
          ))}
        </div>
        <div className="stack-12">
          <p className="t-micro-b c-sub">{step.eyebrow}</p>
          <h2 className="t-title-l">
            {step.title[0]}
            <br />
            {step.title[1]}
          </h2>
          <p className="t-body c-sub">{step.hint}</p>
        </div>
        {step.kind === "choice" ? (
          <div className="stack-12" role="radiogroup" aria-label={step.axis}>
            {step.options.map((option) => {
              const on = answers[step.key] === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`skin-option${on ? " skin-option--on" : ""}`}
                  onClick={() => choose(step.key, option.value)}
                >
                  <span className="grow stack-4">
                    <span className="t-subhead nowrap">{option.title}</span>
                    <span className="t-caption c-sub">{option.desc}</span>
                  </span>
                  {on ? <img src={radioOn} alt="" width={24} height={24} /> : <span className="skin-radio" aria-hidden />}
                </button>
              );
            })}
          </div>
        ) : (
          step.statements.map((statement) => (
            <div key={statement.key} className="skin-statement" role="radiogroup" aria-label={statement.text}>
              <p className="skin-statement__text">{statement.text}</p>
              <div className="skin-scale">
                {FREQUENCIES.map((freq) => {
                  const on = answers[statement.key] === freq.value;
                  return (
                    <button
                      key={freq.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className={`skin-scale__opt${on ? " skin-scale__opt--on" : ""}`}
                      onClick={() => choose(statement.key, freq.value)}
                    >
                      {freq.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
        <div className="grow" />
        {isLast && (
          <label className="consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span className="consent__box" aria-hidden />
            <span className="t-caption c-sub">진단 결과를 내 Beauty ID에 저장하는 데 동의해요 (언제든 삭제할 수 있어요)</span>
          </label>
        )}
        {error && <p className="error-box">{error}</p>}
        <div className="row" style={{ gap: 12 }}>
          <button type="button" className="btn-secondary glass" style={{ width: 110 }} onClick={back}>
            이전
          </button>
          <button
            type="button"
            className="btn-primary grow"
            disabled={!answered || (isLast && !consent)}
            onClick={() => (isLast ? submit() : navigate(`/skin/q/${index + 2}`))}
          >
            다음
          </button>
        </div>
      </div>
    </div>
  );
}
