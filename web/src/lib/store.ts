// 기기 안에만 두는 화면 상태. 진단 결과의 원본은 서버(Beauty ID)에 있고, 여기에는 화면 표시에 필요한 사본만 둔다.
import { useCallback, useState } from "react";
import type { DiagnosisResponse, ProductView, ShadeView } from "../api/client";
import type { SelfAnswers } from "../data/selfDiagnosis";

export interface LastDiagnosis {
  answers: SelfAnswers;
  response: DiagnosisResponse;
}

export interface CartItem {
  product: ProductView;
  shade: ShadeView;
  quantity: number;
  selected: boolean;
}

const KEYS = {
  answers: "tint.self_answers",
  diagnosis: "tint.last_diagnosis",
  cart: "tint.cart",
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
