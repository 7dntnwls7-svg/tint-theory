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
import chipCoral from "../assets/figma/chip-coral.svg";
import chipPeach from "../assets/figma/chip-peach.svg";
import chipApricot from "../assets/figma/chip-apricot.svg";
import chipRosePink from "../assets/figma/chip-rose-pink.svg";
import chipLavender from "../assets/figma/chip-lavender.svg";
import chipCoolBeige from "../assets/figma/chip-cool-beige.svg";
import chipBrick from "../assets/figma/chip-brick.svg";
import chipTerracotta from "../assets/figma/chip-terracotta.svg";
import chipCamel from "../assets/figma/chip-camel.svg";
import chipRed from "../assets/figma/chip-red.svg";
import chipBerry from "../assets/figma/chip-berry.svg";
import chipFuchsia from "../assets/figma/chip-fuchsia.svg";
import type { Season } from "../api/client";
import { tx } from "../lib/i18n";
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

/** 15-1 ~ 15-1e. 문구는 getter라 읽을 때의 언어로 나온다. */
export const BODY_QUESTIONS: BodyQuestion[] = [
  {
    key: "wrist",
    get eyebrow() { return tx("QUESTION 1 · 손목과 손", "QUESTION 1 · Wrists & hands"); },
    get title(): [string, string] { return [tx("손목과 손을 보면", "Looking at your wrists and hands,"), tx("어떤 느낌에 가까운가요?", "which feels closest?")]; },
    get hint() { return tx("손바닥을 위로 하고 손목 단면을 떠올려 보세요.", "Picture a cross-section of your wrist with your palm facing up."); },
    get options() {
      return [
        { value: "straight" as const, title: tx("손목이 둥글고 두툼해요", "Round, thick wrists"), desc: tx("뼈가 잘 드러나지 않고 손바닥에 탄력이 있어요", "Bones barely show and your palms feel firm") },
        { value: "wave" as const, title: tx("손목이 가늘고 납작해요", "Slim, flat wrists"), desc: tx("손이 얇고 부드러운 느낌이에요", "Thin, soft-looking hands") },
        { value: "natural" as const, title: tx("손목 뼈와 손가락 마디가 도드라져요", "Prominent wrist bones and knuckles"), desc: tx("손이 크고 관절이 또렷하게 보여요", "Large hands with clearly visible joints") },
      ];
    },
  },
  {
    key: "collarbone",
    get eyebrow() { return tx("QUESTION 2 · 쇄골과 어깨", "QUESTION 2 · Collarbone & shoulders"); },
    get title(): [string, string] { return [tx("쇄골과 어깨는", "How would you describe your"), tx("어떤 느낌인가요?", "collarbone and shoulders?")]; },
    get hint() { return tx("거울 앞에서 편하게 서서 보세요.", "Stand relaxed in front of a mirror."); },
    get options() {
      return [
        { value: "straight" as const, title: tx("쇄골이 잘 안 보이고 어깨가 둥글어요", "Collarbone hardly shows, shoulders are round"), desc: tx("윗가슴에 살이 고르게 있어요", "Even padding across the upper chest") },
        { value: "wave" as const, title: tx("쇄골이 가늘게 보이고 어깨가 좁아요", "Slim collarbone, narrow shoulders"), desc: tx("목과 어깨선이 얇고 부드러워요", "Thin, soft neck and shoulder line") },
        { value: "natural" as const, title: tx("쇄골·어깨뼈가 크고 각이 져요", "Large, angular collarbone and shoulder blades"), desc: tx("어깨 끝 뼈가 또렷하게 만져져요", "You can clearly feel the bone at the shoulder tip") },
      ];
    },
  },
  {
    key: "flesh",
    get eyebrow() { return tx("QUESTION 3 · 살의 질감", "QUESTION 3 · Flesh texture"); },
    get title(): [string, string] { return [tx("팔뚝이나 허벅지를 잡으면", "When you pinch your arm or thigh,"), tx("어떤 느낌인가요?", "what does it feel like?")]; },
    get hint() { return tx("힘을 빼고 살짝 잡아 보세요.", "Relax and pinch lightly."); },
    get options() {
      return [
        { value: "straight" as const, title: tx("탄탄하고 밀도가 있어요", "Firm and dense"), desc: tx("튕기는 듯한 탄력이 느껴져요", "It feels springy") },
        { value: "wave" as const, title: tx("말랑하고 부드러워요", "Soft and squishy"), desc: tx("손가락이 쉽게 들어가요", "Fingers sink in easily") },
        { value: "natural" as const, title: tx("살보다 뼈·근육 결이 먼저 느껴져요", "Bone and muscle come before flesh"), desc: tx("단단하고 마른 느낌이에요", "Hard and lean") },
      ];
    },
  },
  {
    key: "waist",
    get eyebrow() { return tx("QUESTION 4 · 허리와 무게중심", "QUESTION 4 · Waist & center of weight"); },
    get title(): [string, string] { return [tx("허리선과 몸의 무게중심은", "Where are your waistline and"), tx("어디에 가까운가요?", "center of weight?")]; },
    get hint() { return tx("옆모습을 떠올려 보세요.", "Picture your side profile."); },
    get options() {
      return [
        { value: "straight" as const, title: tx("허리선이 높지 않고 상체에 볼륨이 있어요", "Waistline isn't high, fuller upper body"), desc: tx("가슴·등이 입체적이에요", "Chest and back look dimensional") },
        { value: "wave" as const, title: tx("허리가 잘록하고 하체에 볼륨이 있어요", "Defined waist, fuller lower body"), desc: tx("엉덩이·허벅지 쪽이 더 둥글어요", "Hips and thighs are rounder") },
        { value: "natural" as const, title: tx("허리선이 일자이고 골반·무릎 뼈가 또렷해요", "Straight waistline, defined hip and knee bones"), desc: tx("전체적으로 프레임이 커 보여요", "Your overall frame looks large") },
      ];
    },
  },
  {
    key: "style",
    get eyebrow() { return tx("QUESTION 5 · 칭찬받은 옷", "QUESTION 5 · Complimented outfits"); },
    get title(): [string, string] { return [tx("\"잘 어울린다\"는 말을", "Which outfit have you heard"), tx("들었던 옷은?", "\"that looks great on you\" about?")]; },
    get hint() { return tx("가장 자주 들었던 쪽을 골라 주세요.", "Pick the one you hear most often."); },
    get options() {
      return [
        { value: "straight" as const, title: tx("심플한 셔츠 · 정장 스타일", "Simple shirt · tailored suit"), desc: tx("깔끔한 직선 실루엣", "Clean, straight silhouette") },
        { value: "wave" as const, title: tx("짧은 니트 · 플레어 스커트", "Cropped knit · flared skirt"), desc: tx("허리를 강조한 부드러운 실루엣", "Soft silhouette that accents the waist") },
        { value: "natural" as const, title: tx("오버핏 셔츠 · 와이드 팬츠", "Oversized shirt · wide pants"), desc: tx("여유 있고 자연스러운 실루엣", "Relaxed, natural silhouette") },
      ];
    },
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

const wear = (values: string[]) =>
  values.map((v, i) => [[tx("핏", "Fit"), tx("소재", "Fabric"), tx("넥라인", "Neckline"), tx("하의", "Bottoms")][i], v] as [string, string]);

export const BODY_ORDER: BodyType[] = ["straight", "wave", "natural"];

export const BODY_TYPES: Record<BodyType, BodyInfo> = {
  straight: {
    key: "straight",
    get label() { return tx("스트레이트", "Straight"); },
    letter: "S",
    en: "STRAIGHT",
    get startDesc() { return tx("상체에 입체감, 탄탄한 질감 · 심플한 I라인과 정핏이 잘 어울려요", "Dimensional upper body, firm texture · suits simple I-lines and tailored fits"); },
    get manualDesc() { return tx("상체에 입체감, 탄탄한 질감 · 심플한 I라인과 정핏", "Dimensional upper body, firm texture · simple I-lines, tailored fits"); },
    get frame() { return tx("탄탄하고 입체적인 골격", "firm, dimensional frame"); },
    get summary() { return tx("상체에 볼륨이 있고 직선 실루엣이 잘 어울려요.", "Fuller upper body, and straight silhouettes suit you."); },
    get wear() {
      return wear([
        tx("정핏 · 허리를 덮는 기장 · I라인", "Tailored fit · waist-covering length · I-line"),
        tx("20수 코튼 · 울 · 가죽처럼 탄탄하고 매끈한 소재", "Firm, smooth fabrics like 20s cotton, wool, leather"),
        tx("V넥 · 헨리넥 · 셔츠 카라", "V-neck · Henley neck · shirt collar"),
        tx("스트레이트 · 슬림 팬츠, H라인 스커트", "Straight or slim pants, H-line skirts"),
      ]);
    },
    get avoid() { return tx("크롭 기장 · 몸에 얇게 붙는 립 소재 · 과한 프릴", "Cropped lengths · thin clingy ribbed fabric · heavy ruffles"); },
    get rule() { return [tx("정핏 · 허리 덮는 기장", "Tailored fit · waist-covering length"), tx("V넥 · 헨리넥", "V-neck · Henley neck"), tx("20수 탄탄한 코튼", "Firm 20s cotton")]; },
    get tees() {
      return [
        { name: tx("레귤러 V넥 코튼 티", "Regular V-neck cotton tee"), reason: tx("V넥으로 상체 시선 분산", "V-neck draws the eye away from the upper body") },
        { name: tx("헨리넥 정핏 티", "Henley tailored-fit tee"), reason: tx("직선 실루엣", "Straight silhouette") },
        { name: tx("베이직 V넥 티", "Basic V-neck tee"), reason: tx("탄탄한 소재", "Firm fabric") },
      ];
    },
    shape: teeStraight,
  },
  wave: {
    key: "wave",
    get label() { return tx("웨이브", "Wave"); },
    letter: "W",
    en: "WAVE",
    get startDesc() { return tx("상체가 얇고 하체에 볼륨, 부드러운 질감 · 허리선을 높이는 코디", "Slim upper body, fuller lower body, soft texture · outfits that raise the waistline"); },
    get manualDesc() { return tx("상체가 얇고 하체에 볼륨 · 허리선을 올린 짧은 기장", "Slim upper body, fuller lower body · cropped lengths that raise the waist"); },
    get frame() { return tx("가늘고 부드러운 골격", "slim, soft frame"); },
    get summary() { return tx("상체는 얇고 하체에 볼륨이 생기기 쉬운 체형이에요.", "A slim upper body with a tendency toward a fuller lower body."); },
    get wear() {
      return wear([
        tx("하이웨이스트 · 짧은 기장 상의 · 허리 강조", "High waist · cropped tops · waist emphasis"),
        tx("시폰 · 앙고라 · 트위드처럼 얇고 부드러운 소재", "Thin, soft fabrics like chiffon, angora, tweed"),
        tx("라운드넥 · 보트넥 · 작은 V넥", "Round neck · boat neck · small V-neck"),
        tx("플레어 · 머메이드 스커트, 테이퍼드 팬츠", "Flared or mermaid skirts, tapered pants"),
      ]);
    },
    get avoid() { return tx("박시한 오버핏 · 두껍고 뻣뻣한 소재 · 로우라이즈 하의는 상체가 더 빈약해 보일 수 있어요.", "Boxy oversized fits, thick stiff fabrics and low-rise bottoms can make the upper body look slimmer."); },
    get rule() { return [tx("크롭 기장", "Cropped length"), tx("보트넥 · U넥", "Boat neck · U-neck"), tx("얇은 립 코튼", "Thin ribbed cotton")]; },
    get tees() {
      return [
        { name: tx("크롭 보트넥 립 티", "Cropped boat-neck ribbed tee"), reason: tx("크롭 기장", "Cropped length") },
        { name: tx("슬림 U넥 텐셀 티", "Slim U-neck Tencel tee"), reason: tx("얇은 소재", "Thin fabric") },
        { name: tx("숏 슬리브 크롭 티", "Short-sleeve cropped tee"), reason: tx("허리선 ↑", "Waistline ↑") },
      ];
    },
    shape: teeWave,
  },
  natural: {
    key: "natural",
    get label() { return tx("내추럴", "Natural"); },
    letter: "N",
    en: "NATURAL",
    get startDesc() { return tx("뼈대와 관절이 또렷하고 프레임이 커요 · 여유 있는 핏과 자연 소재", "Defined bones and joints, larger frame · relaxed fits and natural fabrics"); },
    get manualDesc() { return tx("뼈대와 관절이 또렷하고 프레임이 커요 · 여유 있는 핏", "Defined bones and joints, larger frame · relaxed fits"); },
    get frame() { return tx("뼈대가 또렷한 골격", "frame with defined bones"); },
    get summary() { return tx("프레임이 커서 여유 있는 핏이 잘 어울려요.", "Your frame is large, so relaxed fits suit you."); },
    get wear() {
      return wear([
        tx("세미오버 · 드롭 숄더 · 여유 있는 기장", "Semi-oversized · drop shoulder · relaxed length"),
        tx("워싱 코튼 · 린넨 · 데님처럼 자연스러운 소재", "Natural fabrics like washed cotton, linen, denim"),
        tx("크루넥 · 하이넥 · 큰 카라", "Crew neck · high neck · large collar"),
        tx("와이드 · 카고 팬츠, 롱 스커트", "Wide or cargo pants, long skirts"),
      ]);
    },
    get avoid() { return tx("몸에 붙는 슬림핏 · 반짝이는 얇은 소재", "Body-hugging slim fits · thin shiny fabrics"); },
    get rule() { return [tx("세미오버 · 드롭 숄더", "Semi-oversized · drop shoulder"), tx("크루넥 · 하이넥", "Crew neck · high neck"), tx("워싱 코튼 · 린넨", "Washed cotton · linen")]; },
    get tees() {
      return [
        { name: tx("오버핏 크루넥 티", "Oversized crew-neck tee"), reason: tx("여유 핏", "Relaxed fit") },
        { name: tx("드롭숄더 워싱 티", "Drop-shoulder washed tee"), reason: tx("드롭 숄더로 프레임 자연스럽게", "Drop shoulder suits your frame naturally") },
        { name: tx("린넨 혼방 루즈 티", "Linen-blend loose tee"), reason: tx("자연스러운 소재", "Natural fabric") },
      ];
    },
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
 *  img는 그 예시 체형의 Figma 그림이고, 다른 체형이면 fill로 실루엣을 칠한다. 문구가 언어마다 달라 부를 때마다 만든다. */
const figmaPalettes = (): Partial<Record<Season, TeePalette & { body: BodyType }>> => ({
  spring: {
    body: "wave",
    tones: [
      { id: "아이보리", label: tx("아이보리", "Ivory"), dot: dotIvory },
      { id: "코랄 핑크", label: tx("코랄 핑크", "Coral Pink"), dot: dotCoralPink },
      { id: "라이트 카멜", label: tx("라이트 카멜", "Light Camel"), dot: dotLightCamel },
    ],
    avoid: tx("블랙 · 회청색", "Black · blue-gray"),
    cards: [
      { colors: tx("아이보리 · 코랄 핑크 · 카멜", "Ivory · Coral Pink · Camel"), tone: tx("봄 웜 아이보리", "Spring Warm Ivory"), fill: "#FFF4E3", img: teeWave },
      { colors: tx("코랄 핑크 · 아이보리", "Coral Pink · Ivory"), tone: tx("봄 웜 코랄", "Spring Warm Coral"), fill: "#FF9E85", img: teeWave },
      { colors: tx("라이트 카멜 · 피치", "Light Camel · Peach"), tone: tx("봄 웜 카멜", "Spring Warm Camel"), fill: "#D9A86C", img: teeWave },
    ],
  },
  summer: {
    body: "straight",
    tones: [
      { id: "화이트", label: tx("화이트", "White"), dot: dotWhite },
      { id: "라벤더", label: tx("라벤더", "Lavender"), dot: dotLavender },
      { id: "소프트 스카이", label: tx("소프트 스카이", "Soft Sky"), dot: dotSoftSky },
    ],
    avoid: tx("오렌지 · 머스터드", "Orange · Mustard"),
    cards: [
      { colors: tx("화이트 · 라벤더", "White · Lavender"), tone: tx("여름 쿨 화이트", "Summer Cool White"), fill: "#FFFFFF", img: teeStraight },
      { colors: tx("라벤더 · 소프트 그레이", "Lavender · Soft Gray"), tone: tx("여름 쿨 라벤더", "Summer Cool Lavender"), fill: "#CFC4F5", img: teeStraightLavender },
      { colors: tx("소프트 스카이 · 화이트", "Soft Sky · White"), tone: tx("여름 쿨 스카이", "Summer Cool Sky"), fill: "#BCD8F5", img: teeStraightSky },
    ],
  },
  autumn: {
    body: "natural",
    tones: [
      { id: "오트밀", label: tx("오트밀", "Oatmeal"), dot: dotOatmeal },
      { id: "카키", label: tx("카키", "Khaki"), dot: dotKhaki },
      { id: "테라코타", label: tx("테라코타", "Terracotta"), dot: dotTerracotta },
    ],
    avoid: tx("쿨 핑크 · 형광", "Cool Pink · Neon"),
    cards: [
      { colors: tx("오트밀 · 베이지", "Oatmeal · Beige"), tone: tx("가을 웜 오트밀", "Autumn Warm Oatmeal"), fill: "#E8DCC8", img: teeNaturalOatmeal },
      { colors: tx("카키 · 올리브", "Khaki · Olive"), tone: tx("가을 웜 카키", "Autumn Warm Khaki"), fill: "#8C8A5A", img: teeNaturalKhaki },
      { colors: tx("테라코타 · 브라운", "Terracotta · Brown"), tone: tx("가을 웜 테라코타", "Autumn Warm Terracotta"), fill: "#C2683F", img: teeNaturalTerracotta },
    ],
  },
});

/** seasons.ts 어울리는 색 칩의 채우기 색(assets/figma/chip-*.svg 값 그대로). 실루엣을 칠할 때만 쓴다.
 *  칩 문구는 언어마다 달라 점 그림(dot)으로 찾는다. */
const CHIP_FILL: Record<string, string> = {
  [chipCoral]: "#FF8A6B",
  [chipPeach]: "#F7A98B",
  [chipApricot]: "#E8B89A",
  [chipRosePink]: "#E89AB0",
  [chipLavender]: "#B9A6E0",
  [chipCoolBeige]: "#D9C3C0",
  [chipBrick]: "#B5553A",
  [chipTerracotta]: "#C46A4A",
  [chipCamel]: "#B08560",
  [chipRed]: "#C21E3A",
  [chipBerry]: "#9C2A5A",
  [chipFuchsia]: "#C02C8A",
};

/** 15-4 계절 색. 봄·여름·가을은 Figma 색, Figma에 없는 겨울은 seasons.ts의 어울리는 색 3개와 피할 색. */
export function teePalette(body: BodyType, season: Season): TeePalette {
  const figma = figmaPalettes()[season];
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
      fill: CHIP_FILL[chip.dot],
    })),
  };
}

/** 15-4e 톤 정보가 없을 때(Figma 웨이브 예시의 무난한 색 문구, 흰 티) */
export function neutralCards(body: BodyType): TeeColor[] {
  const white = body === "wave" ? { img: teeWave } : body === "straight" ? { img: teeStraight } : { fill: "#FFFFFF" };
  return [tx("화이트 · 라이트 그레이", "White · Light Gray"), tx("라이트 그레이 · 화이트", "Light Gray · White"), tx("쿨 그레이 · 화이트", "Cool Gray · White")].map((colors) => ({
    colors,
    tone: tx("색은 톤 진단 후", "Colors after your tone result"),
    ...white,
  }));
}

/** 15-4 Swatch 배경(톤 틴트). 겨울은 Figma 예시가 없어 여름과 같은 쿨 틴트를 쓴다. */
export const SEASON_TINT: Record<Season, string> = {
  spring: "var(--coral-100)",
  summer: "var(--lilac-100)",
  autumn: "var(--ochre-100)",
  winter: "var(--lilac-100)",
};
