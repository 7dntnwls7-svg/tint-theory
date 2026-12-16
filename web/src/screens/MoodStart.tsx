// Figma MOOD PICK M0 시작(730:36412). 기록 시작 → M1, 지난 기록 → H, ✕ → MOOD PICK 홈.
import { MoodOrb } from "../components/Mood";
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { clearMoodDraft } from "../lib/store";

export function MoodStart() {
  const STEPS = [tx("기분", "Mood"), tx("감정", "Feelings"), tx("원인", "Causes"), tx("추천", "Picks")];
  const start = () => {
    clearMoodDraft();
    navigate("/mood/level");
  };

  return (
    <div className="screen mood-screen">
      <header className="navbar">
        <button type="button" className="mood-x" aria-label={tx("닫기", "Close")} onClick={() => navigate("/mood")}>
          ✕
        </button>
      </header>
      <div className="body mood-start">
        <p className="mood-eyebrow">MOOD PICK</p>
        <MoodOrb band="mid" size={200} />
        <h2 className="mood-title" style={{ textAlign: "center" }}>
          {tx("오늘 기분에 맞는", "Beauty picks")}
          <br />
          {tx("뷰티를 골라드려요", "for your mood today")}
        </h2>
        <p className="mood-sub" style={{ textAlign: "center" }}>
          {tx("기분을 기록하면 감정 패턴에 맞춰", "Log your mood and we’ll suggest")}
          <br />
          {tx("컬러 · 향 · 텍스처를 추천해요. 1분이면 충분해요.", "color · scent · texture. Takes about a minute.")}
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
        <p className="mood-disclaimer">{tx("의학적 진단이 아닌, 기분 기록에 기반한 추천이에요.", "Based on your mood log, not a medical diagnosis.")}</p>
        <button type="button" className="btn-mood" onClick={start}>
          {tx("기분 기록 시작", "Start mood log")}
        </button>
        <button type="button" className="btn-mood btn-mood--glass glass-mood" onClick={() => navigate("/mood/history")}>
          {tx("지난 무드 기록 보기", "View past mood logs")}
        </button>
      </div>
    </div>
  );
}
