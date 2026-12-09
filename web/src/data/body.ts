// Figma 15 체형 진단(골격 3타입). value는 백엔드 BodySelfAnswers(api/schemas.py)의 값과 같다.
// 판정·일치도는 서버(POST /diagnoses type=body)가 정하고, 여기에는 화면 문구만 둔다.
// 핏·넥라인·소재는 체형으로, 색은 퍼스널컬러 계절로만 고른다(15-4). Figma에 없는 겨울은 seasons.ts 색을 쓴다.

import teeWave from "../assets/figma/body-tee-wave.svg";
import teeStraight from "../assets/figma/body-tee-straight.svg";
import teeStraightLavender from "../assets/figma/body-tee-straight-lavender.svg";
import teeStraightSky from "../assets/figma/body-tee-straight-sky.svg";
import teeNaturalOatmeal from "../assets/figma/body-tee-natural-oatmeal.svg";
import teeNaturalKhaki from "../assets/figma/body-tee-natural-khaki.svg";
import teeNaturalTerracotta from "../assets/figma/body-tee-natural-terracotta.svg";
import dotIvory from "../assets/figma/body-dot-ivory.svg";
import dotCoralPink from "../assets/figma/body-dot-coral-pink.svg";
import dotLightCamel from "../assets/figma/body-dot-light-camel.svg";
import dotWhite from "../assets/figma/body-dot-white.svg";
import dotLavender from "../assets/figma/body-dot-lavender.svg";
import dotSoftSky from "../assets/figma/body-dot-soft-sky.svg";
import dotOatmeal from "../assets/figma/body-dot-oatmeal.svg";
import dotKhaki from "../assets/figma/body-dot-khaki.svg";
import dotTerracotta from "../assets/figma/body-dot-terracotta.svg";
import type { Season } from "../api/client";
import { SEASONS, type ColorChip } from "./seasons";

export type BodyType = "straight" | "wave" | "natural";

export interface BodyAnswers {
  wrist: BodyType;
  collarbone: BodyType;
  flesh: BodyType;
  waist: BodyType;
  style: BodyType;
}

export type BodyKey = keyof BodyAnswers;

export interface BodyQuestion {
  key: BodyKey;
  eyebrow: string;
  title: [string, string];
  hint: string;
  /** Figma 순서 그대로 스트레이트 · 웨이브 · 내추럴 */
  options: { value: BodyType; title: string; desc: string }[];
}

/** 15-1 ~ 15-1e */
export const BODY_QUESTIONS: BodyQuestion[] = [
  {
    key: "wrist",
    eyebrow: "QUESTION 1 · 손목과 손",
    title: ["손목과 손을 보면", "어떤 느낌에 가까운가요?"],
    hint: "손바닥을 위로 하고 손목 단면을 떠올려 보세요.",
    options: [
      { value: "straight", title: "손목이 둥글고 두툼해요", desc: "뼈가 잘 드러나지 않고 손바닥에 탄력이 있어요" },
      { value: "wave", title: "손목이 가늘고 납작해요", desc: "손이 얇고 부드러운 느낌이에요" },
      { value: "natural", title: "손목 뼈와 손가락 마디가 도드라져요", desc: "손이 크고 관절이 또렷하게 보여요" },
    ],
  },
  {
    key: "collarbone",
    eyebrow: "QUESTION 2 · 쇄골과 어깨",
    title: ["쇄골과 어깨는", "어떤 느낌인가요?"],
    hint: "거울 앞에서 편하게 서서 보세요.",
    options: [
      { value: "straight", title: "쇄골이 잘 안 보이고 어깨가 둥글어요", desc: "윗가슴에 살이 고르게 있어요" },
      { value: "wave", title: "쇄골이 가늘게 보이고 어깨가 좁아요", desc: "목과 어깨선이 얇고 부드러워요" },
      { value: "natural", title: "쇄골·어깨뼈가 크고 각이 져요", desc: "어깨 끝 뼈가 또렷하게 만져져요" },
    ],
  },
  {
    key: "flesh",
    eyebrow: "QUESTION 3 · 살의 질감",
    title: ["팔뚝이나 허벅지를 잡으면", "어떤 느낌인가요?"],
    hint: "힘을 빼고 살짝 잡아 보세요.",
    options: [
      { value: "straight", title: "탄탄하고 밀도가 있어요", desc: "튕기는 듯한 탄력이 느껴져요" },
      { value: "wave", title: "말랑하고 부드러워요", desc: "손가락이 쉽게 들어가요" },
      { value: "natural", title: "살보다 뼈·근육 결이 먼저 느껴져요", desc: "단단하고 마른 느낌이에요" },
    ],
  },
  {
    key: "waist",
    eyebrow: "QUESTION 4 · 허리와 무게중심",
    title: ["허리선과 몸의 무게중심은", "어디에 가까운가요?"],
    hint: "옆모습을 떠올려 보세요.",
    options: [
      { value: "straight", title: "허리선이 높지 않고 상체에 볼륨이 있어요", desc: "가슴·등이 입체적이에요" },
      { value: "wave", title: "허리가 잘록하고 하체에 볼륨이 있어요", desc: "엉덩이·허벅지 쪽이 더 둥글어요" },
      { value: "natural", title: "허리선이 일자이고 골반·무릎 뼈가 또렷해요", desc: "전체적으로 프레임이 커 보여요" },
    ],
  },
  {
    key: "style",
    eyebrow: "QUESTION 5 · 칭찬받은 옷",
    title: ["\"잘 어울린다\"는 말을", "들었던 옷은?"],
    hint: "가장 자주 들었던 쪽을 골라 주세요.",
    options: [
      { value: "straight", title: "심플한 셔츠 · 정장 스타일", desc: "깔끔한 직선 실루엣" },
      { value: "wave", title: "짧은 니트 · 플레어 스커트", desc: "허리를 강조한 부드러운 실루엣" },
      { value: "natural", title: "오버핏 셔츠 · 와이드 팬츠", desc: "여유 있고 자연스러운 실루엣" },
    ],
  },
];

