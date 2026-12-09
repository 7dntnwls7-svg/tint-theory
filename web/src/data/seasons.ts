// 계절별 표시 정보. 문구와 칩 색은 Figma 08-6 결과 화면 4종(봄·여름·가을·겨울)에서 가져왔다.

import unitSpring from "../assets/figma/unit-spring.svg";
import unitSummer from "../assets/figma/unit-summer.svg";
import unitAutumn from "../assets/figma/unit-autumn.svg";
import unitWinter from "../assets/figma/unit-winter.svg";
import chipCoral from "../assets/figma/chip-coral.svg";
import chipPeach from "../assets/figma/chip-peach.svg";
import chipApricot from "../assets/figma/chip-apricot.svg";
import chipBlueRed from "../assets/figma/chip-blue-red.svg";
import chipCoolFuchsia from "../assets/figma/chip-cool-fuchsia.svg";
import chipRosePink from "../assets/figma/chip-rose-pink.svg";
import chipLavender from "../assets/figma/chip-lavender.svg";
import chipCoolBeige from "../assets/figma/chip-cool-beige.svg";
import chipOrange from "../assets/figma/chip-orange.svg";
import chipBrickSummer from "../assets/figma/chip-brick-summer.svg";
import chipBrick from "../assets/figma/chip-brick.svg";
import chipTerracotta from "../assets/figma/chip-terracotta.svg";
import chipCamel from "../assets/figma/chip-camel.svg";
import chipCoolPink from "../assets/figma/chip-cool-pink.svg";
import chipRed from "../assets/figma/chip-red.svg";
import chipBerry from "../assets/figma/chip-berry.svg";
import chipFuchsia from "../assets/figma/chip-fuchsia.svg";
import type { Season } from "../api/client";

export interface ColorChip {
  label: string;
  dot: string;
}

export interface SeasonInfo {
  key: Season;
  /** '봄 웜톤' */
  name: string;
  /** '봄 웜' (사분면·상품 줄) */
  short: string;
  eyebrow: string;
  palette: string;
  unit: string;
  /** 사분면 타일 문구 '봄 웜 · 밝음' */
  tile: string;
  /** '따뜻하고 밝은' */
  feel: string;
  good: ColorChip[];
  avoid: ColorChip[];
  /** 08-7 결과 카드 배경 토큰(CSS 변수 이름). 캔버스 이미지도 같은 값을 읽는다. */
  cardBg: string;
  /** 08-7 결과 카드 색 줄(Figma 계절별 카드 문구 그대로) */
  cardColors: string;
}

export const SEASONS: Record<Season, SeasonInfo> = {
  spring: {
    key: "spring",
    name: "봄 웜톤",
    short: "봄 웜",
    eyebrow: "SPRING WARM",
    palette: "코랄 · 피치 · 밝은 베이지",
    unit: unitSpring,
    tile: "봄 웜 · 밝음",
    feel: "따뜻하고 밝은",
    good: [
      { label: "코랄", dot: chipCoral },
      { label: "피치", dot: chipPeach },
      { label: "살구 베이지", dot: chipApricot },
    ],
    avoid: [
      { label: "블루 레드", dot: chipBlueRed },
      { label: "쿨 푸시아", dot: chipCoolFuchsia },
    ],
    cardBg: "--coral-100",
    cardColors: "코랄 · 피치 · 살구 베이지",
  },
  summer: {
    key: "summer",
    name: "여름 쿨톤",
    short: "여름 쿨",
    eyebrow: "SUMMER COOL",
    palette: "로즈 · 핑크 · 라벤더",
    unit: unitSummer,
    tile: "여름 쿨 · 밝음",
    feel: "시원하고 밝은",
    good: [
      { label: "로즈 핑크", dot: chipRosePink },
      { label: "라벤더", dot: chipLavender },
      { label: "쿨 베이지", dot: chipCoolBeige },
    ],
    avoid: [
      { label: "오렌지", dot: chipOrange },
      { label: "브릭", dot: chipBrickSummer },
    ],
    cardBg: "--lilac-100",
    cardColors: "로즈 · 라벤더 · 쿨 핑크",
  },
  autumn: {
    key: "autumn",
    name: "가을 웜톤",
    short: "가을 웜",
    eyebrow: "AUTUMN WARM",
    palette: "브릭 · 테라코타 · 브라운",
    unit: unitAutumn,
    tile: "가을 웜 · 깊음",
    feel: "따뜻하고 깊은",
    good: [
      { label: "브릭", dot: chipBrick },
      { label: "테라코타", dot: chipTerracotta },
      { label: "카멜", dot: chipCamel },
    ],
    avoid: [
      { label: "쿨 핑크", dot: chipCoolPink },
      { label: "라벤더", dot: chipLavender },
    ],
    cardBg: "--ochre-100",
    cardColors: "브릭 · 테라코타 · 브라운",
  },
  winter: {
    key: "winter",
    name: "겨울 쿨톤",
    short: "겨울 쿨",
    eyebrow: "WINTER COOL",
    palette: "레드 · 베리 · 푸시아",
    unit: unitWinter,
    tile: "겨울 쿨 · 깊음",
    feel: "시원하고 선명한",
    good: [
      { label: "레드", dot: chipRed },
      { label: "베리", dot: chipBerry },
      { label: "푸시아", dot: chipFuchsia },
    ],
    avoid: [
      { label: "코랄", dot: chipCoral },
      { label: "카멜", dot: chipCamel },
    ],
    cardBg: "--berry-100",
    cardColors: "레드 · 베리 · 푸시아",
  },
};

/** 사분면 배치: 위 = 밝음(봄·여름), 아래 = 깊음(가을·겨울), 왼쪽 = 웜, 오른쪽 = 쿨 */
export const QUADRANT: Season[][] = [
  ["spring", "summer"],
  ["autumn", "winter"],
];

export const SEASON_ORDER: Season[] = ["spring", "summer", "autumn", "winter"];

/** 16톤 id = 계절 4 × 서브톤 4(core/tones.py Season · SubTone). 공유 링크의 tone 값을 이 목록으로 검사한다. */
const SUB_TONES = ["light", "bright", "mute", "deep"] as const;
export const TONE_IDS: string[] = SEASON_ORDER.flatMap((season) => SUB_TONES.map((sub) => `${season}_${sub}`));

export function isToneId(value: string | null | undefined): value is string {
  return value != null && TONE_IDS.includes(value);
}

/** 백엔드 tone_id('spring_light' 등)의 앞부분이 계절이다(core/tones.py tone_id_for). */
export function seasonOf(toneId: string): Season {
  const season = toneId.split("_")[0] as Season;
  if (!(season in SEASONS)) throw new Error(`알 수 없는 톤: ${toneId}`);
  return season;
}
