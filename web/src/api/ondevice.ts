// 기기 안 엔진 브리지(로컬 개발용, `tint ondevice serve` → 127.0.0.1:8001) 호출.
// 실제 앱에서는 기기 안 엔진이 할 일이다. API 서버(/api)와 다른 프로세스이며, 사진은 API 서버로 보내지 않는다.
// 개발 서버는 /ondevice를 브리지로 프록시한다(vite.config.ts).

import type { SkinScores } from "../data/skin";

const BASE = import.meta.env.VITE_ONDEVICE_BASE ?? "";

export type Undertone = "warm" | "cool" | "neutral";
export type CalibrationDevice = "all" | "camera" | "pad" | "phone";

/** 브리지 응답(vision/selfie.py SelfieReference). skin_lab은 모델 추정값이며 실측이 아니다. */
export interface SelfieReference {
  undertone: Undertone;
  warmth: number;
  confidence: number;
  confidence_level: "high" | "medium" | "low";
  lightness: "brighter" | "average" | "deeper";
  question_undertone: Undertone | null;
  direction: "same" | "different" | "unclear" | null;
  device: CalibrationDevice;
  skin_lab: [number, number, number];
  lab_source: string;
  calibration_source: string;
}

/** face_not_found: 얼굴을 못 찾음(재촬영). engine_unavailable: 엔진을 쓸 수 없음(모델 없음·브리지 꺼짐·연결 실패 포함). */
export type SelfieErrorCode = "face_not_found" | "engine_unavailable";

export class SelfieError extends Error {
  constructor(readonly code: SelfieErrorCode) {
    super(code);
  }
}

/** 사진 Blob을 브리지로 보내고 숫자 결과만 받는다. 호출부는 응답 후 Blob 참조를 버린다. */
export async function analyzeSelfie(
  photo: Blob,
  device: CalibrationDevice,
  questionUndertone: Undertone | null,
): Promise<SelfieReference> {
  const query = new URLSearchParams({ device });
  if (questionUndertone) query.set("question_undertone", questionUndertone);
  let response: Response;
  try {
    response = await fetch(`${BASE}/ondevice/selfie?${query}`, {
      method: "POST",
      headers: { "Content-Type": photo.type || "image/jpeg" },
      body: photo,
    });
  } catch {
    throw new SelfieError("engine_unavailable");
  }
  if (response.ok) return (await response.json()) as SelfieReference;
  throw await bridgeError(response);
}

/** 브리지 /ondevice/skin 응답. scores는 축마다 O·S·P·W 쪽 모델 확률(0~1)이며 피부 측정값이 아니다. */
export interface SkinPhotoEstimate {
  scores: SkinScores;
  source: "resnet18_skin4_kr";
  note: string;
}

/** 사진 Blob을 브리지로 보내 파인튜닝 ResNet18의 바우만 4축 확률만 받는다. 오류 처리는 analyzeSelfie와 같다. */
export async function analyzeSkinPhoto(photo: Blob): Promise<SkinPhotoEstimate> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/ondevice/skin`, {
      method: "POST",
      headers: { "Content-Type": photo.type || "image/jpeg" },
      body: photo,
    });
  } catch {
    throw new SelfieError("engine_unavailable");
  }
  if (response.ok) return (await response.json()) as SkinPhotoEstimate;
  throw await bridgeError(response);
}

async function bridgeError(response: Response): Promise<SelfieError> {
  let code: string | undefined;
  try {
    code = (await response.json()).code;
  } catch {
    // 브리지가 꺼져 있으면 프록시가 JSON이 아닌 오류를 돌려준다.
  }
  return new SelfieError(code === "face_not_found" ? "face_not_found" : "engine_unavailable");
}
