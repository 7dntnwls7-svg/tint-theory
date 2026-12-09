// MOOD PICK 표시 정보. 문구·색·위치는 Figma MOOD PICK 프레임(M1·M2·M3·R·H·MH)에서 가져왔다.
// 통계 문장은 여기서 만들지 않고 GET /me/mood-logs 기록으로만 계산한다(기록이 없으면 빈 상태).

import type { MoodFactor, MoodLogItem } from "../api/client";
import orb1 from "../assets/figma/mood-orb-1.svg";
import orb2 from "../assets/figma/mood-orb-2.svg";
import orb3 from "../assets/figma/mood-orb-3.svg";
import orb4 from "../assets/figma/mood-orb-4.svg";
import orb5 from "../assets/figma/mood-orb-5.svg";
import pulseLow from "../assets/figma/mood-orb-pulse-low.svg";
import pulseMid from "../assets/figma/mood-orb-pulse-mid.svg";
import pulseHigh from "../assets/figma/mood-orb-pulse-high.svg";
import gelBlob1 from "../assets/figma/texture-gel-blob-1.svg";
import gelBlob2 from "../assets/figma/texture-gel-blob-2.svg";
import gelBlob3 from "../assets/figma/texture-gel-blob-3.svg";
import gelShine from "../assets/figma/texture-gel-shine.svg";
import gelBubble1 from "../assets/figma/texture-gel-bubble-1.svg";
import gelBubble2 from "../assets/figma/texture-gel-bubble-2.svg";
import gelBubble3 from "../assets/figma/texture-gel-bubble-3.svg";
import gelBubble4 from "../assets/figma/texture-gel-bubble-4.svg";
import creamSwirl1 from "../assets/figma/texture-cream-swirl-1.svg";
import creamNozzle from "../assets/figma/texture-cream-nozzle.svg";
import glitterSheen from "../assets/figma/texture-glitter-sheen.svg";
import glitterSheenHi from "../assets/figma/texture-glitter-sheen-hi.svg";
import spark1 from "../assets/figma/texture-glitter-spark-1.svg";
import spark2 from "../assets/figma/texture-glitter-spark-2.svg";
import spark3 from "../assets/figma/texture-glitter-spark-3.svg";
import spark4 from "../assets/figma/texture-glitter-spark-4.svg";
import spark5 from "../assets/figma/texture-glitter-spark-5.svg";
import spark6 from "../assets/figma/texture-glitter-spark-6.svg";
import spark7 from "../assets/figma/texture-glitter-spark-7.svg";
import spark8 from "../assets/figma/texture-glitter-spark-8.svg";
import spark9 from "../assets/figma/texture-glitter-spark-9.svg";
import spark10 from "../assets/figma/texture-glitter-spark-10.svg";
import tintHalo from "../assets/figma/texture-tint-halo.svg";
import tintBloom from "../assets/figma/texture-tint-bloom.svg";
import tintBloomInner from "../assets/figma/texture-tint-bloom-inner.svg";
import tintGloss from "../assets/figma/texture-tint-gloss.svg";
import tintBead1 from "../assets/figma/texture-tint-bead-1.svg";
import tintBead1Hi from "../assets/figma/texture-tint-bead-1-hi.svg";
import tintBead2 from "../assets/figma/texture-tint-bead-2.svg";
import tintBead2Hi from "../assets/figma/texture-tint-bead-2-hi.svg";
import tintBead3 from "../assets/figma/texture-tint-bead-3.svg";
import tintBead3Hi from "../assets/figma/texture-tint-bead-3-hi.svg";
import tintBead4 from "../assets/figma/texture-tint-bead-4.svg";
import tintBead4Hi from "../assets/figma/texture-tint-bead-4-hi.svg";
import oilDropA from "../assets/figma/texture-oil-drop-a.svg";
import oilDropB from "../assets/figma/texture-oil-drop-b.svg";
import oilGlossA from "../assets/figma/texture-oil-gloss-a.svg";
import oilGlossB from "../assets/figma/texture-oil-gloss-b.svg";

