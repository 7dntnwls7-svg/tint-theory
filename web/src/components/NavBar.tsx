// 상단 NavBar: 뒤로 · 가운데 제목 · 오른쪽(진행 표시 등)
import type { ReactNode } from "react";
import { tx } from "../lib/i18n";
import iconBack from "../assets/figma/icon-back.svg";
import iconBackClear from "../assets/figma/icon-back-clear.svg";
import iconClose from "../assets/figma/icon-close.svg";

/** clear: 배경을 비우고 흰 바탕 없는 뒤로 아이콘을 쓴다(그라디언트 화면용). close: 뒤로 대신 닫기(×) 아이콘. */
export function NavBar({
  title,
  onBack,
  right,
  clear,
  close,
}: {
  title: string;
  onBack?: () => void;
  right?: ReactNode;
  clear?: boolean;
  close?: boolean;
}) {
  return (
    <header className={`navbar${clear ? " navbar--clear" : ""}`}>
      <div className="navbar__side" style={{ justifyContent: "flex-start" }}>
        {onBack && (
          <button type="button" aria-label={close ? tx("닫기", "Close") : tx("뒤로", "Back")} onClick={onBack}>
            <img src={close ? iconClose : clear ? iconBackClear : iconBack} alt="" className="icon-24" />
          </button>
        )}
      </div>
      <h1 className="t-subhead nowrap">{title}</h1>
      <div className="navbar__side">{right}</div>
    </header>
  );
}

export function Progress({ total, done }: { total: number; done: number }) {
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className={`progress__seg${i < done ? " progress__seg--on" : ""}`} />
      ))}
    </div>
  );
}
