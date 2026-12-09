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
    title: ["손목 안쪽 혈관은", "무슨 색으로 보이나요?"],
    hint: "밝은 자연광 아래에서 손목을 보면 쉽게 알 수 있어요.",
    summary: "혈관 색",
    layout: "list",
    options: [
      { value: "green", label: "초록빛", swatch: swatchVeinGreen, tag: "웜", seasons: WARM },
      { value: "blue", label: "파란·보랏빛", swatch: swatchVeinBlue, tag: "쿨", seasons: COOL },
      { value: "mixed", label: "잘 모르겠어요", swatch: swatchUnknown, tag: "중립", seasons: [] },
    ],
  },
  {
    key: "accessory",
    title: ["더 잘 어울린다는 말을 듣는", "액세서리는요?"],
    hint: "귀걸이나 목걸이를 했을 때를 떠올려 보세요.",
    summary: "잘 어울리는 액세서리",
    layout: "list",
    options: [
      { value: "gold", label: "골드", swatch: swatchGold, tag: "웜", seasons: WARM },
      { value: "silver", label: "실버", swatch: swatchSilver, tag: "쿨", seasons: COOL },
      { value: "both", label: "둘 다 비슷해요", swatch: swatchUnknown, tag: "중립", seasons: [] },
    ],
  },
  {
    key: "skin_brightness",
    title: ["내 피부 밝기는", "어느 쪽에 가까운가요?"],
    hint: "파운데이션 호수를 떠올려도 좋아요.",
    summary: "피부 밝기",
    layout: "list",
    options: [
      { value: "light", label: "밝은 편 (13~19호)", swatch: swatchSkinLight, tag: "봄·여름", seasons: ["spring", "summer"] },
      { value: "medium", label: "중간 (21호 전후)", swatch: swatchSkinMedium, tag: "중간", seasons: [] },
      { value: "deep", label: "어두운 편 (23호 이상)", swatch: swatchSkinDeep, tag: "가을·겨울", seasons: ["autumn", "winter"] },
    ],
  },
  {
    key: "lip_color",
    title: ["주변에서 칭찬받은", "립 컬러는 무엇인가요?"],
    hint: "\"잘 어울린다\"는 말을 가장 자주 들었던 컬러 하나를 골라주세요.",
    summary: "칭찬받은 립 컬러",
    layout: "grid",
    options: [
      { value: "coral_peach", label: "코랄·피치", swatch: swatchLipCoral, tag: "봄", seasons: ["spring"] },
      { value: "rose_pink", label: "로즈 핑크", swatch: swatchLipRose, tag: "여름", seasons: ["summer"] },
      { value: "nude_beige", label: "누드 베이지", swatch: swatchLipNude, tag: "중립", seasons: [] },
      { value: "brick_brown", label: "브릭·브라운", swatch: swatchLipBrick, tag: "가을", seasons: ["autumn"] },
      { value: "red_berry", label: "레드·베리", swatch: swatchLipRed, tag: "겨울", seasons: ["winter"] },
      { value: "fuchsia_plum", label: "푸시아·플럼", swatch: swatchLipPlum, tag: "겨울", seasons: ["winter"] },
    ],
    textOption: { value: "none", label: "칭찬받은 적이 없어요", tag: "중립", seasons: [] },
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