export interface BodyTeeShape {
  name: string;
  /** Reason 칩 앞부분(체형 근거) */
  reason: string;
}

export interface BodyInfo {
  key: BodyType;
  label: string;
  /** 15-0 배지 글자 */
  letter: string;
  en: string;
  /** 15-0 카드 설명 */
  startDesc: string;
  /** 15-0b 카드 설명 */
  manualDesc: string;
  /** 15-2 '5개 답변 중 n개가 ○○을 가리켰어요' */
  frame: string;
  summary: string;
  /** 15-2 이렇게 입으면 잘 어울려요(핏 · 소재 · 넥라인 · 하의) */
  wear: [string, string][];
  avoid: string;
  /** 15-4 체형 기준 칩 */
  rule: string[];
  tees: BodyTeeShape[];
  /** 체형별 핏 실루엣(Figma Basic tee / Shape). 색이 따로 없는 칸은 이 모양에 옷 색을 채운다. */
  shape: string;
}

const WEAR_LABELS = ["핏", "소재", "넥라인", "하의"];
const wear = (values: string[]) => values.map((v, i) => [WEAR_LABELS[i], v] as [string, string]);

export const BODY_ORDER: BodyType[] = ["straight", "wave", "natural"];

export const BODY_TYPES: Record<BodyType, BodyInfo> = {
  straight: {
    key: "straight",
    label: "스트레이트",
    letter: "S",
    en: "STRAIGHT",
    startDesc: "상체에 입체감, 탄탄한 질감 · 심플한 I라인과 정핏이 잘 어울려요",
    manualDesc: "상체에 입체감, 탄탄한 질감 · 심플한 I라인과 정핏",
    frame: "탄탄하고 입체적인 골격",
    summary: "상체에 볼륨이 있고 직선 실루엣이 잘 어울려요.",
    wear: wear(["정핏 · 허리를 덮는 기장 · I라인", "20수 코튼 · 울 · 가죽처럼 탄탄하고 매끈한 소재", "V넥 · 헨리넥 · 셔츠 카라", "스트레이트 · 슬림 팬츠, H라인 스커트"]),
    avoid: "크롭 기장 · 몸에 얇게 붙는 립 소재 · 과한 프릴",
    rule: ["정핏 · 허리 덮는 기장", "V넥 · 헨리넥", "20수 탄탄한 코튼"],
    tees: [
      { name: "레귤러 V넥 코튼 티", reason: "V넥으로 상체 시선 분산" },
      { name: "헨리넥 정핏 티", reason: "직선 실루엣" },
      { name: "베이직 V넥 티", reason: "탄탄한 소재" },
    ],
    shape: teeStraight,
  },
  wave: {
    key: "wave",
    label: "웨이브",
    letter: "W",
    en: "WAVE",
    startDesc: "상체가 얇고 하체에 볼륨, 부드러운 질감 · 허리선을 높이는 코디",
    manualDesc: "상체가 얇고 하체에 볼륨 · 허리선을 올린 짧은 기장",
    frame: "가늘고 부드러운 골격",
    summary: "상체는 얇고 하체에 볼륨이 생기기 쉬운 체형이에요.",
    wear: wear(["하이웨이스트 · 짧은 기장 상의 · 허리 강조", "시폰 · 앙고라 · 트위드처럼 얇고 부드러운 소재", "라운드넥 · 보트넥 · 작은 V넥", "플레어 · 머메이드 스커트, 테이퍼드 팬츠"]),
    avoid: "박시한 오버핏 · 두껍고 뻣뻣한 소재 · 로우라이즈 하의는 상체가 더 빈약해 보일 수 있어요.",
    rule: ["크롭 기장", "보트넥 · U넥", "얇은 립 코튼"],
    tees: [
      { name: "크롭 보트넥 립 티", reason: "크롭 기장" },
      { name: "슬림 U넥 텐셀 티", reason: "얇은 소재" },
      { name: "숏 슬리브 크롭 티", reason: "허리선 ↑" },
    ],
    shape: teeWave,
  },
  natural: {
    key: "natural",
    label: "내추럴",
    letter: "N",
    en: "NATURAL",
    startDesc: "뼈대와 관절이 또렷하고 프레임이 커요 · 여유 있는 핏과 자연 소재",
    manualDesc: "뼈대와 관절이 또렷하고 프레임이 커요 · 여유 있는 핏",
    frame: "뼈대가 또렷한 골격",
    summary: "프레임이 커서 여유 있는 핏이 잘 어울려요.",
    wear: wear(["세미오버 · 드롭 숄더 · 여유 있는 기장", "워싱 코튼 · 린넨 · 데님처럼 자연스러운 소재", "크루넥 · 하이넥 · 큰 카라", "와이드 · 카고 팬츠, 롱 스커트"]),
    avoid: "몸에 붙는 슬림핏 · 반짝이는 얇은 소재",
    rule: ["세미오버 · 드롭 숄더", "크루넥 · 하이넥", "워싱 코튼 · 린넨"],
    tees: [
      { name: "오버핏 크루넥 티", reason: "여유 핏" },
      { name: "드롭숄더 워싱 티", reason: "드롭 숄더로 프레임 자연스럽게" },
      { name: "린넨 혼방 루즈 티", reason: "자연스러운 소재" },
    ],
    shape: teeNaturalOatmeal,
  },
};

