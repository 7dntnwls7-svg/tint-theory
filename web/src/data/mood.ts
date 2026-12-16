// MOOD PICK 표시 정보. 문구·색·위치는 Figma MOOD PICK 프레임(App Screens 2 · ② 진단 · 2 감정 기반)에서 가져왔다.
// 통계 문장은 여기서 만들지 않고 GET /me/mood-logs 기록으로만 계산한다(기록이 없으면 빈 상태).

import type { MoodFactor, MoodLogItem } from "../api/client";
import { tx } from "../lib/i18n";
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
  { level: 1, get label() { return tx("아주 불쾌함", "Very low"); }, get sub() { return tx("많이 힘든 하루였나 봐요", "Seems like a really tough day"); }, band: "low", color: "#6b67d6", dot: 17 },
  { level: 2, get label() { return tx("약간 불쾌함", "Low"); }, get sub() { return tx("조금 지친 하루였나 봐요", "Seems like a tiring day"); }, band: "low", color: "#8c8ae8", dot: 20 },
  { level: 3, get label() { return tx("보통", "Neutral"); }, get sub() { return tx("무난하고 잔잔한 하루예요", "A calm, easy kind of day"); }, band: "mid", color: "#4fb6cb", dot: 23 },
  { level: 4, get label() { return tx("약간 기분 좋음", "Good"); }, get sub() { return tx("가볍고 산뜻한 하루예요", "A light, fresh kind of day"); }, band: "high", color: "#f29a82", dot: 26 },
  { level: 5, get label() { return tx("아주 기분 좋음", "Great"); }, get sub() { return tx("반짝이는 하루예요", "A sparkling kind of day"); }, band: "high", color: "#ef7e63", dot: 29 },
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
    get memo() { return tx("마감 때문에 이틀 연속 야근했어요", "Worked late two nights in a row"); },
    orb: { bg: "var(--coral-100)", big: { src: buddyCoral, eyes: true }, small: { src: buddyLilacSmall } },
    texture: "gel",
    get textureFeel() { return tx("진정", "Soothing"); },
    get dayWord() { return tx("불쾌한 날", "low-mood days"); },
  },
  mid: {
    emotions: ["차분함", "평온함", "무난함", "만족", "담담함", "여유", "집중", "무심함"],
    get memo() { return tx("비 와서 집에서 쉬었어요", "Rainy day, stayed in and rested"); },
    orb: { bg: "var(--lilac-100)", big: { src: buddyLilac }, small: CORAL_SMALL },
    texture: "cream",
    get textureFeel() { return tx("포근함", "Cozy"); },
    get dayWord() { return tx("보통인 날", "neutral days"); },
  },
  high: {
    emotions: ["설렘", "행복", "신남", "자신감", "감사", "뿌듯함", "사랑스러움", "활기참"],
    get memo() { return tx("오랜만에 친구들이랑 저녁 약속!", "Dinner with friends, finally!"); },
    orb: { bg: "var(--berry-100)", big: { src: buddyBerry }, small: CORAL_SMALL },
    texture: "glitter",
    get textureFeel() { return tx("반짝임", "Sparkle"); },
    get dayWord() { return tx("기분 좋은 날", "good-mood days"); },
  },
};

/** 감정 단어 목록에 없는 단어(직접 입력)인지 */
export function isCustomEmotion(word: string): boolean {
  return !Object.values(BANDS).some((b) => b.emotions.includes(word));
}

