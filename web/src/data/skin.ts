// Figma 10 피부 진단(바우만 16타입). value는 백엔드 SkinSelfAnswers(api/schemas.py)의 값과 같다.
// 판정·점수·성분은 서버(POST /diagnoses type=skin)가 정하고, 여기에는 화면 문구만 둔다.

import dotOil from "../assets/figma/skin-dot-oil.svg";
import dotPigment from "../assets/figma/skin-dot-pigment.svg";
import dotSensitive from "../assets/figma/skin-dot-sensitive.svg";
import dotWrinkle from "../assets/figma/skin-dot-wrinkle.svg";
import { tx } from "../lib/i18n";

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

/** 문구는 getter라 읽을 때의 언어로 나온다. value(서버로 보내는 값)는 그대로다. */
export const FREQUENCIES: { value: SkinFrequency; label: string }[] = [
  { value: "never", get label() { return tx("전혀", "Never"); } },
  { value: "sometimes", get label() { return tx("가끔", "Sometimes"); } },
  { value: "often", get label() { return tx("자주", "Often"); } },
  { value: "always", get label() { return tx("항상", "Always"); } },
];

export const SKIN_STEPS: SkinStep[] = [
  {
    kind: "choice",
    get axis() { return tx("유수분", "Oil"); },
    get eyebrow() { return tx("01 유수분", "01 Oil & moisture"); },
    get title(): [string, string] { return [tx("세안 후 아무것도 바르지 않고", "Two hours after washing,"), tx("2시간이 지나면 피부는?", "with nothing applied, your skin feels...")]; },
    get hint() { return tx("가장 가까운 상태 하나를 골라주세요.", "Pick the closest one."); },
    key: "oil",
    get options() {
      return [
        { value: "very_tight", title: tx("많이 당기고 각질이 일어나요", "Very tight and flaky"), desc: tx("건조함이 확실해요", "Clearly dry") },
        { value: "slightly_tight", title: tx("조금 당기는 편이에요", "Slightly tight"), desc: tx("볼은 건조하고 T존은 괜찮아요", "Cheeks are dry, T-zone is fine") },
        { value: "t_zone_shiny", title: tx("T존만 살짝 번들거려요", "Slightly shiny in the T-zone only"), desc: tx("부위별로 차이가 있어요", "It varies by area") },
        { value: "all_shiny", title: tx("얼굴 전체가 번들거려요", "Shiny all over"), desc: tx("유분이 금방 올라와요", "Oil comes up quickly") },
      ];
    },
  },
  {
    kind: "scale",
    get axis() { return tx("민감도", "Sensitivity"); },
    get eyebrow() { return tx("02 민감도 · 가장 가까운 칸을 골라주세요", "02 Sensitivity · Pick the closest box"); },
    get title(): [string, string] { return [tx("이런 경험이", "How often do you"), tx("얼마나 자주 있나요?", "have these experiences?")]; },
    get hint() { return tx("최근 6개월을 떠올리며 답해주세요.", "Think back over the past 6 months."); },
    get statements() {
      return [
        { key: "sting" as const, text: tx("새 화장품을 쓰면 따갑거나 붉어진다", "New products make my skin sting or turn red") },
        { key: "breakout" as const, text: tx("뾰루지·트러블이 쉽게 생긴다", "I break out easily") },
        { key: "flush" as const, text: tx("더위·추위에 얼굴이 쉽게 달아오른다", "My face flushes easily in heat or cold") },
      ];
    },
  },
  {
    kind: "choice",
    get axis() { return tx("색소", "Pigment"); },
    get eyebrow() { return tx("03 색소", "03 Pigment"); },
    get title(): [string, string] { return [tx("잡티나 트러블 자국은", "How long do spots or"), tx("얼마나 오래 남나요?", "blemish marks last?")]; },
    get hint() { return tx("최근 1년을 떠올리며 골라주세요.", "Think back over the past year."); },
    key: "pigment_marks",
    get options() {
      return [
        { value: "months", title: tx("몇 달씩 그대로 남아요", "They stay for months"), desc: tx("기미·주근깨가 잘 생겨요", "Melasma and freckles come easily") },
        { value: "one_two_months", title: tx("한두 달은 가요", "A month or two"), desc: tx("자국이 서서히 옅어져요", "Marks fade gradually") },
        { value: "few_weeks", title: tx("몇 주면 옅어져요", "They fade in a few weeks"), desc: tx("자국이 잘 안 남는 편이에요", "Marks rarely linger") },
        { value: "rarely", title: tx("거의 안 생겨요", "They rarely appear"), desc: tx("잡티 걱정이 없어요", "No worries about spots") },
      ];
    },
  },
  {
    kind: "choice",
    get axis() { return tx("주름", "Wrinkles"); },
    get eyebrow() { return tx("04 주름", "04 Wrinkles"); },
    get title(): [string, string] { return [tx("웃거나 찡그린 뒤", "After smiling or frowning,"), tx("표정을 풀면 주름은?", "what happens to the lines?")]; },
    get hint() { return tx("눈가와 이마를 떠올려 보세요.", "Think of the eye area and forehead."); },
    key: "wrinkle_marks",
    get options() {
      return [
        { value: "stays", title: tx("그대로 남아 있어요", "They stay"), desc: tx("잔주름이 보이기 시작했어요", "Fine lines are starting to show") },
        { value: "after_sleep", title: tx("자고 일어나면 자국이 남아요", "Sleep marks stay after I wake up"), desc: tx("탄력이 예전 같지 않아요", "Skin isn't as firm as before") },
        { value: "fades_fast", title: tx("금방 사라져요", "They disappear quickly"), desc: tx("탄력이 좋은 편이에요", "Skin is quite firm") },
        { value: "rarely", title: tx("거의 생기지 않아요", "They rarely form"), desc: tx("주름 걱정이 없어요", "No worries about wrinkles") },
      ];
    },
  },
];