/** 15-4 카드 한 장의 색 부분. img가 있으면 Figma 그림 그대로, 없으면 체형 실루엣에 fill 색을 채운다. */
export interface TeeColor {
  colors: string;
  /** Reason 칩 뒷부분(톤 근거) */
  tone: string;
  img?: string;
  fill?: string;
}

export interface TeePalette {
  tones: ColorChip[];
  avoid: string;
  cards: TeeColor[];
}

/** Figma 15-4 계절 색(웨이브 × 봄 · 스트레이트 × 여름 · 내추럴 × 가을 예시). 색은 계절로만 정하므로 체형과 상관없이 쓴다.
 *  img는 그 예시 체형의 Figma 그림이고, 다른 체형이면 fill로 실루엣을 칠한다. */
const FIGMA_PALETTES: Partial<Record<Season, TeePalette & { body: BodyType }>> = {
  spring: {
    body: "wave",
    tones: [
      { label: "아이보리", dot: dotIvory },
      { label: "코랄 핑크", dot: dotCoralPink },
      { label: "라이트 카멜", dot: dotLightCamel },
    ],
    avoid: "블랙 · 회청색",
    cards: [
      { colors: "아이보리 · 코랄 핑크 · 카멜", tone: "봄 웜 아이보리", fill: "#FFF4E3", img: teeWave },
      { colors: "코랄 핑크 · 아이보리", tone: "봄 웜 코랄", fill: "#FF9E85", img: teeWave },
      { colors: "라이트 카멜 · 피치", tone: "봄 웜 카멜", fill: "#D9A86C", img: teeWave },
    ],
  },
  summer: {
    body: "straight",
    tones: [
      { label: "화이트", dot: dotWhite },
      { label: "라벤더", dot: dotLavender },
      { label: "소프트 스카이", dot: dotSoftSky },
    ],
    avoid: "오렌지 · 머스터드",
    cards: [
      { colors: "화이트 · 라벤더", tone: "여름 쿨 화이트", fill: "#FFFFFF", img: teeStraight },
      { colors: "라벤더 · 소프트 그레이", tone: "여름 쿨 라벤더", fill: "#CFC4F5", img: teeStraightLavender },
      { colors: "소프트 스카이 · 화이트", tone: "여름 쿨 스카이", fill: "#BCD8F5", img: teeStraightSky },
    ],
  },
  autumn: {
    body: "natural",
    tones: [
      { label: "오트밀", dot: dotOatmeal },
      { label: "카키", dot: dotKhaki },
      { label: "테라코타", dot: dotTerracotta },
    ],
    avoid: "쿨 핑크 · 형광",
    cards: [
      { colors: "오트밀 · 베이지", tone: "가을 웜 오트밀", fill: "#E8DCC8", img: teeNaturalOatmeal },
      { colors: "카키 · 올리브", tone: "가을 웜 카키", fill: "#8C8A5A", img: teeNaturalKhaki },
      { colors: "테라코타 · 브라운", tone: "가을 웜 테라코타", fill: "#C2683F", img: teeNaturalTerracotta },
    ],
  },
};

