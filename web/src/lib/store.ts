// 기기 안에만 두는 화면 상태. 진단 결과의 원본은 서버(Beauty ID)에 있고, 여기에는 화면 표시에 필요한 사본만 둔다.
import { useCallback, useState } from "react";
import type { BodyDiagnosisResult, DiagnosisResponse, MoodFactor, MoodLogItem, ProductView, RecommendationItem, ShadeView, SkinDiagnosisResult } from "../api/client";
import type { SelfieReference } from "../api/ondevice";
import type { BodyAnswers } from "../data/body";
import type { SelfAnswers } from "../data/selfDiagnosis";
import type { SkinAnswers } from "../data/skin";

export interface LastDiagnosis {
  answers: SelfAnswers;
  response: DiagnosisResponse;
}

/** answers는 질문형(10-1~10-2c)일 때만 있다. 사진 갈래(method=model)면 없다. */
export interface LastSkinDiagnosis {
  answers?: SkinAnswers;
  response: DiagnosisResponse<SkinDiagnosisResult>;
}

/** answers는 질문형(15-1)일 때만 있다. 직접 선택(15-0b)이면 없다. */
export interface LastBodyDiagnosis {
  answers?: BodyAnswers;
  response: DiagnosisResponse<BodyDiagnosisResult>;
}

/** MOOD PICK 진행 상태(M1~C). 기록 원본은 동의 후 서버(POST /mood-logs)에 있다. */
export interface MoodDraft {
  level: number;
  emotions: string[];
  factors: MoodFactor[];
  note: string;
  /** M4에서 저장한 기록 */
  log?: MoodLogItem;
  /** R에서 받은 추천(log.id 기준). P·C가 같은 결과를 다시 쓴다. id는 추천 기록 ID(찜 피드백용, 이전 세션 사본에는 없을 수 있다). */
  rec?: { logId: string; id?: string; items: RecommendationItem[] };
  /** C에 보여 줄 방금 담은 수량 */
  added?: number;
}

export const EMPTY_MOOD_DRAFT: MoodDraft = { level: 3, emotions: [], factors: [], note: "" };

export interface CartItem {
  product: ProductView;
  shade: ShadeView;
  quantity: number;
  selected: boolean;
}

/** 찜한 추천 상품. 찜·장바구니 목록에서 장바구니 상품과 함께 고르고 담도록 같은 모양을 쓴다. */
export interface WishItem extends CartItem {
  /** 찜할 때 like 피드백을 보낸 추천 기록 ID */
  recommendationId: string;
}

const KEYS = {
  answers: "tint.self_answers",
  diagnosis: "tint.last_diagnosis",
  cart: "tint.cart",
  wishlist: "tint.wishlist",
  mood: "tint.mood_draft",
  skinAnswers: "tint.skin_answers",
  skin: "tint.last_skin",
  bodyAnswers: "tint.body_answers",
  body: "tint.last_body",
  selfie: "tint.selfie_reference",
  splashSeen: "tint.splash_seen",
  tonePromptClosed: "tint.tone_prompt_closed",
  holidayPopupClosed: "tint.holiday_popup_closed",
  holidayCoupons: "tint.holiday_coupons",
} as const;

function read<T>(storage: Storage, key: string, fallback: T): T {
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** 상태와 저장소를 함께 갱신한다. 저장을 effect로 미루면 바로 다음 화면이 옛 값을 읽으므로 setter 안에서 바로 쓴다. */
function useStored<T>(storage: Storage, key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => read(storage, key, fallback));
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const resolved =
        typeof next === "function" ? (next as (prev: T) => T)(read(storage, key, fallback)) : next;
      storage.setItem(key, JSON.stringify(resolved));
      setValue(resolved);
    },
    // fallback은 호출부에서 리터럴이라 의존성에서 뺀다.
    [storage, key],
  );
  return [value, set] as const;
}

/** 진행 중인 셀프 진단 답(탭을 닫으면 사라짐) */
export function useSelfAnswers() {
  return useStored<Partial<SelfAnswers>>(sessionStorage, KEYS.answers, {});
}

