// Figma 10 피부 진단(바우만 16타입). value는 백엔드 SkinSelfAnswers(api/schemas.py)의 값과 같다.
// 판정·점수·성분은 서버(POST /diagnoses type=skin)가 정하고, 여기에는 화면 문구만 둔다.

import dotOil from "../assets/figma/skin-dot-oil.svg";
import dotPigment from "../assets/figma/skin-dot-pigment.svg";
import dotSensitive from "../assets/figma/skin-dot-sensitive.svg";
import dotWrinkle from "../assets/figma/skin-dot-wrinkle.svg";

export type SkinFrequency = "never" | "sometimes" | "often" | "always";

export interface SkinAnswers {
  oil: "very_tight" | "slightly_tight" | "t_zone_shiny" | "all_shiny";
  sting: SkinFrequency;
  breakout: SkinFrequency;
  flush: SkinFrequency;
  pigment_marks: "months" | "one_two_months" | "few_weeks" | "rarely";
  wrinkle_marks: "stays" | "after_sleep" | "fades_fast" | "rarely";
}

export type SkinKey = keyof SkinAnswers;

interface StepBase {
  /** AxisStepper 이름 */
  axis: string;
  eyebrow: string;
  title: [string, string];
  hint: string;
}

/** 10-1 · 10-2b · 10-2c: 하나만 고르는 카드 */
export interface SkinChoiceStep extends StepBase {
  kind: "choice";
  key: SkinKey;
  options: { value: string; title: string; desc: string }[];
}

/** 10-2: 문장마다 전혀/가끔/자주/항상 */
export interface SkinScaleStep extends StepBase {
  kind: "scale";
  statements: { key: SkinKey; text: string }[];
}

export type SkinStep = SkinChoiceStep | SkinScaleStep;

export const FREQUENCIES: { value: SkinFrequency; label: string }[] = [
  { value: "never", label: "전혀" },
  { value: "sometimes", label: "가끔" },
  { value: "often", label: "자주" },
  { value: "always", label: "항상" },
];

export const SKIN_STEPS: SkinStep[] = [
  {
    kind: "choice",
    axis: "유수분",
    eyebrow: "01 유수분",
    title: ["세안 후 아무것도 바르지 않고", "2시간이 지나면 피부는?"],
    hint: "가장 가까운 상태 하나를 골라주세요.",
    key: "oil",
    options: [
      { value: "very_tight", title: "많이 당기고 각질이 일어나요", desc: "건조함이 확실해요" },
      { value: "slightly_tight", title: "조금 당기는 편이에요", desc: "볼은 건조하고 T존은 괜찮아요" },
      { value: "t_zone_shiny", title: "T존만 살짝 번들거려요", desc: "부위별로 차이가 있어요" },
      { value: "all_shiny", title: "얼굴 전체가 번들거려요", desc: "유분이 금방 올라와요" },
    ],
  },
  {
    kind: "scale",
    axis: "민감도",
    eyebrow: "02 민감도 · 가장 가까운 칸을 골라주세요",
    title: ["이런 경험이", "얼마나 자주 있나요?"],
    hint: "최근 6개월을 떠올리며 답해주세요.",
    statements: [
      { key: "sting", text: "새 화장품을 쓰면 따갑거나 붉어진다" },
      { key: "breakout", text: "뾰루지·트러블이 쉽게 생긴다" },
      { key: "flush", text: "더위·추위에 얼굴이 쉽게 달아오른다" },
    ],
  },
  {
    kind: "choice",
    axis: "색소",
    eyebrow: "03 색소",
    title: ["잡티나 트러블 자국은", "얼마나 오래 남나요?"],
    hint: "최근 1년을 떠올리며 골라주세요.",
    key: "pigment_marks",
    options: [
      { value: "months", title: "몇 달씩 그대로 남아요", desc: "기미·주근깨가 잘 생겨요" },
      { value: "one_two_months", title: "한두 달은 가요", desc: "자국이 서서히 옅어져요" },
      { value: "few_weeks", title: "몇 주면 옅어져요", desc: "자국이 잘 안 남는 편이에요" },
      { value: "rarely", title: "거의 안 생겨요", desc: "잡티 걱정이 없어요" },
    ],
  },
  {
    kind: "choice",
    axis: "주름",
    eyebrow: "04 주름",
    title: ["웃거나 찡그린 뒤", "표정을 풀면 주름은?"],
    hint: "눈가와 이마를 떠올려 보세요.",
    key: "wrinkle_marks",
    options: [
      { value: "stays", title: "그대로 남아 있어요", desc: "잔주름이 보이기 시작했어요" },
      { value: "after_sleep", title: "자고 일어나면 자국이 남아요", desc: "탄력이 예전 같지 않아요" },
      { value: "fades_fast", title: "금방 사라져요", desc: "탄력이 좋은 편이에요" },
      { value: "rarely", title: "거의 생기지 않아요", desc: "주름 걱정이 없어요" },
    ],
  },
];

