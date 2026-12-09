// Figma MOOD PICK M4 분석 중(576:25903 · 576:26136 · 576:26363). 저장 요청을 보내는 동안 단계 표시를 하나씩 채운다.
import { useEffect, useState } from "react";
import { OrbPulse } from "../components/Mood";
import type { Band } from "../data/mood";

const STEPS = ["기분 · 감정 · 원인 매칭", "최근 7일 무드 패턴 비교", "컬러 · 향 · 텍스처 고르는 중"];
/** 단계가 채워지는 시각(ms). 화면은 최소 2.4초 보인다(MoodSteps). */
const STEP_DONE_AT = [500, 1200, 1900];

export function MoodAnalyzing({ band }: { band: Band }) {
  const [done, setDone] = useState(0);

  useEffect(() => {
    const timers = STEP_DONE_AT.map((at, i) => setTimeout(() => setDone(i + 1), at));
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <div className="screen mood-screen">
      <div className="body mood-analyzing" aria-live="polite">
        <OrbPulse band={band} size={200} />
        <div className="stack-8" style={{ alignItems: "center" }}>
          <h2 className="mood-title" style={{ textAlign: "center" }}>
            감정 패턴을
            <br />
            분석하고 있어요
          </h2>
          <p className="mood-sub" style={{ textAlign: "center" }}>
            오늘 기록과 최근 7일 무드를 함께 살펴볼게요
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
