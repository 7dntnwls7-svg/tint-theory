// Figma 'Unit / Season'(300:7534): 봄=사분원 코랄 · 여름=반원 라일락 · 가을=사각 오커 · 겨울=평행사변형 베리
import type { Season } from "../api/client";
import { SEASONS } from "../data/seasons";

export function SeasonUnit({ season, size, className }: { season: Season; size: number; className?: string }) {
  return <img src={SEASONS[season].unit} alt="" width={size} height={size} className={className} />;
}
