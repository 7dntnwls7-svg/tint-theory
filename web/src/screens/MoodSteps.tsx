// Figma MOOD PICK M1 기분(564:53060 외 5단계) · M2 감정(576:25652 외) · M3 원인(576:25697 외).
// M3에서 저장 동의를 받은 뒤에만 POST /mood-logs로 보낸다(Figma에는 동의 칸이 없지만 셀프 진단과 같은 규칙으로 더했다).
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import factorIcon from "../assets/figma/mood-factor-icon.svg";
import sliderStep from "../assets/figma/mood-slider-step.svg";
import sliderThumb from "../assets/figma/mood-slider-thumb.svg";
import { api, type MoodFactor as Factor } from "../api/client";
import { MoodClose, OrbPulse } from "../components/Mood";
import { NavBar } from "../components/NavBar";
import { BANDS, EMOTION_MAX, EMOTION_WORD_MAX, FACTORS, LEVELS, NOTE_MAX, factorLabel, isCustomEmotion, levelInfo } from "../data/mood";
import { navigate } from "../lib/router";
import { useMoodDraft } from "../lib/store";
import { MoodAnalyzing } from "./MoodAnalyzing";

/** 분석 중 화면을 최소 이 시간만큼 보여 준다(셀프 진단과 같은 2.4초). */
const MIN_ANALYZING_MS = 2400;
/** 슬라이더 점 중심이 양 끝에서 떨어진 거리(Figma 342 폭에서 20px) */
const SLIDER_EDGE = 20;
const SWIPE_PX = 24;

const clampLevel = (level: number) => Math.min(5, Math.max(1, level));

/* ── M1 기분 ── */
export function MoodLevel() {
  const [draft, setDraft] = useMoodDraft();
  const info = levelInfo(draft.level);
  const sliderRef = useRef<HTMLDivElement>(null);
  const swipeFrom = useRef<number | null>(null);
  const swiped = useRef(false);

  const setLevel = (next: number) => {
    const level = clampLevel(next);
    if (level === draft.level) return;
    // 기분 구간이 바뀌면 그 구간 단어가 아닌 선택은 지운다(직접 입력한 단어는 남긴다).
    const words = BANDS[levelInfo(level).band].emotions;
    setDraft((prev) => ({ ...prev, level, emotions: prev.emotions.filter((w) => isCustomEmotion(w) || words.includes(w)) }));
  };

  const levelAt = (clientX: number) => {
    const rect = sliderRef.current!.getBoundingClientRect();
    const step = (rect.width - SLIDER_EDGE * 2) / 4;
    return Math.round((clientX - rect.left - SLIDER_EDGE) / step) + 1;
  };

  const onSliderDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setLevel(levelAt(e.clientX));
  };
  const onSliderMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.buttons) setLevel(levelAt(e.clientX));
  };
  const onSliderKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (next) setLevel(draft.level + next);
    else if (e.key === "Home") setLevel(1);
    else if (e.key === "End") setLevel(5);
    else return;
    e.preventDefault();
  };

  // 동그라미: 밀면 한 단계씩, 누르면 다음 단계(5 다음은 1)
  const onOrbUp = (e: PointerEvent<HTMLButtonElement>) => {
    const dx = e.clientX - (swipeFrom.current ?? e.clientX);
    swipeFrom.current = null;
    swiped.current = Math.abs(dx) > SWIPE_PX;
    if (swiped.current) setLevel(draft.level + Math.sign(dx));
  };
  const onOrbClick = () => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    setLevel(draft.level === 5 ? 1 : draft.level + 1);
  };

  return (
    <div
      className="screen mood-screen mood-level"
      style={{ background: `linear-gradient(180deg, rgb(${info.bg}) 0%, rgba(${info.bg}, 0.55) 62%, #fffbf7 100%)` }}
    >
      <NavBar title="기분" clear onBack={() => navigate("/mood/start")} right={<MoodClose tone="berry" />} />
      <div className="body mood-level__body">
        <h2 className="mood-level__title">
          오늘 기분은 어떤가요?
          <br />
          동그라미를 밀거나 눌러 보세요
        </h2>
        <button
          type="button"
          className="mood-level__orb"
          aria-label={`기분 단계 바꾸기, 지금 ${info.label}`}
          onPointerDown={(e) => (swipeFrom.current = e.clientX)}
          onPointerUp={onOrbUp}
          onClick={onOrbClick}
        >
          <img
            key={info.level}
            src={info.orb.src}
            alt=""
            draggable={false}
            style={{ width: info.orb.width, height: info.orb.height, left: info.orb.left, top: info.orb.top }}
          />
        </button>
        <p className="mood-level__label">{info.label}</p>
        <p className="mood-level__sub">{info.sub}</p>
        <div
          ref={sliderRef}
          className="mood-slider"
          role="slider"
          tabIndex={0}
          aria-label="오늘 기분"
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={draft.level}
          aria-valuetext={info.label}
          onPointerDown={onSliderDown}
          onPointerMove={onSliderMove}
          onKeyDown={onSliderKey}
        >
          <div className="mood-slider__track">
            {LEVELS.map((l) => (
              <img key={l.level} src={sliderStep} alt="" className="mood-slider__step" style={{ left: `calc(${SLIDER_EDGE - 2}px + (100% - ${SLIDER_EDGE * 2}px) * ${(l.level - 1) / 4})` }} />
            ))}
            <span className="mood-slider__thumb" style={{ left: `calc(4px + (100% - ${SLIDER_EDGE * 2}px) * ${(draft.level - 1) / 4})` }}>
              <img src={sliderThumb} alt="" />
            </span>
          </div>
          <div className="row-between mood-slider__ends">
            <span>{LEVELS[0].label}</span>
            <span>{LEVELS[4].label}</span>
          </div>
        </div>
        <button type="button" className="btn-mood mood-level__next" onClick={() => navigate("/mood/emotion")}>
          다음
        </button>
      </div>
    </div>
  );
}