/** 감정 단어의 영어 표시. 서버·기록에는 한국어 값 그대로 저장하고 화면에만 쓴다(직접 입력한 단어는 그대로 보인다). */
const EMOTION_EN: Record<string, string> = {
  지침: "Drained", 불안: "Anxious", 스트레스: "Stressed", 짜증: "Irritated", 우울: "Down", 외로움: "Lonely", 무기력: "Listless", 걱정: "Worried", 실망: "Let down", 예민함: "Sensitive",
  차분함: "Calm", 평온함: "Peaceful", 무난함: "Okay", 만족: "Content", 담담함: "Composed", 여유: "Relaxed", 집중: "Focused", 무심함: "Indifferent",
  설렘: "Excited", 행복: "Happy", 신남: "Thrilled", 자신감: "Confident", 감사: "Grateful", 뿌듯함: "Proud", 사랑스러움: "Lovely", 활기참: "Energetic",
};
export const emotionLabel = (word: string) => tx(word, EMOTION_EN[word] ?? word);
/** 직접 입력한 단어가 기본 감정의 영어 이름(대소문자 무시)이면 그 감정의 한국어 값으로 바꾼다. 서버 집계에서 같은 감정으로 세기 위함. */
export function emotionValue(word: string): string {
  const lower = word.toLowerCase();
  return Object.keys(EMOTION_EN).find((ko) => EMOTION_EN[ko].toLowerCase() === lower) ?? word;
}

/** 서버(MoodLogRequest.factors)가 받는 값 그대로(한국어). 화면에는 factorLabel로 표시한다. */
export const FACTORS: MoodFactor[] = ["일·학업", "연애", "가족", "친구", "건강", "날씨", "수면", "돈", "자기관리"];
const FACTOR_EN: Record<string, string> = { "일·학업": "Work · Study", 연애: "Love", 가족: "Family", 친구: "Friends", 건강: "Health", 날씨: "Weather", 수면: "Sleep", 돈: "Money", 자기관리: "Self-care" };
export const factorLabel = (factor: string) => tx(factor.replace("·", " · "), FACTOR_EN[factor] ?? factor);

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
    get name() { return tx("워터리 틴트", "Watery Tint"); },
    get desc() { return tx("물처럼 가볍게 스며드는 립 틴트", "A lip tint that melts in like water"); },
    poster: { bg: "var(--coral-100)", big: { src: buddyCoral, eyes: true }, small: { src: buddyLilacSmall } },
  },
  gel: {
    get name() { return tx("젤리 젤", "Jelly Gel"); },
    get desc() { return tx("말랑하게 진정시키는 수분 젤", "A squishy hydrating gel that soothes"); },
    poster: { bg: "var(--sky-100)", big: { src: buddySky }, small: CORAL_SMALL },
  },
  cream: {
    get name() { return tx("휘핑 크림", "Whipped Cream"); },
    get desc() { return tx("폭신하게 감싸는 크림 · 밤", "A fluffy cream balm that wraps lips"); },
    poster: { bg: "var(--lilac-100)", big: { src: buddyLilac }, small: CORAL_SMALL },
  },
  oil: {
    get name() { return tx("글로우 오일", "Glow Oil"); },
    get desc() { return tx("빛을 머금은 오일 · 글로스", "A light-catching oil gloss"); },
    poster: { src: textureOil },
  },
  glitter: {
    get name() { return tx("샴페인 글리터", "Champagne Glitter"); },
    get desc() { return tx("반짝이는 포인트 섀도우", "A sparkling accent shadow"); },
    poster: { bg: "var(--berry-100)", big: { src: buddyBerry }, small: CORAL_SMALL },
  },
};

/** MH '제형으로 고르기' 카드 순서 */
export const TEXTURE_ORDER: TextureKind[] = ["tint", "gel", "cream", "oil", "glitter"];

