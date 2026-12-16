// Figma 08-q1 ~ 08-q4 셀프 진단 질문. 마지막 질문에서 저장 동의를 받고 POST /diagnoses로 보낸다.
import { useState } from "react";
import { api } from "../api/client";
import { NavBar, Progress } from "../components/NavBar";
import { SwatchOption } from "../components/SwatchOption";
import { SELF_QUESTIONS, type SelfAnswers } from "../data/selfDiagnosis";
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { clearSelfAnswers, useLastDiagnosis, useSelfAnswers } from "../lib/store";
import { Analyzing } from "./Analyzing";

/** 분석 중 화면을 최소 이 시간만큼 보여 준다(Figma 로더 한 주기 2.4초). */
export const MIN_ANALYZING_MS = 2400;

export function SelfQuestion({ index }: { index: number }) {
  const question = SELF_QUESTIONS[index];
  const total = SELF_QUESTIONS.length;
  const isLast = index === total - 1;
  const [answers, setAnswers] = useSelfAnswers();
  const [, setLastDiagnosis] = useLastDiagnosis();
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<"ask" | "analyzing">("ask");
  const [error, setError] = useState<string | null>(null);
  const selected = answers[question.key];

  const back = () => navigate(index === 0 ? "/diagnosis" : `/diagnosis/self/${index}`);

  const submit = async () => {
    const complete = SELF_QUESTIONS.every((q) => answers[q.key]);
    if (!complete) {
      setError(tx("앞 질문에 답하지 않은 항목이 있어요.", "Some earlier questions are still unanswered."));
      return;
    }
    setError(null);
    setPhase("analyzing");
    const started = Date.now();
    try {
      const response = await api.submitSelfDiagnosis(answers as SelfAnswers, consent);
      const wait = MIN_ANALYZING_MS - (Date.now() - started);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      setLastDiagnosis({ answers: answers as SelfAnswers, response });
      clearSelfAnswers();
      navigate("/result");
    } catch (e) {
      setPhase("ask");
      setError((e as Error).message);
    }
  };

  if (phase === "analyzing") return <Analyzing />;

  return (
    <div className="screen question-screen">
      <NavBar title={tx("셀프 진단", "Self diagnosis")} onBack={back} right={<span className="t-en-small-m c-muted nowrap">{index + 1}/{total}</span>} />
      <div className="body stack-24 grow" style={{ paddingBottom: 36 }}>
        <Progress total={total} done={index + 1} />
        <div className="stack-12">
          <p className="t-eyebrow">{tx("질문", "Question")} {index + 1}</p>
          <h2 className="t-headline">
            {question.title[0]}
            <br />
            {question.title[1]}
          </h2>
          <p className="t-body c-sub">{question.hint}</p>
        </div>
        <div className={`swatch-grid swatch-grid--${question.layout}`} role="radiogroup" aria-label={tx(`질문 ${index + 1}`, `Question ${index + 1}`)}>
          {question.options.map((option) => (
            <SwatchOption
              key={option.value}
              swatch={option.swatch!}
              label={option.label}
              selected={selected === option.value}
              onSelect={() => setAnswers({ ...answers, [question.key]: option.value })}
            />
          ))}
        </div>
        {question.textOption && (
          <button
            type="button"
            role="radio"
            aria-checked={selected === question.textOption.value}
            className={`none-link t-small-m${selected === question.textOption.value ? " none-link--on" : ""}`}
            onClick={() => setAnswers({ ...answers, [question.key]: question.textOption!.value })}
          >
            {question.textOption.label}
          </button>
        )}
        <div className="grow" />
        {isLast && (
          <label className="consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span className="consent__box" aria-hidden />
            <span className="t-caption c-sub">{tx("진단 결과를 내 Beauty ID에 저장하는 데 동의해요 (언제든 삭제할 수 있어요)", "I agree to save my result to my Beauty ID (you can delete it anytime)")}</span>
          </label>
        )}
        {error && <p className="error-box">{error}</p>}
        <div className="row" style={{ gap: 12 }}>
          <button type="button" className="btn-secondary glass" style={{ width: 110 }} onClick={back}>
            {tx("이전", "Back")}
          </button>
          <button
            type="button"
            className="btn-primary grow"
            disabled={!selected || (isLast && !consent)}
            onClick={() => (isLast ? submit() : navigate(`/diagnosis/self/${index + 2}`))}
          >
            {isLast ? tx("결과 보기", "See result") : tx("다음", "Next")}
          </button>
        </div>
      </div>
    </div>
  );
}