/** seasons.ts 어울리는 색 칩의 채우기 색(assets/figma/chip-*.svg 값 그대로). 실루엣을 칠할 때만 쓴다. */
const CHIP_FILL: Record<string, string> = {
  코랄: "#FF8A6B",
  피치: "#F7A98B",
  "살구 베이지": "#E8B89A",
  "로즈 핑크": "#E89AB0",
  라벤더: "#B9A6E0",
  "쿨 베이지": "#D9C3C0",
  브릭: "#B5553A",
  테라코타: "#C46A4A",
  카멜: "#B08560",
  레드: "#C21E3A",
  베리: "#9C2A5A",
  푸시아: "#C02C8A",
};

/** 15-4 계절 색. 봄·여름·가을은 Figma 색, Figma에 없는 겨울은 seasons.ts의 어울리는 색 3개와 피할 색. */
export function teePalette(body: BodyType, season: Season): TeePalette {
  const figma = FIGMA_PALETTES[season];
  if (figma) {
    const { body: example, ...palette } = figma;
    if (example === body) return palette;
    return { ...palette, cards: palette.cards.map(({ img: _img, ...card }) => card) };
  }
  const info = SEASONS[season];
  const [a, b, c] = info.good;
  const lines = [[a, b, c], [b, a], [c, b]];
  return {
    tones: info.good,
    avoid: info.avoid.map((chip) => chip.label).join(" · "),
    cards: info.good.map((chip, i) => ({
      colors: lines[i].map((x) => x.label).join(" · "),
      tone: `${info.short} ${chip.label}`,
      fill: CHIP_FILL[chip.label],
    })),
  };
}

/** 15-4e 톤 정보가 없을 때(Figma 웨이브 예시의 무난한 색 문구, 흰 티) */
export function neutralCards(body: BodyType): TeeColor[] {
  const white = body === "wave" ? { img: teeWave } : body === "straight" ? { img: teeStraight } : { fill: "#FFFFFF" };
  return ["화이트 · 라이트 그레이", "라이트 그레이 · 화이트", "쿨 그레이 · 화이트"].map((colors) => ({ colors, tone: "색은 톤 진단 후", ...white }));
}

/** 15-4 Swatch 배경(톤 틴트). 겨울은 Figma 예시가 없어 여름과 같은 쿨 틴트를 쓴다. */
export const SEASON_TINT: Record<Season, string> = {
  spring: "var(--coral-100)",
  summer: "var(--lilac-100)",
  autumn: "var(--ochre-100)",
  winter: "var(--lilac-100)",
};
