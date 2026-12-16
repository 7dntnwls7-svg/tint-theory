// Figma 15-0 체형 진단 시작(564:56998) · 15-1 ~ 15-1e 질문 5개(564:57037 · 57243 · 57285 · 57327 · 57369) · 15-0b 직접 선택(564:57794).
// 마지막 질문과 직접 선택에서 저장 동의를 받고 POST /diagnoses(type=body)로 보낸다. 판정은 서버가 한다.
import { useState } from "react";
import { tx } from "../lib/i18n";
import radioOn from "../assets/figma/skin-radio-on.svg";
import { api } from "../api/client";
import { NavBar, Progress } from "../components/NavBar";
import { BODY_ORDER, BODY_QUESTIONS, BODY_TYPES, type BodyAnswers, type BodyType } from "../data/body";
import { SEASON_ORDER } from "../data/seasons";
import { navigate } from "../lib/router";
import { clearBodyAnswers, useBodyAnswers, useLastBody } from "../lib/store";
import { Analyzing } from "./Analyzing";
import { MIN_ANALYZING_MS } from "./SelfQuestion";

const analyzingSteps = () => [tx("답변 5개 모으기", "Collecting 5 answers"), tx("골격·질감 답변 나누기", "Sorting frame and texture answers"), tx("3가지 체형과 비교하기", "Comparing with 3 body types"), tx("일치도 계산하기", "Calculating match")];
const consentText = () => tx("체형 결과를 내 Beauty ID에 저장하는 데 동의해요 (언제든 삭제할 수 있어요)", "I agree to save my body type result to my Beauty ID (you can delete it anytime)");

