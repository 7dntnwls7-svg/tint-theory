// 홈에 뜨는 팝업 두 개.
// 1) 앱을 열 때마다 '퍼스널컬러를 알고 있나요?'를 먼저 묻는다(Figma에 없는 화면이라 기존 카드·버튼 스타일로 만들었다).
//    지난 진단이 있으면 '내 톤 결과 보기'·'다시 진단하기', 없으면 '1분 진단하기'를 보여 준다.
// 2) 그다음 Figma ⑥ 이벤트 · 홀리데이 쿠폰(드래그 팝업) E-1 썰매 끌기 → E-2 집에 도착 → E-3 선물 도착.
// 둘 다 이번 세션에 한 번만 띄운다. 쿠폰팩을 이미 받았으면 홀리데이 팝업은 띄우지 않는다.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import bow from "../assets/figma/holiday-bow.svg";
import close from "../assets/figma/holiday-close.svg";
import hintTail from "../assets/figma/holiday-hint-tail.svg";
import notch from "../assets/figma/holiday-notch.svg";
import roof from "../assets/figma/holiday-roof.svg";
import sleigh from "../assets/figma/holiday-sleigh.svg";
import snow from "../assets/figma/holiday-snow.svg";
import snowHill from "../assets/figma/holiday-snow-hill.svg";
import track from "../assets/figma/holiday-track.svg";
import wreath from "../assets/figma/holiday-wreath.svg";
import wreathDot from "../assets/figma/holiday-wreath-dot.svg";
import { SEASON_ORDER } from "../data/seasons";
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { markSeenThisSession, seenThisSession, useHolidayCoupons, useLastDiagnosis } from "../lib/store";
import { Buddy } from "./Buddy";

type Popup = "tone" | "holiday" | null;

export function HomePopups() {
  const [lastDiagnosis] = useLastDiagnosis();
  const [couponsClaimed] = useHolidayCoupons();
  const [popup, setPopup] = useState<Popup>(() => {
    // 진단 기록이 남아 있어도 앱을 새로 열면(새 탭·start-dev) 한 번은 묻는다.
    if (!seenThisSession("tonePromptClosed")) return "tone";
    if (!couponsClaimed && !seenThisSession("holidayPopupClosed")) return "holiday";
    return null;
  });

  if (popup === "tone") {
    return (
      <TonePrompt
        hasDiagnosis={!!lastDiagnosis}
        onResult={() => {
          markSeenThisSession("tonePromptClosed");
          navigate("/result");
        }}
        onLater={() => {
          markSeenThisSession("tonePromptClosed");
          // 저장이 막혀도 안내가 다시 뜨지 않게 퍼스널컬러 조건은 빼고 홀리데이만 본다.
          setPopup(!couponsClaimed && !seenThisSession("holidayPopupClosed") ? "holiday" : null);
        }}
        onStart={() => {
          markSeenThisSession("tonePromptClosed");
          navigate("/diagnosis/self/1");
        }}
      />
    );
  }
  if (popup === "holiday") {
    return (
      <HolidayPopup
        onClose={() => {
          markSeenThisSession("holidayPopupClosed");
          setPopup(null);
        }}
        onOpen={() => {
          markSeenThisSession("holidayPopupClosed");
          navigate("/holiday");
        }}
      />
    );
  }
  return null;
}

/**
 * 화면을 덮는 층(스플래시·팝업)이 떠 있는 동안 같은 부모 안의 다른 요소(가려진 홈·하단 내비)를 inert로 막아
 * Tab·스크린리더가 뒤로 새지 않게 하고, 닫히면 원래 포커스로 돌려준다.
 */
export function useCoverLayer(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const layer = root.current;
    const parent = layer?.parentElement;
    if (!layer || !parent) return;
    const before = document.activeElement as HTMLElement | null;
    const blocked = Array.from(parent.children).filter((el): el is HTMLElement => el !== layer && el instanceof HTMLElement && !el.inert);
    blocked.forEach((el) => (el.inert = true));
    return () => {
      blocked.forEach((el) => (el.inert = false));
      if (before?.isConnected && document.activeElement === document.body) before.focus();
    };
  }, [root]);
}