export type Band = "low" | "mid" | "high";
export type TextureKind = "tint" | "gel" | "cream" | "oil" | "glitter";

export interface MoodLevel {
  level: number;
  label: string;
  sub: string;
  band: Band;
  /** M1 배경 그라디언트 시작색(아래로 #fffbf7까지) */
  bg: string;
  /** M1 동그라미(260 영역 기준 크기·위치, 그림자 여백 포함) */
  orb: { src: string; width: number; height: number; left: number; top: number };
  /** 주간 점·막대 색(R·H·MH) */
  color: string;
  /** 32px 칸 안의 점 지름 */
  dot: number;
}

export const LEVELS: MoodLevel[] = [
  { level: 1, label: "아주 불쾌함", sub: "많이 힘든 하루였나 봐요", band: "low", bg: "201, 217, 244", orb: { src: orb1, width: 260, height: 260, left: 0, top: 0 }, color: "#6b67d6", dot: 17 },
  { level: 2, label: "약간 불쾌함", sub: "조금 지친 하루였나 봐요", band: "low", bg: "220, 211, 245", orb: { src: orb2, width: 260, height: 260, left: 0, top: 0 }, color: "#8c8ae8", dot: 20 },
  { level: 3, label: "보통", sub: "무난하고 잔잔한 하루예요", band: "mid", bg: "211, 235, 238", orb: { src: orb3, width: 260, height: 268, left: 0, top: 0 }, color: "#4fb6cb", dot: 23 },
  { level: 4, label: "약간 기분 좋음", sub: "가볍고 산뜻한 하루예요", band: "high", bg: "251, 217, 225", orb: { src: orb4, width: 270.6, height: 273.3, left: -5.3, top: 0 }, color: "#f29a82", dot: 26 },
  { level: 5, label: "아주 기분 좋음", sub: "반짝이는 하루예요", band: "high", bg: "253, 213, 180", orb: { src: orb5, width: 281.2, height: 281.2, left: -10.6, top: -2.6 }, color: "#ef7e63", dot: 29 },
];

export function levelInfo(level: number | null | undefined): MoodLevel {
  return LEVELS[Math.min(5, Math.max(1, level ?? 3)) - 1];
}

export interface BandInfo {
  /** M2 감정 단어(Figma 칩 순서) */
  emotions: string[];
  /** M3 한 줄 메모 예시 */
  memo: string;
  /** OrbPulse 톤(84px 기준 그림자 여백 %: 위·오른쪽·아래·왼쪽) */
  pulse: { src: string; bleed: [number, number, number, number] };
  texture: TextureKind;
  /** R 텍스처 캡션 끝말 */
  textureFeel: string;
  /** 인사이트 문장에서 쓰는 말 */
  dayWord: string;
}

export const BANDS: Record<Band, BandInfo> = {
  low: {
    emotions: ["지침", "불안", "스트레스", "짜증", "우울", "외로움", "무기력", "걱정", "실망", "예민함"],
    memo: "마감 때문에 이틀 연속 야근했어요",
    pulse: { src: pulseLow, bleed: [0, 0.26, 6.26, 0.26] },
    texture: "gel",
    textureFeel: "진정",
    dayWord: "불쾌한 날",
  },
  mid: {
    emotions: ["차분함", "평온함", "무난함", "만족", "담담함", "여유", "집중", "무심함"],
    memo: "비 와서 집에서 쉬었어요",
    pulse: { src: pulseMid, bleed: [1.7, 3.32, 9.32, 3.32] },
    texture: "cream",
    textureFeel: "포근함",
    dayWord: "보통인 날",
  },
  high: {
    emotions: ["설렘", "행복", "신남", "자신감", "감사", "뿌듯함", "사랑스러움", "활기참"],
    memo: "오랜만에 친구들이랑 저녁 약속!",
    pulse: { src: pulseHigh, bleed: [6.87, 7.16, 13.16, 7.16] },
    texture: "glitter",
    textureFeel: "반짝임",
    dayWord: "기분 좋은 날",
  },
};