export function BodyStart() {
  return (
    <div className="screen">
      <NavBar title={tx("체형 진단", "Body Type")} onBack={() => navigate("/diagnosis")} />
      <div className="body body-start">
        <div className="stack-12">
          <p className="t-caption-b c-berry">{tx("BODY TYPE · 골격 진단", "BODY TYPE · Frame analysis")}</p>
          <h2 className="t-headline">
            {tx("내 체형에 어울리는 옷,", "Find clothes that suit")}
            <br />
            {tx("질문 5개로 찾아요", "your body type in 5 questions")}
          </h2>
          <p className="t-body c-sub">{tx("타고난 뼈대와 살의 질감으로 나누는 3가지 체형이에요. 퍼스널컬러와 합쳐 핏과 색을 함께 추천해요.", "Three body types based on your natural frame and flesh texture. Combined with your personal color, we recommend both fit and color.")}</p>
        </div>
        <div className="stack-12">
          {BODY_ORDER.map((key) => {
            const info = BODY_TYPES[key];
            return (
              <div key={key} className="body-type">
                <span className={`body-badge body-badge--${key}`}>{info.letter}</span>
                <span className="grow stack-4">
                  <span className="t-subhead">{info.label}</span>
                  <span className="t-caption c-sub">{info.startDesc}</span>
                </span>
              </div>
            );
          })}
        </div>
        <p className="body-meta t-caption-m c-sub">{tx("질문 5개 · 약 1분 · 결과는 3가지 타입 중 하나와 일치도로 알려드려요", "5 questions · about 1 min · your result is one of 3 types with a match score")}</p>
        <div className="stack-12">
          <button type="button" className="btn-primary" onClick={() => navigate("/body/q/1")}>
            {tx("진단 시작하기", "Start")}
          </button>
          <button type="button" className="btn-secondary glass" onClick={() => navigate("/body/manual")}>
            {tx("체형을 알고 있어요 · 직접 선택", "I know my type · Choose manually")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 15-1 · 15-0b 공통 선택 카드(skin-option과 같은 Figma OptionCard) */
function BodyOptions({ label, options, value, onChoose }: {
  label: string;
  options: { value: BodyType; title: string; desc: string }[];
  value: BodyType | undefined;
  onChoose: (value: BodyType) => void;
}) {
  return (
    <div className="stack-12" role="radiogroup" aria-label={label}>
      {options.map((option) => {
        const on = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            className={`skin-option body-option${on ? " skin-option--on" : ""}`}
            onClick={() => onChoose(option.value)}
          >
            <span className="grow stack-4">
              <span className="t-subhead">{option.title}</span>
              <span className="t-caption c-sub">{option.desc}</span>
            </span>
            {on ? <img src={radioOn} alt="" width={24} height={24} /> : <span className="skin-radio" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}

function Consent({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="consent">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="consent__box" aria-hidden />
      <span className="t-caption c-sub">{consentText()}</span>
    </label>
  );
}

export function BodyQuestion({ index }: { index: number }) {
  const question = BODY_QUESTIONS[index];
  const total = BODY_QUESTIONS.length;
  const isLast = index === total - 1;
  const [answers, setAnswers] = useBodyAnswers();
  const [, setLastBody] = useLastBody();
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<"ask" | "analyzing">("ask");
  const [error, setError] = useState<string | null>(null);
  const selected = answers[question.key];

  const back = () => navigate(index === 0 ? "/body" : `/body/q/${index}`);

  const submit = async () => {
    if (!BODY_QUESTIONS.every((q) => answers[q.key])) {
      setError(tx("앞 질문에 답하지 않은 항목이 있어요.", "Some earlier questions are unanswered."));
      return;
    }
    setError(null);
    setPhase("analyzing");
    const started = Date.now();
    try {
      const response = await api.submitBodyDiagnosis(answers as BodyAnswers, consent);
      const wait = MIN_ANALYZING_MS - (Date.now() - started);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      setLastBody({ answers: answers as BodyAnswers, response });
      clearBodyAnswers();
      navigate("/body/result");
    } catch (e) {
      setPhase("ask");
      setError((e as Error).message);
    }
  };

  if (phase === "analyzing") {
    return (
      <Analyzing
        title={tx("내 체형을 정리하고 있어요", "Working out your body type")}
        badge={tx("답변을 3가지 체형과 비교하는 중", "Comparing answers with 3 body types")}
        steps={analyzingSteps()}
        note={tx("질문 답만 보내요 · 사진은 쓰지 않아요", "Only your answers are sent · no photos used")}
        loader={BODY_ORDER.map((key, i) => (
          <span key={key} className={`skin-loader-tile loader-unit loader-unit--${SEASON_ORDER[i]}`}>
            {BODY_TYPES[key].letter}
          </span>
        ))}
      />
    );
  }

  return (
    <div className="screen question-screen">
      <NavBar title={tx("체형 진단", "Body Type")} onBack={back} right={<span className="t-en-small-m c-muted nowrap">{index + 1}/{total}</span>} />
      <div className="body stack-24 grow" style={{ paddingBottom: 36 }}>
        <Progress total={total} done={index + 1} />
        <div className="stack-12">
          <p className="t-micro-b c-berry">{question.eyebrow}</p>
          <h2 className="t-title-l">
            {question.title[0]}
            <br />
            {question.title[1]}
          </h2>
          <p className="t-body c-sub">{question.hint}</p>
        </div>
        <BodyOptions
          label={question.eyebrow}
          options={question.options}
          value={selected}
          onChoose={(value) => setAnswers({ ...answers, [question.key]: value })}
        />
        <div className="grow" />
        {isLast && <Consent checked={consent} onChange={setConsent} />}
        {error && <p className="error-box">{error}</p>}
        <div className="row" style={{ gap: 12 }}>
          <button type="button" className="btn-secondary glass" style={{ width: 110 }} onClick={back}>
            {tx("이전", "Back")}
          </button>
          <button
            type="button"
            className="btn-primary grow"
            disabled={!selected || (isLast && !consent)}
            onClick={() => (isLast ? submit() : navigate(`/body/q/${index + 2}`))}
          >
            {isLast ? tx("결과 보기", "See result") : tx("다음", "Next")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function BodyManual() {
  const [, setLastBody] = useLastBody();
  const [choice, setChoice] = useState<BodyType | undefined>();
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!choice) return;
    setBusy(true);
    setError(null);
    try {
      const response = await api.submitBodyManual(choice, consent);
      setLastBody({ response });
      navigate("/body/result");
    } catch (e) {
      setBusy(false);
      setError((e as Error).message);
    }
  };

  return (
    <div className="screen question-screen">
      <NavBar title={tx("체형 직접 선택", "Choose Body Type")} onBack={() => navigate("/body")} />
      <div className="body stack-24 grow" style={{ paddingBottom: 36 }}>
        <div className="stack-12">
          <p className="t-micro-b c-berry">{tx("BODY TYPE · 직접 선택", "BODY TYPE · Manual")}</p>
          <h2 className="t-title-l">
            {tx("내 체형을", "Choose")}
            <br />
            {tx("골라 주세요", "your body type")}
          </h2>
          <p className="t-body c-sub">{tx("잘 모르겠으면 질문 5개로 1분 만에 진단할 수 있어요.", "Not sure? Answer 5 questions and find out in a minute.")}</p>
        </div>
        <BodyOptions
          label={tx("체형", "Body type")}
          options={BODY_ORDER.map((key) => ({ value: key, title: BODY_TYPES[key].label, desc: BODY_TYPES[key].manualDesc }))}
          value={choice}
          onChoose={setChoice}
        />
        <div className="grow" />
        <Consent checked={consent} onChange={setConsent} />
        {error && <p className="error-box">{error}</p>}
        <div className="row" style={{ gap: 12 }}>
          <button type="button" className="btn-secondary glass" style={{ width: 110 }} onClick={() => navigate("/body/q/1")}>
            {tx("1분 진단하기", "1-min quiz")}
          </button>
          <button type="button" className="btn-primary grow" disabled={!choice || !consent || busy} onClick={submit}>
            {tx("이 체형으로 결과 보기", "See result for this type")}
          </button>
        </div>
      </div>
    </div>
  );
}