/** 어두운 배경 + 가운데 팝업. Esc로 닫고, 열릴 때 첫 버튼으로 포커스를 옮긴다. */
function Modal({
  label,
  onClose,
  children,
  className,
  style,
  layerRef,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  layerRef?: RefObject<HTMLDivElement | null>;
}) {
  const ownRef = useRef<HTMLDivElement>(null);
  const root = layerRef ?? ownRef;
  const closeRef = useRef(onClose);
  useLayoutEffect(() => {
    closeRef.current = onClose;
  });
  useCoverLayer(root);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [root]);
  return (
    <div className="popup-layer" ref={root}>
      <div className="popup-dim" onClick={onClose} aria-hidden />
      <div className={`popup${className ? ` ${className}` : ""}`} style={style} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

function TonePrompt({
  hasDiagnosis,
  onLater,
  onStart,
  onResult,
}: {
  hasDiagnosis: boolean;
  onLater: () => void;
  onStart: () => void;
  onResult: () => void;
}) {
  return (
    <Modal label={tx("퍼스널컬러 진단 안내", "Personal color test")} onClose={onLater} className="tone-prompt">
      <span className="tone-prompt__units" aria-hidden>
        {SEASON_ORDER.map((s) => (
          <Buddy key={s} season={s} size={40} />
        ))}
      </span>
      <div className="stack-8" style={{ textAlign: "center" }}>
        <p className="t-eyebrow">PERSONAL COLOR</p>
        <h2 className="t-title-l">{tx("퍼스널컬러를 알고 있나요?", "Do you know your personal color?")}</h2>
        <p className="t-body c-sub">
          {hasDiagnosis
            ? tx("지난 진단 결과로 바로 추천을 보거나", "See picks from your last result")
            : tx("질문 4개, 1분이면 내 톤을 찾고", "Answer 4 questions in a minute")}
          <br />
          {hasDiagnosis
            ? tx("다시 진단할 수 있어요.", "or take the test again.")
            : tx("톤에 맞는 립을 골라드려요.", "and get lips picked for your tone.")}
        </p>
      </div>
      <div className="stack-8" style={{ width: "100%" }}>
        {hasDiagnosis ? (
          <>
            <button type="button" className="btn-primary" onClick={onResult} data-autofocus>
              {tx("알아요 · 내 톤 결과 보기", "Yes · See my result")}
            </button>
            <button type="button" className="tone-prompt__later" onClick={onStart}>
              {tx("다시 진단할래요", "Take the test again")}
            </button>
          </>
        ) : (
          <button type="button" className="btn-primary" onClick={onStart} data-autofocus>
            {tx("몰라요 · 1분 진단하기", "Not sure · 1-min test")}
          </button>
        )}
        <button type="button" className="tone-prompt__later" onClick={onLater}>
          {tx("나중에 할게요", "Maybe later")}
        </button>
      </div>
    </Modal>
  );
}

/** 팝업 원본 크기(Figma Popup 354×560). 좁은 화면에서는 통째로 줄인다. */
const POPUP_W = 354;
const POPUP_H = 560;
/** 썰매 왼쪽 위치: E-1 출발 → E-2 도착 */
const SLEIGH_START = -24;
const SLEIGH_END = 68;
/** 이만큼 끌고 놓으면 도착으로 본다 */
const ARRIVE_AT = SLEIGH_START + (SLEIGH_END - SLEIGH_START) * 0.6;
/** E-2 → E-3 넘어가는 시간(Figma After delay) */
const GIFT_DELAY_MS = 1200;

/** 팝업 층(데스크톱은 기기 프레임, 모바일은 화면) 크기에 맞춰 위아래·양옆 16px 여백이 남도록 줄이는 비율 */
function usePopupScale(layer: RefObject<HTMLDivElement | null>) {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = layer.current;
    if (!el) return;
    const update = () => setScale(Math.min(1, (el.clientWidth - 32) / POPUP_W, (el.clientHeight - 32) / POPUP_H));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [layer]);
  return scale;
}

const clampSleigh = (value: number) => Math.min(SLEIGH_END, Math.max(SLEIGH_START, value));

type Phase = "drag" | "arrived" | "gift";