export function stepKeys(step: SkinStep): SkinKey[] {
  return step.kind === "choice" ? [step.key] : step.statements.map((s) => s.key);
}

/** 바우만 글자별 이름·결과 설명. 설명은 질문 답을 풀어 쓴 문장이라 측정값이 아니다. */
export const SKIN_LETTERS: Record<string, { label: string; short: string; line: string }> = {
  D: {
    get label() { return tx("D 건성", "D Dry"); },
    get short() { return tx("건성", "Dry"); },
    get line() { return tx("수분이 쉽게 날아가 당김이 있어요", "Moisture escapes easily, so skin feels tight"); },
  },
  O: {
    get label() { return tx("O 지성", "O Oily"); },
    get short() { return tx("지성", "Oily"); },
    get line() { return tx("유분이 금방 올라와 번들거리기 쉬워요", "Oil comes up quickly, so skin gets shiny easily"); },
  },
  S: {
    get label() { return tx("S 민감성", "S Sens."); },
    get short() { return tx("민감", "Sens."); },
    get line() { return tx("새 제품에 붉어지거나 따가워지기 쉬워요", "Prone to redness or stinging with new products"); },
  },
  R: {
    get label() { return tx("R 저항성", "R Resist."); },
    get short() { return tx("저항", "Resist."); },
    get line() { return tx("새 제품에도 자극 반응이 적은 편이에요", "Rarely reacts to new products"); },
  },
  P: {
    get label() { return tx("P 색소성", "P Pigment"); },
    get short() { return tx("색소", "Pigmented"); },
    get line() { return tx("잡티·트러블 자국이 오래 남아요", "Spots and blemish marks last a long time"); },
  },
  N: {
    get label() { return tx("N 비색소성", "N Non-pig."); },
    get short() { return tx("비색소", "Non-pig."); },
    get line() { return tx("잡티·자국이 오래 남지 않는 편이에요", "Spots and marks don't tend to linger"); },
  },
  W: {
    get label() { return tx("W 주름", "W Wrinkle"); },
    get short() { return tx("주름", "Wrinkle"); },
    get line() { return tx("잔주름·탄력 저하가 보이기 시작해요", "Fine lines and loss of firmness are starting to show"); },
  },
  T: {
    get label() { return tx("T 탱탱", "T Tight"); },
    get short() { return tx("탱탱", "Tight"); },
    get line() { return tx("탄력이 좋아 주름 걱정이 적은 편이에요", "Firm skin, with fewer wrinkle worries"); },
  },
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
  { get label() { return tx("알코올 토너", "Alcohol toner"); }, letters: "DS" },
  { get label() { return tx("고농도 레티놀 급시작", "Jumping into high-strength retinol"); }, letters: "S" },
  { get label() { return tx("자외선 차단 생략", "Skipping sunscreen"); }, letters: "PW" },
  { get label() { return tx("강한 향료", "Strong fragrance"); }, letters: "S" },
];