/* ── 기록 계산(모두 GET /me/mood-logs 응답 기준) ── */

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS_KO = ["일", "월", "화", "수", "목", "금", "토"];
const WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const weekdayLabel = (d: Date) => tx(WEEKDAYS_KO[d.getDay()], WEEKDAYS_EN[d.getDay()]);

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
  if (items.length <= 1) return tx("오늘이 첫 무드 기록이에요. 기록이 쌓이면 감정 패턴을 알려 드릴게요.", "This is your first mood entry. We'll show your emotion patterns as entries add up.");
  const week = itemsIn(items, lastDays(7));
  const lines: string[] = [];
  const emotion = current.emotions[0];
  if (emotion) {
    const n = week.filter((item) => item.emotions.includes(emotion)).length;
    lines.push(
      n > 1
        ? tx(`최근 7일 기록 ${week.length}번 중 ‘${emotion}’${hasBatchim(emotion) ? "이" : "가"} ${n}번이에요.`, `‘${emotionLabel(emotion)}’ came up ${n} times in your ${week.length} entries from the last 7 days.`)
        : tx(`‘${emotion}’${hasBatchim(emotion) ? "은" : "는"} 최근 7일 동안 처음 고른 감정이에요.`, `‘${emotionLabel(emotion)}’ is a new feeling for the last 7 days.`),
    );
  }
  const factor = current.factors[0];
  if (factor) {
    const n = week.filter((item) => item.factors.includes(factor)).length;
    lines.push(
      n > 1
        ? tx(`‘${factorLabel(factor)}’ 영향은 ${n}번 있었어요.`, `‘${factorLabel(factor)}’ affected your mood ${n} times.`)
        : tx(`‘${factorLabel(factor)}’ 영향은 이번이 처음이에요.`, `‘${factorLabel(factor)}’ is a first-time influence.`),
    );
  }
  if (lines.length === 0) {
    const band = levelInfo(current.level).band;
    const n = week.filter((item) => levelInfo(item.level).band === band).length;
    lines.push(tx(`최근 7일 기록 ${week.length}번 중 ${BANDS[band].dayWord}이 ${n}번이에요.`, `${n} of your ${week.length} entries in the last 7 days were ${BANDS[band].dayWord}.`));
  }
  return lines.join(" ");
}

/** H 무드 패턴: 보이는 주의 기록으로 만든 문장들 */
export function weekPattern(week: MoodLogItem[]): string[] {
  if (week.length === 0) return [];
  const lines: string[] = [];
  // 두 번 이상 나온 것만 '가장 많이'로 말한다(모두 한 번이면 어느 것을 골라도 우연이라서).
  const emotion = topCount(week.flatMap((item) => item.emotions));
  if (emotion && emotion[1] > 1) lines.push(tx(`가장 많이 고른 감정은 ‘${emotion[0]}’${hasBatchim(emotion[0]) ? "이에요" : "예요"} (${emotion[1]}번).`, `Your most picked feeling is ‘${emotionLabel(emotion[0])}’ (${emotion[1]} times).`));
  else if (emotion) lines.push(tx(`고른 감정 ${new Set(week.flatMap((item) => item.emotions)).size}가지 중 반복된 감정은 아직 없어요.`, `None of your ${new Set(week.flatMap((item) => item.emotions)).size} picked feelings repeated yet.`));
  const factor = topCount(week.flatMap((item) => item.factors));
  if (factor && factor[1] > 1) lines.push(tx(`‘${factorLabel(factor[0])}’ 영향이 있던 기록이 ${factor[1]}번이었어요.`, `‘${factorLabel(factor[0])}’ affected ${factor[1]} of your entries.`));
  const bands = (["high", "mid", "low"] as Band[])
    .map((band) => [band, week.filter((item) => levelInfo(item.level).band === band).length] as const)
    .filter(([, n]) => n > 0)
    .map(([band, n]) => tx(`${BANDS[band].dayWord} ${n}번`, `${n} ${BANDS[band].dayWord}`));
  lines.push(tx(`기록 ${week.length}번 · ${bands.join(" · ")}`, `${week.length} entries · ${bands.join(" · ")}`));
  return lines;
}

/** '오늘 오후 3:12' · '어제 오후 11:40' · '11월 30일 오후 9:05' */
export function timeLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const h = d.getHours();
  const mm = String(d.getMinutes()).padStart(2, "0");
  const clock = tx(`${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${mm}`, `${h % 12 || 12}:${mm} ${h < 12 ? "AM" : "PM"}`);
  if (sameDay(d, now)) return tx(`오늘 ${clock}`, `Today ${clock}`);
  if (sameDay(d, new Date(now.getTime() - DAY_MS))) return tx(`어제 ${clock}`, `Yesterday ${clock}`);
  return tx(`${d.getMonth() + 1}월 ${d.getDate()}일 ${clock}`, `${MONTHS_EN[d.getMonth()]} ${d.getDate()} ${clock}`);
}
