// MOOD PICK 표시 정보. 문구·색·위치는 Figma MOOD PICK 프레임(App Screens 2 · ② 진단 · 2 감정 기반)에서 가져왔다.
// 통계 문장은 여기서 만들지 않고 GET /me/mood-logs 기록으로만 계산한다(기록이 없으면 빈 상태).

import type { MoodFactor, MoodLogItem } from "../api/client";
import buddyAura from "../assets/figma/mood-buddy-aura.svg";
import buddyBerry from "../assets/figma/mood-buddy-berry.svg";
import buddyCoral from "../assets/figma/mood-buddy-coral.svg";
import buddyLilac from "../assets/figma/mood-buddy-lilac.svg";
import buddyLilacSmall from "../assets/figma/mood-buddy-lilac-small.svg";
import buddySky from "../assets/figma/mood-buddy-sky.svg";
import textureAura from "../assets/figma/mood-texture-aura.svg";
import textureOil from "../assets/figma/mood-texture-oil.svg";

export type Band = "low" | "mid" | "high";
export type TextureKind = "tint" | "gel" | "cream" | "oil" | "glitter";

export interface MoodLevel {
  level: number;
  label: string;
  sub: string;
  band: Band;
  /** 주간 점·막대 색(R·H·MH) */
  color: string;
  /** 32px 칸 안의 점 지름 */
  dot: number;
}

export const LEVELS: MoodLevel[] = [
  { level: 1, label: "아주 불쾌함", sub: "많이 힘든 하루였나 봐요", band: "low", color: "#6b67d6", dot: 17 },
  { level: 2, label: "약간 불쾌함", sub: "조금 지친 하루였나 봐요", band: "low", color: "#8c8ae8", dot: 20 },
  { level: 3, label: "보통", sub: "무난하고 잔잔한 하루예요", band: "mid", color: "#4fb6cb", dot: 23 },
  { level: 4, label: "약간 기분 좋음", sub: "가볍고 산뜻한 하루예요", band: "high", color: "#f29a82", dot: 26 },
  { level: 5, label: "아주 기분 좋음", sub: "반짝이는 하루예요", band: "high", color: "#ef7e63", dot: 29 },
];

/* 포스터: 눈 달린 기하학 캐릭터(Figma 'Buddy / Season') 두 명 + 분홍 오라.
   조각 위치는 포스터 한 변 대비 inset %(위·오른쪽·아래·왼쪽). 조각 SVG는 크기만 다르고 모양이 같아 한 장으로 늘려 쓴다. */
export type Inset = [number, number, number, number];

export interface BuddyPiece {
  src: string;
  /** 조각 위에 얹는 네모 눈(Figma 'eye L/R'). SVG에 눈이 들어 있는 조각은 false */
  eyes?: boolean;
  opacity?: number;
}

export interface PosterInfo {
  /** 바탕색 */
  bg: string;
  big: BuddyPiece;
  small: BuddyPiece;
}

export interface PosterLayout {
  aura: { src: string; inset: Inset; bleed: number };
  big: Inset;
  small: Inset;
}

/** 동그라미(Orb) 배치 */
export const ORB_LAYOUT: PosterLayout = {
  aura: { src: buddyAura, inset: [-14, 42, 44, -12], bleed: 17.03 },
  big: [40, -10, -6, 44],
  small: [20, 50, 60, 30],
};

/** 제형 카드(TextureLoop) 배치 */
export const TEXTURE_LAYOUT: PosterLayout = {
  aura: { src: textureAura, inset: [-22, 55, 60, -17], bleed: 21.06 },
  big: [42, -12, -4, 50],
  small: [8, 42, 74, 40],
};

const CORAL_SMALL: BuddyPiece = { src: buddyCoral, eyes: true, opacity: 0.9 };

export function levelInfo(level: number | null | undefined): MoodLevel {
  return LEVELS[Math.min(5, Math.max(1, level ?? 3)) - 1];
}

export interface BandInfo {
  /** M2 감정 단어(Figma 칩 순서) */
  emotions: string[];
  /** M3 한 줄 메모 예시 */
  memo: string;
  /** 기분 동그라미(M0·M1·M2·M4·R) 캐릭터 */
  orb: PosterInfo;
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
    orb: { bg: "var(--coral-100)", big: { src: buddyCoral, eyes: true }, small: { src: buddyLilacSmall } },
    texture: "gel",
    textureFeel: "진정",
    dayWord: "불쾌한 날",
  },
  mid: {
    emotions: ["차분함", "평온함", "무난함", "만족", "담담함", "여유", "집중", "무심함"],
    memo: "비 와서 집에서 쉬었어요",
    orb: { bg: "var(--lilac-100)", big: { src: buddyLilac }, small: CORAL_SMALL },
    texture: "cream",
    textureFeel: "포근함",
    dayWord: "보통인 날",
  },
  high: {
    emotions: ["설렘", "행복", "신남", "자신감", "감사", "뿌듯함", "사랑스러움", "활기참"],
    memo: "오랜만에 친구들이랑 저녁 약속!",
    orb: { bg: "var(--berry-100)", big: { src: buddyBerry }, small: CORAL_SMALL },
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

/* 제형 카드(Figma 'TextureLoop'). 글로우 오일은 Figma가 포스터 전체를 한 장으로 준다. */
export interface TextureInfo {
  name: string;
  desc: string;
  poster: PosterInfo | { src: string };
}

export const TEXTURES: Record<TextureKind, TextureInfo> = {
  tint: {
    name: "워터리 틴트",
    desc: "물처럼 가볍게 스며드는 립 틴트",
    poster: { bg: "var(--coral-100)", big: { src: buddyCoral, eyes: true }, small: { src: buddyLilacSmall } },
  },
  gel: {
    name: "젤리 젤",
    desc: "말랑하게 진정시키는 수분 젤",
    poster: { bg: "var(--sky-100)", big: { src: buddySky }, small: CORAL_SMALL },
  },
  cream: {
    name: "휘핑 크림",
    desc: "폭신하게 감싸는 크림 · 밤",
    poster: { bg: "var(--lilac-100)", big: { src: buddyLilac }, small: CORAL_SMALL },
  },
  oil: {
    name: "글로우 오일",
    desc: "빛을 머금은 오일 · 글로스",
    poster: { src: textureOil },
  },
  glitter: {
    name: "샴페인 글리터",
    desc: "반짝이는 포인트 섀도우",
    poster: { bg: "var(--berry-100)", big: { src: buddyBerry }, small: CORAL_SMALL },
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