/** 10-4 지도: 세로는 유수분·민감도, 가로는 색소·주름 */
export const MAP_ROWS = ["OS", "OR", "DS", "DR"];
export const MAP_COLS = ["PW", "PT", "NW", "NT"];

/** 10-0 · 10-4 축 설명 */
export const SKIN_AXES: { no: string; name: string; pair: [string, string]; desc: string; legend: [string, string] }[] = [
  {
    no: "01",
    get name() { return tx("유수분", "Oil"); },
    pair: ["D", "O"],
    get desc() { return tx("세안 후 당김·번들거림", "Tightness or shine after washing"); },
    get legend(): [string, string] { return ["O / D", tx("지성 / 건성 — 유분 분비량", "Oily / Dry — oil production")]; },
  },
  {
    no: "02",
    get name() { return tx("민감도", "Sensitivity"); },
    pair: ["S", "R"],
    get desc() { return tx("붉어짐·트러블 반응", "Redness and breakout reactions"); },
    get legend(): [string, string] { return ["S / R", tx("민감성 / 저항성 — 자극 반응", "Sensitive / Resistant — irritation response")]; },
  },
  {
    no: "03",
    get name() { return tx("색소", "Pigment"); },
    pair: ["P", "N"],
    get desc() { return tx("기미·잡티·흔적", "Melasma, spots, marks"); },
    get legend(): [string, string] { return ["P / N", tx("색소성 / 비색소성 — 잡티·기미 경향", "Pigmented / Non-pigmented — tendency for spots and melasma")]; },
  },
  {
    no: "04",
    get name() { return tx("주름", "Wrinkles"); },
    pair: ["W", "T"],
    get desc() { return tx("잔주름·탄력 저하", "Fine lines, loss of firmness"); },
    get legend(): [string, string] { return ["W / T", tx("주름 / 탱탱 — 노화 징후", "Wrinkle-prone / Tight — signs of aging")]; },
  },
];

/** 10-5 매칭 칩 점 색(축별). 서버 reasons의 글자로 고른다. */
export const AXIS_DOTS: Record<string, string> = { D: dotOil, O: dotOil, S: dotSensitive, R: dotSensitive, P: dotPigment, N: dotPigment, W: dotWrinkle, T: dotWrinkle };

/** 10-5 단계 소제목. Figma의 DSPW 예시 문구 중 타입과 무관한 것만 그대로 쓴다. 키는 서버가 주는 단계 이름이라 그대로 둔다. */
export const ROUTINE_STEP_DESC: Record<string, string> = {
  get 토너() { return tx("수분 장벽 채우기", "Replenish the moisture barrier"); },
  get 세럼() { return tx("고민 집중 케어", "Targeted care"); },
  get 크림() { return tx("장벽 잠그기", "Lock in the barrier"); },
  get 선케어() { return tx("자외선 차단", "UV protection"); },
};

/** 서버 루틴 단계 이름(한국어 값)의 화면 표시. 조회 키는 한국어 그대로 둔다. */
const ROUTINE_STEP_EN: Record<string, string> = { 토너: "Toner", 세럼: "Serum", 크림: "Cream", 선케어: "Sun care" };
export const routineStepLabel = (step: string) => tx(step, ROUTINE_STEP_EN[step] ?? step);

/** 서버 가격 종류(정가·할인가 등)의 화면 표시 */
const PRICE_KIND_EN: Record<string, string> = { 정가: "Regular", 할인가: "Sale", 미확인: "Unverified" };
export const priceKindLabel = (kind: string) => tx(kind, PRICE_KIND_EN[kind] ?? kind);

export function typeName(bauman: string): string {
  return [...bauman].map((letter) => SKIN_LETTERS[letter]?.short ?? letter).join(" · ");
}
