// Figma 06 입력 · 방법 선택(306:7820)을 홈 첫 실행 안내 시트로 옮겼다.
// 톤을 아는 사람은 직접 선택(07)으로, 모르는 사람은 질문 4개 진단으로 보낸다. 닫으면 다시 띄우지 않는다.
import { useEffect, useRef } from "react";
import iconArrowRight from "../assets/figma/icon-arrow-right.svg";
import { SEASON_ORDER } from "../data/seasons";
import { SeasonUnit } from "./SeasonUnit";

export function OnboardingSheet({
  onKnow,
  onUnknown,
  onClose,
}: {
  onKnow: () => void;
  onUnknown: () => void;
  onClose: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="onboard-scrim" onClick={onClose}>
      <section
        className="onboard-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboard-title"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="onboard-sheet__handle" aria-hidden />
        <div className="stack-8">
          <p className="t-micro-b c-berry">내 톤</p>
          <h2 id="onboard-title" className="t-title-l">
            퍼스널컬러를
            <br />
            알고 계신가요?
          </h2>
          <p className="t-body c-sub">알려 주시면 이번 달 신상 립을 내 톤 순서로 보여 드릴게요.</p>
        </div>

        <button ref={first} type="button" className="onboard-option" onClick={onKnow}>
          <span className="onboard-option__units" aria-hidden>
            {SEASON_ORDER.map((s) => (
              <SeasonUnit key={s} season={s} size={20} />
            ))}
          </span>
          <span className="grow stack-4">
            <span className="t-subhead">네, 알고 있어요</span>
            <span className="t-caption c-sub">봄 웜 · 여름 쿨 · 가을 웜 · 겨울 쿨 중에서 바로 골라요</span>
            <span className="onboard-option__tag t-micro-b">약 30초 · 직접 선택</span>
          </span>
          <img src={iconArrowRight} alt="" className="icon-20" />
        </button>

        <button type="button" className="onboard-option onboard-option--accent" onClick={onUnknown}>
          <span className="onboard-option__q" aria-hidden>
            ?
          </span>
          <span className="grow stack-4">
            <span className="t-subhead">퍼스널컬러가 없어요</span>
            <span className="t-caption c-sub">질문 4개로 가장 가까운 톤을 찾아요. 사진은 선택이에요</span>
            <span className="onboard-option__tag t-micro-b">약 1분 · 가입 없이</span>
          </span>
          <img src={iconArrowRight} alt="" className="icon-20" />
        </button>

        <button type="button" className="onboard-later t-small-m c-sub" onClick={onClose}>
          먼저 둘러볼게요
        </button>
      </section>
    </div>
  );
}
