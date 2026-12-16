// Figma 08-q1 ~ 08-q4 셀프 진단 질문. value는 백엔드 SelfDiagnosisAnswers(api/schemas.py)의 값과 같다.

import swatchVeinGreen from "../assets/figma/swatch-vein-green.svg";
import swatchVeinBlue from "../assets/figma/swatch-vein-blue.svg";
import swatchUnknown from "../assets/figma/swatch-unknown.svg";
import swatchGold from "../assets/figma/swatch-gold.svg";
import swatchSilver from "../assets/figma/swatch-silver.svg";
import swatchSkinLight from "../assets/figma/swatch-skin-light.svg";
import swatchSkinMedium from "../assets/figma/swatch-skin-medium.svg";
import swatchSkinDeep from "../assets/figma/swatch-skin-deep.svg";
import swatchLipCoral from "../assets/figma/swatch-lip-coral.svg";
import swatchLipRose from "../assets/figma/swatch-lip-rose.svg";
import swatchLipNude from "../assets/figma/swatch-lip-nude.svg";
import swatchLipBrick from "../assets/figma/swatch-lip-brick.svg";
import swatchLipRed from "../assets/figma/swatch-lip-red.svg";
import swatchLipPlum from "../assets/figma/swatch-lip-plum.svg";
import type { Season } from "../api/client";
import { tx } from "../lib/i18n";

export type QuestionKey = "vein" | "accessory" | "skin_brightness" | "lip_color";
export type SelfAnswers = Record<QuestionKey, string>;

export interface SelfOption {
  value: string;
  label: string;
  swatch?: string;
  /** 결과 화면 '내 답변'의 태그. 웜/쿨 근거가 약한 답은 '중립'. */
  tag: string;
  /** 이 답이 가리키는 계절(일치도 계산용). 비어 있으면 어느 쪽도 가리키지 않음. */
  seasons: Season[];
}

export interface SelfQuestion {
  key: QuestionKey;
  title: [string, string];
  hint: string;
  summary: string;
  layout: "list" | "grid";
  options: SelfOption[];
  /** 08-q4의 '칭찬받은 적이 없어요' 같은 텍스트 선택지 */
  textOption?: SelfOption;
}

const WARM: Season[] = ["spring", "autumn"];
const COOL: Season[] = ["summer", "winter"];

