// MOOD PICK 공용 조각: 캐릭터 포스터(Figma Orb · TextureLoop) · 맥동 오브(OrbPulse) · 7일 점 · 닫기·준비 중 표시
import type { CSSProperties } from "react";
import type { MoodLogItem, ProductView, ShadeView } from "../api/client";
import {
  BANDS,
  ORB_LAYOUT,
  TEXTURES,
  TEXTURE_LAYOUT,
  lastDays,
  latestOn,
  levelInfo,
  sameDay,
  weekdayLabel,
  type Band,
  type BuddyPiece,
  type Inset,
  type PosterInfo,
  type PosterLayout,
  type TextureKind,
} from "../data/mood";
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";

const insetStyle = ([top, right, bottom, left]: Inset): CSSProperties => ({ inset: `${top}% ${right}% ${bottom}% ${left}%` });

function Buddy({ piece, inset }: { piece: BuddyPiece; inset: Inset }) {
  return (
    <span className="poster__piece" style={{ ...insetStyle(inset), opacity: piece.opacity }}>
      <img src={piece.src} alt="" />
      {piece.eyes && (
        <>
          <span className="poster__eye poster__eye--l" />
          <span className="poster__eye poster__eye--r" />
        </>
      )}
    </span>
  );
}

/** 바탕 + 분홍 오라 + 큰·작은 캐릭터. 부모를 꽉 채운다. */
function Poster({ poster, layout, className = "" }: { poster: PosterInfo; layout: PosterLayout; className?: string }) {
  const { aura } = layout;
  return (
    <span className={`poster ${className}`} style={{ background: poster.bg }}>
      <span className="poster__piece" style={insetStyle(aura.inset)}>
        <span className="poster__piece" style={{ inset: `${-aura.bleed}%` }}>
          <img src={aura.src} alt="" />
        </span>
      </span>
      <Buddy piece={poster.big} inset={layout.big} />
      <Buddy piece={poster.small} inset={layout.small} />
    </span>
  );
}

/** 기분 구간 동그라미(Figma Orb). pulse면 천천히 숨 쉬듯 커졌다 작아진다(OrbPulse). */
export function MoodOrb({ band, size, pulse = true }: { band: Band; size: number; pulse?: boolean }) {
  return (
    <span className={`orb${pulse ? " orb--pulse" : ""}`} style={{ width: size, height: size }} aria-hidden>
      <Poster poster={BANDS[band].orb} layout={ORB_LAYOUT} />
    </span>
  );
}

/** 제형 포스터 정사각형(한 변 size). 부모(.texture-media)가 가운데에 두고 잘라 보여 준다. */
export function MoodTexture({ kind, size, style }: { kind: TextureKind; size: number; style?: CSSProperties }) {
  const { poster } = TEXTURES[kind];
  return (
    <div className="texture" style={{ width: size, height: size, ...style }} aria-hidden>
      {"src" in poster ? <img src={poster.src} alt="" /> : <Poster poster={poster} layout={TEXTURE_LAYOUT} />}
    </div>
  );
}

/** 상품 사진. API가 사진 주소를 주면 사진, 없으면 쉐이드 색 상자(장바구니와 같은 방식). */
export function ProductImage({ product, shade, className, label }: { product: ProductView; shade: ShadeView; className: string; label?: boolean }) {
  if (product.image_url) return <img className={className} src={product.image_url} alt={label ? product.name : ""} />;
  return <span className={className} style={{ background: shade.hex }} role={label ? "img" : undefined} aria-label={label ? tx(`${shade.name} 색`, `${shade.name} color`) : undefined} />;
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
            <span className={`week-dots__label${isToday ? " week-dots__label--today" : ""}`}>{isToday ? tx("오늘", "Today") : weekdayLabel(day)}</span>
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
      {tx("닫기", "Close")}
    </button>
  );
}

/** 아직 만들지 않은 기능(공유·제형 영상·제형 라이브러리) 자리 */
export function Pending({ children, className = "" }: { children: string; className?: string }) {
  return (
    <span className={`${className} is-pending nowrap`} title={tx("준비 중이에요", "Coming soon")}>
      {children}
    </span>
  );
}
