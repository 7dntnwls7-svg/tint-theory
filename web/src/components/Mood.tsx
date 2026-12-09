// MOOD PICK 공용 조각: 맥동 오브(Figma OrbPulse) · 텍스처(TextureLoop 정지 프레임) · 7일 점 · 닫기·준비 중 표시
import type { CSSProperties } from "react";
import type { MoodLogItem } from "../api/client";
import { BANDS, TEXTURES, lastDays, latestOn, levelInfo, sameDay, weekdayLabel, type Band, type TextureKind, type TexturePiece } from "../data/mood";
import { navigate } from "../lib/router";

/** 기분 단계 오브. 그림자 여백을 포함한 SVG 하나를 크기에 맞춰 늘린다. */
export function OrbPulse({ band, size }: { band: Band; size: number }) {
  const { src, bleed } = BANDS[band].pulse;
  const [top, right, bottom, left] = bleed;
  return (
    <span className="orb-pulse" style={{ width: size, height: size }} aria-hidden>
      <img src={src} alt="" style={{ left: `${-left}%`, top: `${-top}%`, width: `${100 + left + right}%`, height: `${100 + top + bottom}%` }} />
    </span>
  );
}

function pieceStyle(piece: TexturePiece): CSSProperties {
  return {
    left: `${piece.x}%`,
    top: `${piece.y}%`,
    width: `${piece.w}%`,
    height: `${piece.h}%`,
    transform: piece.rotate ? `rotate(${piece.rotate}deg)` : undefined,
    opacity: piece.opacity,
    background: piece.fill,
    borderRadius: piece.round ? 999 : undefined,
  };
}

/** 제형 텍스처 정사각형(한 변 size). 부모(.texture-media)가 가운데에 두고 잘라 보여 준다. */
export function MoodTexture({ kind, size, style }: { kind: TextureKind; size: number; style?: CSSProperties }) {
  const texture = TEXTURES[kind];
  return (
    <div className="texture" style={{ width: size, height: size, background: `linear-gradient(${texture.from}, ${texture.to})`, ...style }} aria-hidden>
      {texture.pieces.map((piece, i) =>
        piece.src ? <img key={i} src={piece.src} alt="" style={pieceStyle(piece)} /> : <span key={i} style={pieceStyle(piece)} />,
      )}
    </div>
  );
}

/** 최근 7일(오늘이 마지막)의 그날 마지막 기록 점. 기록이 없는 날은 작은 빈 점으로 둔다. */
export function WeekDots({ items, size }: { items: MoodLogItem[]; size?: number }) {
  const today = new Date();
  return (
    <div className="week-dots">
      {lastDays(7, today).map((day) => {
        const item = latestOn(items, day);
        const info = item?.level ? levelInfo(item.level) : null;
        const isToday = sameDay(day, today);
        const diameter = item ? (size ?? info?.dot ?? 20) : 8;
        return (
          <div key={day.getTime()} className="week-dots__day">
            <span className="week-dots__frame" style={{ width: size ?? 32, height: size ?? 32 }}>
              <span
                className={`week-dots__dot${item ? "" : " week-dots__dot--empty"}${item && isToday ? " week-dots__dot--today" : ""}`}
                style={{ width: diameter, height: diameter, background: item ? (info?.color ?? "var(--warm-400)") : undefined }}
              />
            </span>
            <span className={`week-dots__label${isToday ? " week-dots__label--today" : ""}`}>{isToday ? "오늘" : weekdayLabel(day)}</span>
          </div>
        );
      })}
    </div>
  );
}

/** 오른쪽 위 '닫기' → MOOD PICK 홈 */
export function MoodClose({ tone = "rose" }: { tone?: "rose" | "berry" }) {
  return (
    <button type="button" className={`mood-close mood-close--${tone} nowrap`} onClick={() => navigate("/mood")}>
      닫기
    </button>
  );
}

/** 아직 만들지 않은 기능(공유·제형 영상·제형 라이브러리) 자리 */
export function Pending({ children, className = "" }: { children: string; className?: string }) {
  return (
    <span className={`${className} is-pending nowrap`} title="준비 중이에요">
      {children}
    </span>
  );
}