export const SELF_QUESTIONS: SelfQuestion[] = [
  {
    key: "vein",
    get title(): [string, string] { return [tx("손목 안쪽 혈관은", "What color are the veins"), tx("무슨 색으로 보이나요?", "inside your wrist?")]; },
    get hint() { return tx("밝은 자연광 아래에서 손목을 보면 쉽게 알 수 있어요.", "Easy to tell in bright natural light."); },
    get summary() { return tx("혈관 색", "Vein color"); },
    layout: "list",
    options: [
      { value: "green", get label() { return tx("초록빛", "Greenish"); }, swatch: swatchVeinGreen, get tag() { return tx("웜", "Warm"); }, seasons: WARM },
      { value: "blue", get label() { return tx("파란·보랏빛", "Blue / purple"); }, swatch: swatchVeinBlue, get tag() { return tx("쿨", "Cool"); }, seasons: COOL },
      { value: "mixed", get label() { return tx("잘 모르겠어요", "Not sure"); }, swatch: swatchUnknown, get tag() { return tx("중립", "Neutral"); }, seasons: [] },
    ],
  },
  {
    key: "accessory",
    get title(): [string, string] { return [tx("더 잘 어울린다는 말을 듣는", "Which accessory do people say"), tx("액세서리는요?", "suits you better?")]; },
    get hint() { return tx("귀걸이나 목걸이를 했을 때를 떠올려 보세요.", "Think of wearing earrings or a necklace."); },
    get summary() { return tx("잘 어울리는 액세서리", "Best accessory"); },
    layout: "list",
    options: [
      { value: "gold", get label() { return tx("골드", "Gold"); }, swatch: swatchGold, get tag() { return tx("웜", "Warm"); }, seasons: WARM },
      { value: "silver", get label() { return tx("실버", "Silver"); }, swatch: swatchSilver, get tag() { return tx("쿨", "Cool"); }, seasons: COOL },
      { value: "both", get label() { return tx("둘 다 비슷해요", "Both look similar"); }, swatch: swatchUnknown, get tag() { return tx("중립", "Neutral"); }, seasons: [] },
    ],
  },
  {
    key: "skin_brightness",
    get title(): [string, string] { return [tx("내 피부 밝기는", "Which is closer to"), tx("어느 쪽에 가까운가요?", "your skin brightness?")]; },
    get hint() { return tx("파운데이션 호수를 떠올려도 좋아요.", "Your foundation shade works too."); },
    get summary() { return tx("피부 밝기", "Skin brightness"); },
    layout: "list",
    options: [
      { value: "light", get label() { return tx("밝은 편 (13~19호)", "Light (shade 13-19)"); }, swatch: swatchSkinLight, get tag() { return tx("봄·여름", "Spring / Summer"); }, seasons: ["spring", "summer"] },
      { value: "medium", get label() { return tx("중간 (21호 전후)", "Medium (around shade 21)"); }, swatch: swatchSkinMedium, get tag() { return tx("중간", "Medium"); }, seasons: [] },
      { value: "deep", get label() { return tx("어두운 편 (23호 이상)", "Deep (shade 23+)"); }, swatch: swatchSkinDeep, get tag() { return tx("가을·겨울", "Autumn / Winter"); }, seasons: ["autumn", "winter"] },
    ],
  },
  {
    key: "lip_color",
    get title(): [string, string] { return [tx("주변에서 칭찬받은", "Which lip color have"), tx("립 컬러는 무엇인가요?", "people complimented?")]; },
    get hint() { return tx("\"잘 어울린다\"는 말을 가장 자주 들었던 컬러 하나를 골라주세요.", "Pick the one color people said suits you most."); },
    get summary() { return tx("칭찬받은 립 컬러", "Complimented lip color"); },
    layout: "grid",
    options: [
      { value: "coral_peach", get label() { return tx("코랄·피치", "Coral / Peach"); }, swatch: swatchLipCoral, get tag() { return tx("봄", "Spring"); }, seasons: ["spring"] },
      { value: "rose_pink", get label() { return tx("로즈 핑크", "Rose Pink"); }, swatch: swatchLipRose, get tag() { return tx("여름", "Summer"); }, seasons: ["summer"] },
      { value: "nude_beige", get label() { return tx("누드 베이지", "Nude Beige"); }, swatch: swatchLipNude, get tag() { return tx("중립", "Neutral"); }, seasons: [] },
      { value: "brick_brown", get label() { return tx("브릭·브라운", "Brick / Brown"); }, swatch: swatchLipBrick, get tag() { return tx("가을", "Autumn"); }, seasons: ["autumn"] },
      { value: "red_berry", get label() { return tx("레드·베리", "Red / Berry"); }, swatch: swatchLipRed, get tag() { return tx("겨울", "Winter"); }, seasons: ["winter"] },
      { value: "fuchsia_plum", get label() { return tx("푸시아·플럼", "Fuchsia / Plum"); }, swatch: swatchLipPlum, get tag() { return tx("겨울", "Winter"); }, seasons: ["winter"] },
    ],
    textOption: { value: "none", get label() { return tx("칭찬받은 적이 없어요", "No compliments yet"); }, get tag() { return tx("중립", "Neutral"); }, seasons: [] },
  },
];

export function findOption(question: SelfQuestion, value: string | undefined): SelfOption | undefined {
  return [...question.options, ...(question.textOption ? [question.textOption] : [])].find(
    (option) => option.value === value,
  );
}

/** 결과 화면 '일치도': 4개 답 중 판정된 계절을 가리킨 답의 수 */
export function matchCount(answers: SelfAnswers, season: Season): number {
  return SELF_QUESTIONS.filter((q) => findOption(q, answers[q.key])?.seasons.includes(season)).length;
}