/** 감정 단어 목록에 없는 단어(직접 입력)인지 */
export function isCustomEmotion(word: string): boolean {
  return !Object.values(BANDS).some((b) => b.emotions.includes(word));
}

/** 서버(MoodLogRequest.factors)가 받는 값 그대로. 화면에는 '일 · 학업'처럼 띄워 쓴다. */
export const FACTORS: MoodFactor[] = ["일·학업", "연애", "가족", "친구", "건강", "날씨", "수면", "돈", "자기관리"];
export const factorLabel = (factor: string) => factor.replace("·", " · ");

export const EMOTION_MAX = 10;
export const EMOTION_WORD_MAX = 20;
export const NOTE_MAX = 200;

/* 텍스처 루프(Figma 'TextureLoop' 정지 프레임). 위치·크기는 정사각형 한 변 대비 %. */
export interface TexturePiece {
  src?: string;
  /** src 대신 칠하는 CSS 배경(Stream·Streak) */
  fill?: string;
  opacity?: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rotate?: number;
  round?: boolean;
}

export interface TextureInfo {
  name: string;
  desc: string;
  from: string;
  to: string;
  pieces: TexturePiece[];
}

export const TEXTURES: Record<TextureKind, TextureInfo> = {
  tint: {
    name: "워터리 틴트",
    desc: "물처럼 가볍게 스며드는 립 틴트",
    from: "#f4f9fe",
    to: "#e0ecf7",
    pieces: [
      { src: tintHalo, x: 18.06, y: 15.83, w: 63.88, h: 63.89 },
      { src: tintBloom, x: 28.05, y: 27.23, w: 43.89, h: 45.55 },
      { src: tintBloomInner, x: 40.28, y: 37.78, w: 19.44, h: 20 },
      { src: tintGloss, x: 38, y: 37.09, w: 8.33, h: 5, rotate: 25 },
      { src: tintBead1, x: 26.67, y: 26.67, w: 5, h: 5 },
      { src: tintBead1Hi, x: 27.77, y: 27.57, w: 1.6, h: 1.6 },
      { src: tintBead2, x: 72.78, y: 32.78, w: 3.33, h: 3.33 },
      { src: tintBead2Hi, x: 73.51, y: 33.38, w: 1.07, h: 1.07 },
      { src: tintBead3, x: 66.11, y: 69.44, w: 3.89, h: 3.89 },
      { src: tintBead3Hi, x: 66.97, y: 70.14, w: 1.24, h: 1.24 },
      { src: tintBead4, x: 33.33, y: 72.78, w: 2.5, h: 2.5 },
      { src: tintBead4Hi, x: 33.88, y: 73.23, w: 0.8, h: 0.8 },
    ],
  },
  gel: {
    name: "젤리 젤",
    desc: "말랑하게 진정시키는 수분 젤",
    from: "#f1effb",
    to: "#dcd8f5",
    pieces: [
      { src: gelBlob1, x: 19.44, y: 25, w: 47.23, h: 41.67 },
      { src: gelBlob2, x: 41.67, y: 41.67, w: 38.89, h: 36.11 },
      { src: gelBlob3, x: 30.56, y: 11.11, w: 25, h: 25 },
      { src: gelShine, x: 26.59, y: 33.42, w: 11.11, h: 5, rotate: 20 },
      { src: gelBubble1, x: 38.89, y: 83.33, w: 3.89, h: 3.89 },
      { src: gelBubble2, x: 55.56, y: 86.11, w: 2.78, h: 2.78 },
      { src: gelBubble3, x: 69.44, y: 75, w: 4.44, h: 4.44 },
      { src: gelBubble4, x: 27.78, y: 69.44, w: 2.22, h: 2.22 },
    ],
  },
  cream: {
    name: "휘핑 크림",
    desc: "폭신하게 감싸는 크림 · 밤",
    from: "#fbf6f1",
    to: "#efe2d7",
    pieces: [
      { src: creamSwirl1, x: 38.89, y: 75, w: 22.22, h: 6.11 },
      { fill: "radial-gradient(closest-side, #ffffff, #e8d5c5)", x: 46.39, y: 10, w: 7.22, h: 3.89, round: true },
      { src: creamNozzle, x: 43.33, y: 0, w: 13.33, h: 11.11 },
    ],
  },
  oil: {
    name: "글로우 오일",
    desc: "빛을 머금은 오일 · 글로스",
    from: "#fcf7ec",
    to: "#f1e3c2",
    pieces: [
      { src: oilDropA, x: 19.44, y: 33.33, w: 30.56, h: 30.56 },
      { src: oilDropB, x: 55.56, y: 41.67, w: 22.22, h: 22.22 },
      { src: oilGlossA, x: 25.49, y: 41.12, w: 9.17, h: 5.5, rotate: 25 },
      { src: oilGlossB, x: 59.95, y: 47.33, w: 6.67, h: 4, rotate: 25 },
      { fill: "#ffffff", opacity: 0.35, x: -1.93, y: 10.95, w: 11.11, h: 72.2, rotate: -25 },
    ],
  },
  glitter: {
    name: "샴페인 글리터",
    desc: "반짝이는 포인트 섀도우",
    from: "#f6eaef",
    to: "#e9d3dc",
    pieces: [
      { src: glitterSheen, x: 11.11, y: 22.22, w: 50, h: 55.56 },
      { src: glitterSheenHi, x: 15.28, y: 29.72, w: 18.33, h: 11.67, rotate: 25 },
      { src: spark1, x: 4.47, y: 10.03, w: 24.4, h: 24.38 },
      { src: spark2, x: 34.25, y: 12.03, w: 9.28, h: 9.28 },
      { src: spark3, x: 63.65, y: 19.19, w: 11.6, h: 11.6 },
      { src: spark4, x: 78.11, y: 42, w: 10.45, h: 10.45 },
      { src: spark5, x: 54.14, y: 48.59, w: 13.94, h: 13.94 },
      { src: spark6, x: 25.9, y: 48.14, w: 9.28, h: 9.28 },
      { src: spark7, x: 10.74, y: 63.51, w: 17.41, h: 17.41 },
      { src: spark8, x: 45.93, y: 73.71, w: 8.14, h: 8.14 },
      { src: spark9, x: 72.55, y: 72.55, w: 10.45, h: 10.45 },
      { src: spark10, x: 27.73, y: 24.96, w: 27.87, h: 27.87 },
    ],
  },
};