/** M2·M3 위쪽: 오브 + 오늘의 기분 */
function MoodHeader({ level }: { level: number }) {
  const info = levelInfo(level);
  return (
    <div className="row" style={{ gap: 14 }}>
      <OrbPulse band={info.band} size={84} />
      <div>
        <p className="mood-caption">오늘의 기분</p>
        <p className="mood-header__label">{info.label}</p>
      </div>
    </div>
  );
}

/* ── M2 감정 ── */
export function MoodEmotion() {
  const [draft, setDraft] = useMoodDraft();
  const band = BANDS[levelInfo(draft.level).band];
  const [typing, setTyping] = useState(false);
  const [word, setWord] = useState("");
  const words = [...band.emotions, ...draft.emotions.filter(isCustomEmotion)];
  const full = draft.emotions.length >= EMOTION_MAX;

  const toggle = (w: string) =>
    setDraft((prev) => ({
      ...prev,
      emotions: prev.emotions.includes(w) ? prev.emotions.filter((e) => e !== w) : prev.emotions.length < EMOTION_MAX ? [...prev.emotions, w] : prev.emotions,
    }));

  const addWord = () => {
    const w = word.trim().slice(0, EMOTION_WORD_MAX);
    if (w && !draft.emotions.includes(w) && !full) setDraft((prev) => ({ ...prev, emotions: [...prev.emotions, w] }));
    setWord("");
    setTyping(false);
  };

  return (
    <div className="screen mood-screen">
      <NavBar title="감정" onBack={() => navigate("/mood/level")} right={<MoodClose />} />
      <div className="body mood-form">
        <MoodHeader level={draft.level} />
        <div className="stack-8">
          <h2 className="mood-title">
            어떤 감정이 가장 잘
            <br />
            표현되나요?
          </h2>
          <p className="mood-sub">여러 개 골라도 괜찮아요. 고를수록 추천이 정확해져요.</p>
        </div>
        <div className="mood-chips">
          {words.map((w) => {
            const on = draft.emotions.includes(w);
            return (
              <button key={w} type="button" aria-pressed={on} disabled={!on && full} className={`mood-chip glass-mood${on ? " mood-chip--on" : ""}`} onClick={() => toggle(w)}>
                {w}
              </button>
            );
          })}
          {typing ? (
            <form
              className="mood-chip mood-chip--input"
              onSubmit={(e) => {
                e.preventDefault();
                addWord();
              }}
            >
              <input autoFocus value={word} maxLength={EMOTION_WORD_MAX} placeholder="감정 단어" aria-label="감정 직접 입력" onChange={(e) => setWord(e.target.value)} />
              <button type="submit">추가</button>
            </form>
          ) : (
            <button type="button" className="mood-chip mood-chip--add" disabled={full} onClick={() => setTyping(true)}>
              + 직접 입력
            </button>
          )}
        </div>
        {full && <p className="mood-caption">감정은 {EMOTION_MAX}개까지 고를 수 있어요.</p>}
        <div className="grow" />
        <button type="button" className="btn-mood" disabled={draft.emotions.length === 0} onClick={() => navigate("/mood/factor")}>
          다음
        </button>
      </div>
    </div>
  );
}