export function clearSelfAnswers() {
  sessionStorage.removeItem(KEYS.answers);
}

export function useLastDiagnosis() {
  return useStored<LastDiagnosis | null>(localStorage, KEYS.diagnosis, null);
}

/** 진행 중인 피부 진단 답(탭을 닫으면 사라짐) */
export function useSkinAnswers() {
  return useStored<Partial<SkinAnswers>>(sessionStorage, KEYS.skinAnswers, {});
}

export function clearSkinAnswers() {
  sessionStorage.removeItem(KEYS.skinAnswers);
}

/** 마지막 피부 진단(동의 후 서버에 저장된 결과의 화면용 사본) */
export function useLastSkin() {
  return useStored<LastSkinDiagnosis | null>(localStorage, KEYS.skin, null);
}

/** 진행 중인 체형 진단 답(탭을 닫으면 사라짐) */
export function useBodyAnswers() {
  return useStored<Partial<BodyAnswers>>(sessionStorage, KEYS.bodyAnswers, {});
}

export function clearBodyAnswers() {
  sessionStorage.removeItem(KEYS.bodyAnswers);
}

/** 마지막 체형 진단(동의 후 서버에 저장된 결과의 화면용 사본) */
export function useLastBody() {
  return useStored<LastBodyDiagnosis | null>(localStorage, KEYS.body, null);
}

export function useCart() {
  const [items, setItems] = useStored<CartItem[]>(localStorage, KEYS.cart, []);
  const addMany = useCallback(
    (added: Pick<CartItem, "product" | "shade">[]) =>
      setItems((prev) => {
        const next = [...prev];
        for (const item of added) {
          if (!next.some((it) => it.shade.id === item.shade.id)) {
            next.push({ ...item, quantity: 1, selected: true });
          }
        }
        return next;
      }),
    [setItems],
  );
  return { items, setItems, addMany };
}

/** 찜 목록(기기 안에만 저장) */
export function useWishlist() {
  const [items, setItems] = useStored<WishItem[]>(localStorage, KEYS.wishlist, []);
  return { items, setItems };
}

/** 진행 중인 무드 기록(탭을 닫으면 사라짐) */
export function useMoodDraft() {
  return useStored<MoodDraft>(sessionStorage, KEYS.mood, EMPTY_MOOD_DRAFT);
}

export function clearMoodDraft() {
  sessionStorage.removeItem(KEYS.mood);
}

/** 셀카 참고값(00-9r "결과에 참고로 함께 보기"). 기기 안에만 두고 서버로 보내지 않는다. 사진은 없고 숫자만 있다. */
export interface SavedSelfieReference {
  /** 어느 질문 진단 결과에 붙인 참고값인지(다시 진단하면 숨긴다) */
  diagnosisId: string;
  reference: SelfieReference;
}

export function useSelfieReference() {
  return useStored<SavedSelfieReference | null>(localStorage, KEYS.selfie, null);
}

/** 앱을 연 뒤 한 번만 보이는 것들(스플래시·홈 팝업). 탭을 닫으면 다시 보인다. */
type OncePerSession = "splashSeen" | "tonePromptClosed" | "holidayPopupClosed";

export function seenThisSession(key: OncePerSession): boolean {
  try {
    return sessionStorage.getItem(KEYS[key]) === "1";
  } catch {
    return false;
  }
}

export function markSeenThisSession(key: OncePerSession): void {
  try {
    sessionStorage.setItem(KEYS[key], "1");
  } catch {
    // 저장이 막혀도 이번 화면에서는 닫힌 상태로 둔다.
  }
}

/** 홀리데이 쿠폰팩(E-4)을 받았는지. 제휴가 없어 예시 쿠폰이며 서버로 보내지 않고 기기에만 둔다. */
export function useHolidayCoupons() {
  return useStored<boolean>(localStorage, KEYS.holidayCoupons, false);
}
