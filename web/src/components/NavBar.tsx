// 상단 NavBar: 뒤로 · 가운데 제목 · 오른쪽(진행 표시 등)
import type { ReactNode } from "react";
import iconBack from "../assets/figma/icon-back.svg";

export function NavBar({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className="navbar">
      <div className="navbar__side" style={{ justifyContent: "flex-start" }}>
        {onBack && (
          <button type="button" aria-label="뒤로" onClick={onBack}>
            <img src={iconBack} alt="" className="icon-24" />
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