/* ── M3 원인 (+ M4 분석 중) ── */
export function MoodFactor() {
  const [draft, setDraft] = useMoodDraft();
  const info = levelInfo(draft.level);
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<"ask" | "analyzing">("ask");
  const [error, setError] = useState<string | null>(null);

  const toggle = (factor: Factor) =>
    setDraft((prev) => ({
      ...prev,
      factors: prev.factors.includes(factor) ? prev.factors.filter((f) => f !== factor) : [...prev.factors, factor],
    }));

  const submit = async () => {
    setError(null);
    setPhase("analyzing");
    const started = Date.now();
    try {
      const log = await api.postMoodLog({
        level: draft.level,
        emotions: draft.emotions,
        factors: draft.factors,
        note: draft.note.trim() || null,
        consent,
      });
      const wait = MIN_ANALYZING_MS - (Date.now() - started);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      setDraft((prev) => ({ ...prev, log, rec: undefined, added: undefined }));
      navigate("/mood/result");
    } catch (e) {
      setPhase("ask");
      setError((e as Error).message);
    }
  };

  if (phase === "analyzing") return <MoodAnalyzing band={info.band} />;

  return (
    <div className="screen mood-screen">
      <NavBar title="원인" onBack={() => navigate("/mood/emotion")} right={<MoodClose />} />
      <div className="body mood-form">
        <div className="stack-8">
          <h2 className="mood-title">
            어떤 일이 영향을
            <br />
            주었나요?
          </h2>
          <p className="mood-sub">기분에 영향을 준 일을 모두 골라 주세요.</p>
        </div>
        <div className="mood-factors">
          {FACTORS.map((factor) => {
            const on = draft.factors.includes(factor);
            return (
              <button key={factor} type="button" aria-pressed={on} className={`mood-factor glass-mood${on ? " mood-factor--on" : ""}`} onClick={() => toggle(factor)}>
                <img src={factorIcon} alt="" width={26} height={26} />
                {factorLabel(factor)}
              </button>
            );
          })}
        </div>
        <label className="mood-memo glass-mood">
          <span className="mood-memo__label">한 줄 메모 (선택)</span>
          <input
            value={draft.note}
            maxLength={NOTE_MAX}
            placeholder={BANDS[info.band].memo}
            onChange={(e) => {
              const note = e.target.value;
              setDraft((prev) => ({ ...prev, note }));
            }}
          />
        </label>
        <div className="grow" />
        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span className="consent__box" aria-hidden />
          <span className="t-caption c-sub">오늘 기분·감정·원인·메모를 내 무드 기록에 저장하는 데 동의해요 (언제든 삭제할 수 있어요)</span>
        </label>
        {error && <p className="error-box">{error}</p>}
        <button type="button" className="btn-mood" disabled={!consent} onClick={submit}>
          분석하기
        </button>
      </div>
    </div>
  );
}
