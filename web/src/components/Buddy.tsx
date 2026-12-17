// Figma 'Buddy / Season'(730:36339): 계절 유닛(SeasonUnit) + 눈.
// 봄은 네모 눈(poster__eye), 나머지 계절은 둥근 눈(Figma ellipse: 48 기준 중심 19·31, 24 · 반지름 3×4)이다.
import type { Season } from "../api/client";
import { SeasonUnit } from "./SeasonUnit";

export function Buddy({ season, size, className }: { season: Season; size: number; className?: string }) {
  const eye = season === "spring" ? "poster__eye" : "buddy__eye";
  return (
    <span className={`buddy${className ? ` ${className}` : ""}`} style={{ width: size, height: size }} aria-hidden>
      <SeasonUnit season={season} size={size} />
      <span className={`${eye} ${eye}--l`} />
      <span className={`${eye} ${eye}--r`} />
    </span>
  );
}
