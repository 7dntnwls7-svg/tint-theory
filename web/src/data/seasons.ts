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
import { tx } from "../lib/i18n";

export interface ColorChip {
  /** 언어와 무관한 한국어 원문 칩 이름(참고용 식별자). 화면에는 label을 쓰고, data/body.ts의 칩 색 표는 dot으로 찾는다. */
  id?: string;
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

/** 칩 하나. label만 언어에 따라 바뀐다. */
function chip(ko: string, en: string, dot: string): ColorChip {
  return {
    id: ko,
    get label() {
      return tx(ko, en);
    },
    dot,
  };
}

export const SEASONS: Record<Season, SeasonInfo> = {
  spring: {
    key: "spring",
    get name() { return tx("봄 웜톤", "Spring Warm"); },
    get short() { return tx("봄 웜", "Spring Warm"); },
    eyebrow: "SPRING WARM",
    get palette() { return tx("코랄 · 피치 · 밝은 베이지", "Coral · Peach · Light Beige"); },
    unit: unitSpring,
    get tile() { return tx("봄 웜 · 밝음", "Spring Warm · Light"); },
    get feel() { return tx("따뜻하고 밝은", "warm, light"); },
    good: [
      chip("코랄", "Coral", chipCoral),
      chip("피치", "Peach", chipPeach),
      chip("살구 베이지", "Apricot Beige", chipApricot),
    ],
    avoid: [
      chip("블루 레드", "Blue Red", chipBlueRed),
      chip("쿨 푸시아", "Cool Fuchsia", chipCoolFuchsia),
    ],
    cardBg: "--coral-100",
    get cardColors() { return tx("코랄 · 피치 · 살구 베이지", "Coral · Peach · Apricot Beige"); },
  },
  summer: {
    key: "summer",
    get name() { return tx("여름 쿨톤", "Summer Cool"); },
    get short() { return tx("여름 쿨", "Summer Cool"); },
    eyebrow: "SUMMER COOL",
    get palette() { return tx("로즈 · 핑크 · 라벤더", "Rose · Pink · Lavender"); },
    unit: unitSummer,
    get tile() { return tx("여름 쿨 · 밝음", "Summer Cool · Light"); },
    get feel() { return tx("시원하고 밝은", "cool, light"); },
    good: [
      chip("로즈 핑크", "Rose Pink", chipRosePink),
      chip("라벤더", "Lavender", chipLavender),
      chip("쿨 베이지", "Cool Beige", chipCoolBeige),
    ],
    avoid: [
      chip("오렌지", "Orange", chipOrange),
      chip("브릭", "Brick", chipBrickSummer),
    ],
    cardBg: "--lilac-100",
    get cardColors() { return tx("로즈 · 라벤더 · 쿨 핑크", "Rose · Lavender · Cool Pink"); },
  },
  autumn: {
    key: "autumn",
    get name() { return tx("가을 웜톤", "Autumn Warm"); },
    get short() { return tx("가을 웜", "Autumn Warm"); },
    eyebrow: "AUTUMN WARM",
    get palette() { return tx("브릭 · 테라코타 · 브라운", "Brick · Terracotta · Brown"); },
    unit: unitAutumn,
    get tile() { return tx("가을 웜 · 깊음", "Autumn Warm · Deep"); },
    get feel() { return tx("따뜻하고 깊은", "warm, deep"); },
    good: [
      chip("브릭", "Brick", chipBrick),
      chip("테라코타", "Terracotta", chipTerracotta),
      chip("카멜", "Camel", chipCamel),
    ],
    avoid: [
      chip("쿨 핑크", "Cool Pink", chipCoolPink),
      chip("라벤더", "Lavender", chipLavender),
    ],
    cardBg: "--ochre-100",
    get cardColors() { return tx("브릭 · 테라코타 · 브라운", "Brick · Terracotta · Brown"); },
  },
  winter: {
    key: "winter",
    get name() { return tx("겨울 쿨톤", "Winter Cool"); },
    get short() { return tx("겨울 쿨", "Winter Cool"); },
    eyebrow: "WINTER COOL",
    get palette() { return tx("레드 · 베리 · 푸시아", "Red · Berry · Fuchsia"); },
    unit: unitWinter,
    get tile() { return tx("겨울 쿨 · 깊음", "Winter Cool · Deep"); },
    get feel() { return tx("시원하고 선명한", "cool, vivid"); },
    good: [
      chip("레드", "Red", chipRed),
      chip("베리", "Berry", chipBerry),
      chip("푸시아", "Fuchsia", chipFuchsia),
    ],
    avoid: [
      chip("코랄", "Coral", chipCoral),
      chip("카멜", "Camel", chipCamel),
    ],
    cardBg: "--berry-100",
    get cardColors() { return tx("레드 · 베리 · 푸시아", "Red · Berry · Fuchsia"); },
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
