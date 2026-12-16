// Figma 08-5 분석 중(564:49078). 계절 유닛이 봄→여름→가을→겨울 순서로 켜지고, 단계가 차례로 체크된다(2.4초 반복).
// 피부 진단은 별도 프레임이 없어 같은 화면에 문구·로더만 바꿔 쓴다.
import type { ReactNode } from "react";
import stepFill from "../assets/figma/step-fill.svg";
import { SeasonUnit } from "../components/SeasonUnit";
import { SEASON_ORDER } from "../data/seasons";
import { tx } from "../lib/i18n";

const defaultSteps = () => [
  tx("답변과 측정값 정리하기", "Sorting your answers and measurements"),
  tx("피부 밝기와 웜·쿨 정도 계산하기", "Estimating skin brightness and warm/cool"),
  tx("잘 어울리는 색 반응 모으기", "Gathering how colors suit you"),
  tx("4계절 색과 비교하기", "Comparing with the 4 seasons"),
];

export function Analyzing({
  title = tx("내 톤을 분석하고 있어요", "Analyzing your tone"),
  badge = tx("AI가 근거를 찾는 중", "AI is finding evidence"),
  steps = defaultSteps(),
  note = tx("사진은 기기 안에서만 분석하고 저장하지 않아요", "Photos are analyzed on your device and never saved"),
  loader,
}: {
  title?: string;
  badge?: string;
  steps?: string[];
  note?: string;
  /** 로더 자리. 자식에 loader-unit loader-unit--{계절} 클래스를 주면 같은 순서로 켜진다. */
  loader?: ReactNode;
}) {
  return (
    <div className="screen analyzing" aria-live="polite">
      <div className="analyzing__body">
        <div className="analyzing__loader">
          {loader ??
            SEASON_ORDER.map((season) => (
              <SeasonUnit key={season} season={season} size={48} className={`loader-unit loader-unit--${season}`} />
            ))}
        </div>
        <p className="t-title-l nowrap">{title}</p>
        <p className="ai-typing t-caption-m c-sub">{badge}</p>
        <div className="analyzing__steps glass">
          {steps.map((step, i) => (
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
      <p className="analyzing__privacy t-small-m c-muted">{note}</p>
    </div>
  );
}
