// Figma 08-5 분석 중(564:49078). 계절 유닛이 봄→여름→가을→겨울 순서로 켜지고, 단계가 차례로 체크된다(2.4초 반복).
import stepFill from "../assets/figma/step-fill.svg";
import { SeasonUnit } from "../components/SeasonUnit";
import { SEASON_ORDER } from "../data/seasons";

const STEPS = ["답변과 측정값 정리하기", "피부 밝기와 웜·쿨 정도 계산하기", "잘 어울리는 색 반응 모으기", "4계절 색과 비교하기"];

export function Analyzing() {
  return (
    <div className="screen analyzing" aria-live="polite">
      <div className="analyzing__body">
        <div className="analyzing__loader">
          {SEASON_ORDER.map((season) => (
            <SeasonUnit key={season} season={season} size={48} className={`loader-unit loader-unit--${season}`} />
          ))}
        </div>
        <p className="t-title-l nowrap">내 톤을 분석하고 있어요</p>
        <p className="ai-typing t-caption-m c-sub">AI가 근거를 찾는 중</p>
        <div className="analyzing__steps glass">
          {STEPS.map((step, i) => (
            <div key={step} className={`analyzing__step analyzing__step--${i}`}>
              <span className="step-dot">
                <span className="step-dot__idle">·</span>
                <img src={stepFill} alt="" width={24} height={24} className="step-dot__fill" />
                <span className="step-dot__check">✓</span>
              </span>
              <span className="t-small-m step-label">{step}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="analyzing__privacy t-small-m c-muted">사진은 기기 안에서만 분석하고 저장하지 않아요</p>
    </div>
  );
}