/** MH '제형으로 고르기' 카드 순서 */
export const TEXTURE_ORDER: TextureKind[] = ["tint", "gel", "cream", "oil", "glitter"];

/* ── 기록 계산(모두 GET /me/mood-logs 응답 기준) ── */

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export const weekdayLabel = (d: Date) => WEEKDAYS[d.getDay()];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function sameDay(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

/** end가 마지막인 n일(오래된 날부터) */
export function lastDays(n: number, end: Date = new Date()): Date[] {
  const last = startOfDay(end);
  return Array.from({ length: n }, (_, i) => new Date(last.getTime() - (n - 1 - i) * DAY_MS));
}

/** 그날의 마지막 기록(items는 최근 것부터라 처음 만난 기록) */
export function latestOn(items: MoodLogItem[], day: Date): MoodLogItem | undefined {
  return items.find((item) => sameDay(new Date(item.created_at), day));
}

/** days 범위(첫날 0시 ~ 마지막날 끝)에 든 기록 */
export function itemsIn(items: MoodLogItem[], days: Date[]): MoodLogItem[] {
  const from = startOfDay(days[0]).getTime();
  const to = startOfDay(days[days.length - 1]).getTime() + DAY_MS;
  return items.filter((item) => {
    const t = new Date(item.created_at).getTime();
    return t >= from && t < to;
  });
}

function hasBatchim(word: string): boolean {
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
}

/** 받침에 맞춰 조사를 붙인다('자신감'+이/가 → '자신감이'). */
export const withJosa = (word: string, batchim: string, plain: string) => word + (hasBatchim(word) ? batchim : plain);

function topCount(values: string[]): [string, number] | null {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: [string, number] | null = null;
  for (const [value, n] of counts) if (!best || n > best[1]) best = [value, n];
  return best;
}

/** R 감정 인사이트: 오늘 기록의 첫 감정·첫 원인이 최근 7일에 몇 번 나왔는지 */
export function moodInsight(items: MoodLogItem[], current: MoodLogItem): string {
  if (items.length <= 1) return "오늘이 첫 무드 기록이에요. 기록이 쌓이면 감정 패턴을 알려 드릴게요.";
  const week = itemsIn(items, lastDays(7));
  const lines: string[] = [];
  const emotion = current.emotions[0];
  if (emotion) {
    const n = week.filter((item) => item.emotions.includes(emotion)).length;
    lines.push(
      n > 1
        ? `최근 7일 기록 ${week.length}번 중 ‘${emotion}’${hasBatchim(emotion) ? "이" : "가"} ${n}번이에요.`
        : `‘${emotion}’${hasBatchim(emotion) ? "은" : "는"} 최근 7일 동안 처음 고른 감정이에요.`,
    );
  }
  const factor = current.factors[0];
  if (factor) {
    const n = week.filter((item) => item.factors.includes(factor)).length;
    lines.push(n > 1 ? `‘${factorLabel(factor)}’ 영향은 ${n}번 있었어요.` : `‘${factorLabel(factor)}’ 영향은 이번이 처음이에요.`);
  }
  if (lines.length === 0) {
    const band = levelInfo(current.level).band;
    const n = week.filter((item) => levelInfo(item.level).band === band).length;
    lines.push(`최근 7일 기록 ${week.length}번 중 ${BANDS[band].dayWord}이 ${n}번이에요.`);
  }
  return lines.join(" ");
}

/** H 무드 패턴: 보이는 주의 기록으로 만든 문장들 */
export function weekPattern(week: MoodLogItem[]): string[] {
  if (week.length === 0) return [];
  const lines: string[] = [];
  // 두 번 이상 나온 것만 '가장 많이'로 말한다(모두 한 번이면 어느 것을 골라도 우연이라서).
  const emotion = topCount(week.flatMap((item) => item.emotions));
  if (emotion && emotion[1] > 1) lines.push(`가장 많이 고른 감정은 ‘${emotion[0]}’${hasBatchim(emotion[0]) ? "이에요" : "예요"} (${emotion[1]}번).`);
  else if (emotion) lines.push(`고른 감정 ${new Set(week.flatMap((item) => item.emotions)).size}가지 중 반복된 감정은 아직 없어요.`);
  const factor = topCount(week.flatMap((item) => item.factors));
  if (factor && factor[1] > 1) lines.push(`‘${factorLabel(factor[0])}’ 영향이 있던 기록이 ${factor[1]}번이었어요.`);
  const bands = (["high", "mid", "low"] as Band[])
    .map((band) => [band, week.filter((item) => levelInfo(item.level).band === band).length] as const)
    .filter(([, n]) => n > 0)
    .map(([band, n]) => `${BANDS[band].dayWord} ${n}번`);
  lines.push(`기록 ${week.length}번 · ${bands.join(" · ")}`);
  return lines;
}

/** '오늘 오후 3:12' · '어제 오후 11:40' · '11월 30일 오후 9:05' */
export function timeLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const h = d.getHours();
  const clock = `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (sameDay(d, now)) return `오늘 ${clock}`;
  if (sameDay(d, new Date(now.getTime() - DAY_MS))) return `어제 ${clock}`;
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${clock}`;
}
