// Figma MOOD PICK M4 분석 중(730:36616 · 730:36810 · 730:36998). 저장 요청을 보내는 동안 단계 표시를 하나씩 채운다.
import { useEffect, useState } from "react";
import { MoodOrb } from "../components/Mood";
import type { Band } from "../data/mood";
import { tx } from "../lib/i18n";

/** 단계가 채워지는 시각(ms). 화면은 최소 2.4초 보인다(MoodSteps). */
const STEP_DONE_AT = [500, 1200, 1900];

export function MoodAnalyzing({ band }: { band: Band }) {
  const STEPS = [tx("기분 · 감정 · 원인 매칭", "Matching mood · feelings · causes"), tx("최근 7일 무드 패턴 비교", "Comparing your last 7 days"), tx("컬러 · 향 · 텍스처 고르는 중", "Picking color · scent · texture")];
  const [done, setDone] = useState(0);

  useEffect(() => {
    const timers = STEP_DONE_AT.map((at, i) => setTimeout(() => setDone(i + 1), at));
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <div className="screen mood-screen">
      <div className="body mood-analyzing" aria-live="polite">
        <MoodOrb band={band} size={200} />
        <div className="stack-8" style={{ alignItems: "center" }}>
          <h2 className="mood-title" style={{ textAlign: "center" }}>
            {tx("감정 패턴을", "Analyzing")}
            <br />
            {tx("분석하고 있어요", "your emotion pattern")}
          </h2>
          <p className="mood-sub" style={{ textAlign: "center" }}>
            {tx("오늘 기록과 최근 7일 무드를 함께 살펴볼게요", "Looking at today and your last 7 days together")}
          </p>
        </div>
        <ol className="mood-steps glass-mood">
          {STEPS.map((step, i) => (
            <li key={step} className={`mood-steps__item${i < done ? " mood-steps__item--done" : ""}`}>
              <span className="mood-steps__dot" aria-hidden>
                {i < done ? "✓" : "·"}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