export function stepKeys(step: SkinStep): SkinKey[] {
  return step.kind === "choice" ? [step.key] : step.statements.map((s) => s.key);
}

/** 바우만 글자별 이름·결과 설명. 설명은 질문 답을 풀어 쓴 문장이라 측정값이 아니다. */
export const SKIN_LETTERS: Record<string, { label: string; short: string; line: string }> = {
  D: { label: "D 건성", short: "건성", line: "수분이 쉽게 날아가 당김이 있어요" },
  O: { label: "O 지성", short: "지성", line: "유분이 금방 올라와 번들거리기 쉬워요" },
  S: { label: "S 민감성", short: "민감", line: "새 제품에 붉어지거나 따가워지기 쉬워요" },
  R: { label: "R 저항성", short: "저항", line: "새 제품에도 자극 반응이 적은 편이에요" },
  P: { label: "P 색소성", short: "색소", line: "잡티·트러블 자국이 오래 남아요" },
  N: { label: "N 비색소성", short: "비색소", line: "잡티·자국이 오래 남지 않는 편이에요" },
  W: { label: "W 주름", short: "주름", line: "잔주름·탄력 저하가 보이기 시작해요" },
  T: { label: "T 탱탱", short: "탱탱", line: "탄력이 좋아 주름 걱정이 적은 편이에요" },
};

export interface SkinScores {
  oily: number;
  sensitive: number;
  pigmented: number;
  wrinkled: number;
}

/** 10-3 축별 점수 막대. 막대는 왼쪽 글자 쪽 정도(서버 점수는 O·S·P·W 쪽이라 D는 1 − oily). */
export const SKIN_BARS: { left: string; right: string; value: (s: SkinScores) => number }[] = [
  { left: "D", right: "O", value: (s) => 1 - s.oily },
  { left: "S", right: "R", value: (s) => s.sensitive },
  { left: "P", right: "N", value: (s) => s.pigmented },
  { left: "W", right: "T", value: (s) => s.wrinkled },
];

/** 10-3 '주의해서 시작하세요'. 해당 글자가 내 타입에 있을 때만 보인다(순서는 Figma 그대로). */
export const SKIN_CAUTIONS: { label: string; letters: string }[] = [
  { label: "알코올 토너", letters: "DS" },
  { label: "고농도 레티놀 급시작", letters: "S" },
  { label: "자외선 차단 생략", letters: "PW" },
  { label: "강한 향료", letters: "S" },
];

/** 10-4 지도: 세로는 유수분·민감도, 가로는 색소·주름 */
export const MAP_ROWS = ["OS", "OR", "DS", "DR"];
export const MAP_COLS = ["PW", "PT", "NW", "NT"];

/** 10-0 · 10-4 축 설명 */
export const SKIN_AXES: { no: string; name: string; pair: [string, string]; desc: string; legend: [string, string] }[] = [
  { no: "01", name: "유수분", pair: ["D", "O"], desc: "세안 후 당김·번들거림", legend: ["O / D", "지성 / 건성 — 유분 분비량"] },
  { no: "02", name: "민감도", pair: ["S", "R"], desc: "붉어짐·트러블 반응", legend: ["S / R", "민감성 / 저항성 — 자극 반응"] },
  { no: "03", name: "색소", pair: ["P", "N"], desc: "기미·잡티·흔적", legend: ["P / N", "색소성 / 비색소성 — 잡티·기미 경향"] },
  { no: "04", name: "주름", pair: ["W", "T"], desc: "잔주름·탄력 저하", legend: ["W / T", "주름 / 탱탱 — 노화 징후"] },
];

/** 10-5 매칭 칩 점 색(축별). 서버 reasons의 글자로 고른다. */
export const AXIS_DOTS: Record<string, string> = { D: dotOil, O: dotOil, S: dotSensitive, R: dotSensitive, P: dotPigment, N: dotPigment, W: dotWrinkle, T: dotWrinkle };

/** 10-5 단계 소제목. Figma의 DSPW 예시 문구 중 타입과 무관한 것만 그대로 쓴다. */
export const ROUTINE_STEP_DESC: Record<string, string> = {
  토너: "수분 장벽 채우기",
  세럼: "고민 집중 케어",
  크림: "장벽 잠그기",
  선케어: "자외선 차단",
};

export function typeName(bauman: string): string {
  return [...bauman].map((letter) => SKIN_LETTERS[letter]?.short ?? letter).join(" · ");
}