function HolidayPopup({ onClose, onOpen }: { onClose: () => void; onOpen: () => void }) {
  const layer = useRef<HTMLDivElement>(null);
  const scale = usePopupScale(layer);
  const [phase, setPhase] = useState<Phase>("drag");
  const [x, setX] = useState(SLEIGH_START);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ pointerId: number; fromClientX: number; fromX: number } | null>(null);
  const ticket = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (phase === "arrived") {
      // 끌기 힌트 버튼이 사라지므로 포커스를 닫기 버튼으로 옮겨 둔다.
      if (document.activeElement === document.body || !document.activeElement?.isConnected) closeButton.current?.focus();
      const timer = window.setTimeout(() => setPhase("gift"), GIFT_DELAY_MS);
      return () => window.clearTimeout(timer);
    }
    if (phase === "gift") ticket.current?.focus();
  }, [phase]);

  const arrive = () => {
    setX(SLEIGH_END);
    setPhase("arrived");
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // 이미 끄는 중이면 두 번째 손가락은 무시한다.
    if (phase !== "drag" || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointerId: e.pointerId, fromClientX: e.clientX, fromX: x };
    setDragging(true);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    setX(clampSleigh(d.fromX + (e.clientX - d.fromClientX) / scale));
  };
  // 놓은 위치는 마지막 렌더의 x가 아니라 이 이벤트 좌표로 다시 계산한다(빠르게 끌고 놓아도 맞게).
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (clampSleigh(d.fromX + (e.clientX - d.fromClientX) / scale) >= ARRIVE_AT) arrive();
    else setX(SLEIGH_START);
  };
  // 전화 수신 등으로 끌기가 끊기면(cancel·캡처 상실) 도착으로 보지 않고 제자리로 돌린다.
  const onDragAbort = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    setX(SLEIGH_START);
  };

  return (
    <Modal
      label={tx("홀리데이 이벤트", "Holiday event")}
      onClose={onClose}
      className="holiday-popup-frame"
      style={{ width: POPUP_W * scale, height: POPUP_H * scale }}
      layerRef={layer}
    >
      <div className={`holiday-popup holiday-popup--${phase}`} style={{ transform: `scale(${scale})` }}>
        <img src={snow} alt="" className="hp-abs" style={{ left: 0, top: 0 }} width={354} height={560} />
        <h2 className="hp-title">
          {tx("산타 버디를 ", "Pull Santa Buddy ")}
          <span className="c-aura-pink">{tx("집", "home")}</span>
          {tx("으로", "")}
          <br />
          {tx("끌어주세요!", "with the sleigh!")}
        </h2>
        <p className="hp-sub" aria-live="polite">
          {phase === "drag"
            ? tx("선물 상자가 기다리고 있어요", "A gift box is waiting for you")
            : tx("썰매가 도착했어요. 선물을 내려놓는 중…", "The sleigh has arrived. Dropping off the gift…")}
        </p>
        <img src={snowHill} alt="" className="hp-abs" style={{ left: -133, top: 420 }} width={620} height={260} />
        <img src={track} alt="" className="hp-abs" style={{ left: 0, top: 475 }} width={222} height={3} />
        <div className="hp-house" aria-hidden>
          <span className="hp-house__chimney" />
          <span className="hp-house__chimney-top" />
          <img src={roof} alt="" className="hp-abs" style={{ left: 4.38, top: 26 }} width={121.244} height={46.5} />
          <span className="hp-house__wall" />
          <span className="hp-house__door" />
          <span className="hp-house__window" />
          <img src={wreath} alt="" className="hp-abs" style={{ left: 54, top: 58 }} width={22} height={22} />
          <img src={wreathDot} alt="" className="hp-abs" style={{ left: 62, top: 74 }} width={6} height={6} />
          <Buddy season="spring" size={16} className="hp-abs hp-house__buddy" />
        </div>
        <div className="hp-gift" aria-hidden>
          <span className="hp-gift__box" />
          <span className="hp-gift__lid" />
          <span className="hp-gift__ribbon" />
          <img src={bow} alt="" className="hp-abs" style={{ left: 10, top: 0 }} width={24} height={12} />
        </div>
        <div
          className={`hp-sleigh${dragging ? " hp-sleigh--dragging" : ""}`}
          style={{ left: x }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onDragAbort}
          onLostPointerCapture={onDragAbort}
          aria-hidden
        >
          <img src={sleigh} alt="" width={160} height={84.8} draggable={false} />
        </div>
        {phase === "drag" && (
          <>
            <button type="button" className="hp-hint" onClick={arrive} data-autofocus>
              <span>{tx("썰매를 집까지 끌어요", "Drag the sleigh home")}</span>
              <span aria-hidden>→</span>
            </button>
            <img src={hintTail} alt="" className="hp-abs hp-hint-tail" width={12.1244} height={7.5} />
          </>
        )}
        <button ref={ticket} type="button" className="hp-ticket" onClick={onOpen} tabIndex={phase === "gift" ? 0 : -1} aria-hidden={phase !== "gift"}>
          <img src={notch} alt="" className="hp-abs" style={{ left: -16, top: 46 }} width={24} height={24} />
          <img src={notch} alt="" className="hp-abs" style={{ left: 298, top: 46 }} width={24} height={24} />
          <span className="hp-ticket__title">{tx("선물이 도착했어요!", "Your gift is here!")}</span>
          <span className="hp-ticket__button">{tx("눌러서 확인하기", "Tap to open")}</span>
        </button>
        <button ref={closeButton} type="button" className="hp-close" onClick={onClose} aria-label={tx("닫기", "Close")}>
          <img src={close} alt="" width={24} height={24} />
        </button>
      </div>
    </Modal>
  );
}
