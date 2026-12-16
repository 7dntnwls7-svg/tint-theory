// 화면 언어(KO/EN). 번역 라이브러리 없이 한·영 문구를 그 자리에 나란히 적는다: tx("한국어", "English").
// 언어 선택은 기기(localStorage)에만 둔다. App이 useLang()을 구독하므로 언어가 바뀌면 화면 전체가 다시 그려지고,
// 그리는 중에 부르는 tx()·데이터 파일의 getter가 새 언어 문구를 돌려준다.
import { useSyncExternalStore } from "react";

export type Lang = "ko" | "en";

const KEY = "tint.lang";
const listeners = new Set<() => void>();

function initial(): Lang {
  try {
    return localStorage.getItem(KEY) === "en" ? "en" : "ko";
  } catch {
    return "ko";
  }
}

let current: Lang = initial();
if (typeof document !== "undefined") document.documentElement.lang = current;

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // 저장이 막혀도 이번 세션에서는 바뀐 언어로 보여 준다.
  }
  document.documentElement.lang = lang;
  listeners.forEach((listener) => listener());
}

// 다른 탭에서 언어를 바꾸면 이 탭도 따라간다.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    const next: Lang = event.newValue === "en" ? "en" : "ko";
    if (next === current) return;
    current = next;
    document.documentElement.lang = next;
    listeners.forEach((listener) => listener());
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 현재 언어와 바꾸는 함수. 이 훅을 쓰는 컴포넌트는 언어가 바뀌면 다시 그려진다. */
export function useLang(): [Lang, (lang: Lang) => void] {
  return [useSyncExternalStore(subscribe, getLang, getLang), setLang];
}

/** 현재 언어에 맞는 문구. 그리는 중(render)에 부른다. 모듈 최상단 상수에 넣으면 언어가 바뀌어도 그대로라 쓰지 않는다. */
export function tx(ko: string, en: string): string {
  return current === "en" ? en : ko;
}

/** 숫자·날짜 표기용 로캘 */
export function locale(): string {
  return current === "en" ? "en-US" : "ko-KR";
}
