// Figma MOOD PICK M0 시작(576:25585). 기록 시작 → M1, 지난 기록 → H, ✕ → MOOD PICK 홈.
import { OrbPulse } from "../components/Mood";
import { navigate } from "../lib/router";
import { clearMoodDraft } from "../lib/store";

const STEPS = ["기분", "감정", "원인", "추천"];

export function MoodStart() {
  const start = () => {
    clearMoodDraft();
    navigate("/mood/level");
  };

  return (
    <div className="screen mood-screen">
      <header className="navbar">
        <button type="button" className="mood-x" aria-label="닫기" onClick={() => navigate("/mood")}>
          ✕
        </button>
      </header>
      <div className="body mood-start">
        <p className="mood-eyebrow">MOOD PICK</p>
        <OrbPulse band="mid" size={200} />
        <h2 className="mood-title" style={{ textAlign: "center" }}>
          오늘 기분에 맞는
          <br />
          뷰티를 골라드려요
        </h2>
        <p className="mood-sub" style={{ textAlign: "center" }}>
          기분을 기록하면 감정 패턴에 맞춰
          <br />
          컬러 · 향 · 텍스처를 추천해요. 1분이면 충분해요.
        </p>
        <div className="row" style={{ gap: 6 }}>
          {STEPS.map((step, i) => (
            <span key={step} className="row" style={{ gap: 6 }}>
              {i > 0 && <span className="mood-step-sep">›</span>}
              <span className="mood-step glass-mood">{step}</span>
            </span>
          ))}
        </div>
        <div className="grow" />
        <p className="mood-disclaimer">의학적 진단이 아닌, 기분 기록에 기반한 추천이에요.</p>
        <button type="button" className="btn-mood" onClick={start}>
          기분 기록 시작
        </button>
        <button type="button" className="btn-mood btn-mood--glass glass-mood" onClick={() => navigate("/mood/history")}>
          지난 무드 기록 보기
        </button>
      </div>
    </div>
  );
}
