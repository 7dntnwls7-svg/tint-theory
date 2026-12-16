// FastAPI 백엔드 호출. 개발 서버는 /api를 백엔드로 프록시한다(vite.config.ts).
// 서버에는 사진을 보내지 않고 수치·답변만 보낸다(백엔드가 이미지 본문을 415로 거부).

import type { BodyAnswers, BodyType } from "../data/body";
import type { SelfAnswers } from "../data/selfDiagnosis";
import type { SkinAnswers, SkinScores } from "../data/skin";
import { getLang, tx, type Lang } from "../lib/i18n";
import type { SkinPhotoEstimate } from "./ondevice";

const BASE = import.meta.env.VITE_API_BASE ?? "/api";
const USER_KEY = "tint.user_id";

/** 인증 전 단계라 기기별 임의 ID를 X-User-Id로 쓴다(백엔드 deps.current_user 규칙: 영문·숫자·_·- 1~64자). */
export function userId(): string {
  let id = localStorage.getItem(USER_KEY);
  if (!id) {
    id = `web_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    localStorage.setItem(USER_KEY, id);
  }
  return id;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "X-User-Id": userId(), ...init.headers },
  });
  if (!response.ok) {
    let detail = tx(`요청이 실패했어요 (${response.status})`, `Request failed (${response.status})`);
    try {
      const body = await response.json();
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      // 본문이 JSON이 아니면 기본 문구를 쓴다.
    }
    throw new ApiError(response.status, detail);
  }
  return response.json() as Promise<T>;
}

export type Season = "spring" | "summer" | "autumn" | "winter";

export interface SelfDiagnosisResult {
  tone_id: string;
  label: string;
  undertone: "warm" | "cool";
  warmth: number;
  confidence: number;
}

/** 피부 진단 결과(services/diagnosis.judge_skin_self · judge_skin_model). 자기 보고 답이나 사진 모델 추정으로 정한 타입이며 측정값이 아니다. */
export interface SkinDiagnosisResult {
  bauman: string;
  axes: Record<string, string>;
  scores: SkinScores;
  ingredients: string[];
  note: string;
  confidence: number;
}

/** 체형 진단 결과(services/diagnosis.judge_body_self · judge_body_manual). 질문 답이나 직접 고른 값이라 측정값이 아니다. */
export interface BodyDiagnosisResult {
  body_type: BodyType;
  label: string;
  /** 질문형만: 고른 체형을 가리킨 답 수 / 전체 문항 수 */
  match?: number;
  total?: number;
  votes?: Record<BodyType, number>;
  note: string;
  confidence: number;
}

export interface DiagnosisResponse<R = SelfDiagnosisResult> {
  id: string;
  type: string;
  method: string;
  result: R;
  confidence: number;
  created_at: string;
}

export interface BeautyId {
  tone: { id: string; label: string; season: Season; sub: string; confidence: number } | null;
  undertone: string | null;
  /** bauman: 저장된 바우만 타입(피부 진단 전이면 null) */
  skin: { bauman: string | null } | null;
  /** 체형 진단 전이면 null */
  body_type: BodyType | null;
  diagnosis_count: number;
}

export interface ProductView {
  purchase_url?: string;
  purchase_link_kind?: "product" | "search";
  id: string;
  brand: string;
  name: string;
  sale_price: number | null;
  price_is_starting: boolean;
  discount_pct: number | null;
  season_tags: string[];
  /** 상품 사진 주소. 지금 추천 응답에는 없고, 오면 쉐이드 색 대신 사진을 보여 준다. */
  image_url?: string | null;
}

export interface ShadeView {
  id: string;
  name: string;
  hex: string;
  lab_source: string;
  season_tags: string[];
  /** 규칙 기반 추정 제형(matte·glossy·sheer·satin) */
  finish?: string;
}

export interface RecommendationItem {
  product_id: string;
  shade_id: string;
  score: number;
  reasons: string[];
  delta_e: number;
  product: ProductView;
  shade: ShadeView;
}

export interface RecommendationResponse {
  id: string;
  candidate_scope: string;
  items: RecommendationItem[];
}

/** 신상 RAG 항목(GET /recommendations?context=new_arrivals). 호수 색은 이름 키워드 추정, 가격은 확인일 기준. */
export interface NewArrivalItem {
  id: string;
  brand: string;
  name: string;
  price_krw: number | null;
  price_kind: string;
  price_is_starting: boolean;
  regular_price_krw: number | null;
  price_seen_date: string;
  subtype: string;
  /** 판매처 상품 이미지(올리브영 CDN). 없으면 null */
  image_url: string | null;
  /** 자료의 톤별 추천 호수 중 내 계절 것(진단 전이면 빈 배열) */
  season_picks: string[];
  launched_at: string | null;
  seller: "oliveyoung" | "other";
  seller_name: string;
  /** 올리브영 외 판매처면 true → 화면에서 '외부 링크'로 표시 */
  external: boolean;
  url: string;
  /** product: 상품 페이지 · search: 판매처 검색 결과(상품 페이지 주소를 확인하지 못함) */
  link_kind: "product" | "search";
  sources: string[];
  shades: { name: string; hex: string; tone_tags: string[]; lab_source: string; needs_review: boolean }[];
  best_shade: { name: string; hex: string; delta_e: number } | null;
  score: number;
  reasons: string[];
}

export interface NewArrivalsResponse {
  tone: { id: string; label: string } | null;
  /** 답변·이유·안내 문구 언어(요청한 lang) */
  lang: Lang;
  query: string | null;
  window: { from: string; to: string };
  /** 수집일(window.to)로부터 지난 날 수 */
  data_age_days: number;
  updated_at: string;
  collected_by: string;
  stale: boolean;
  refreshing: boolean;
  total: number;
  items: NewArrivalItem[];
  answer: { text: string; source: "gemini" | "template"; citations: string[] } | null;
  notes: string[];
  note: string;
}

export interface ProductLink {
  link_kind?: "product" | "search";
  url: string;
  partner: string;
  partnership: string;
}

/** 서버 MoodLogRequest.factors 값 */
export type MoodFactor = "일·학업" | "연애" | "가족" | "친구" | "건강" | "날씨" | "수면" | "돈" | "자기관리";

export interface MoodLogRequest {
  level: number;
  emotions: string[];
  factors: MoodFactor[];
  note: string | null;
  consent: boolean;
}

export interface MoodLogItem {
  id: string;
  mood: string;
  level: number | null;
  emotions: string[];
  factors: MoodFactor[];
  shade_id: string | null;
  note: string | null;
  /** UTC ISO 시각 */
  created_at: string;
}

export interface MoodLogsResponse {
  items: MoodLogItem[];
}

export type RecommendContext = "tone" | "mood";

/** 색조 추천 카테고리(GET /recommendations category) */
export type ColorCategory = "lip" | "blusher" | "eyeshadow";

/** POST /recommendations/{id}/feedback action. like는 찜, purchase는 구매, dislike는 '안 어울려요'. */
export type FeedbackAction = "like" | "purchase" | "dislike";

/** GET /promotions/winter 쿠폰(services/promotion.COUPONS). 제휴가 없어 source="example_policy"인 예시 정책이다. */
export interface PromotionCoupon {
  code: string;
  name: string;
  kind: "percent" | "fixed";
  value: number;
  min_spend: number;
  max_discount: number | null;
  categories: string[] | null;
  source: string;
}

export interface WinterPromotion {
  coupons: PromotionCoupon[];
}

/** POST /benefits/calculate 응답(services/promotion.calculate) */
export interface BenefitResult {
  lines: { product_id: string; unit_price: number; quantity: number; amount: number }[];
  subtotal: number;
  coupon_discount: number;
  card_discount: number;
  total: number;
  policy_source: string;
  notes: string[];
}

/** GET /recommendations?category=skincare 상품(services/skincare._item_view). 상품 사진은 없다. */
export interface SkincareItem {
  product_id: string;
  step: string;
  brand: string;
  name: string;
  price_krw: number | null;
  price_kind: string;
  /** 가격을 확인한 날(YYYY-MM-DD) */
  price_seen_date: string;
  keywords: string[];
  url: string | null;
  matched_axes: string[];
  reasons: string[];
}

export interface SkincareRoutine {
  bauman: string;
  steps: { step: string; items: SkincareItem[] }[];
  excluded: { product_id: string; name: string; reason: string }[];
  note: string;
}

export const api = {
  /** POST /diagnoses — 셀프 진단 4문항. consent=false면 서버가 403으로 저장을 거부한다. */
  submitSelfDiagnosis: (answers: SelfAnswers, consent: boolean) =>
    request<DiagnosisResponse>("/diagnoses", {
      method: "POST",
      body: JSON.stringify({ type: "personal_color", method: "self", metrics: answers, consent }),
    }),
  /** POST /diagnoses — 피부 질문 6개 답(바우만 4축). consent=false면 서버가 403으로 저장을 거부한다. */
  submitSkinDiagnosis: (answers: SkinAnswers, consent: boolean) =>
    request<DiagnosisResponse<SkinDiagnosisResult>>("/diagnoses", {
      method: "POST",
      body: JSON.stringify({ type: "skin", method: "self", metrics: answers, consent }),
    }),
  /** POST /diagnoses — 기기 안 엔진(ResNet18)이 사진으로 낸 바우만 4축 확률만 보낸다(사진은 보내지 않음). */
  submitSkinModelDiagnosis: (estimate: SkinPhotoEstimate, consent: boolean) =>
    request<DiagnosisResponse<SkinDiagnosisResult>>("/diagnoses", {
      method: "POST",
      body: JSON.stringify({ type: "skin", method: "model", metrics: { ...estimate.scores, source: estimate.source }, consent }),
    }),
  /** POST /diagnoses — 체형 질문 5개 답(각 답이 가리키는 체형). consent=false면 서버가 403으로 저장을 거부한다. */
  submitBodyDiagnosis: (answers: BodyAnswers, consent: boolean) =>
    request<DiagnosisResponse<BodyDiagnosisResult>>("/diagnoses", {
      method: "POST",
      body: JSON.stringify({ type: "body", method: "self", metrics: answers, consent }),
    }),
  /** POST /diagnoses — 체형 직접 선택(15-0b). consent=false면 서버가 403으로 저장을 거부한다. */
  submitBodyManual: (bodyType: BodyType, consent: boolean) =>
    request<DiagnosisResponse<BodyDiagnosisResult>>("/diagnoses", {
      method: "POST",
      body: JSON.stringify({ type: "body", method: "manual", metrics: { body_type: bodyType }, consent }),
    }),
  /** GET /me/beauty-id — 아직 진단 기록이 없으면 null. */
  beautyId: async (): Promise<BeautyId | null> => {
    try {
      return await request<BeautyId>("/me/beauty-id");
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 409)) return null;
      throw error;
    }
  },
  /** GET /recommendations — 색조 추천(기본 립). 기본은 톤 기준, context=mood면 최근 무드 기록까지 반영한다. */
  recommendations: (limit: number, context: RecommendContext = "tone", category: ColorCategory = "lip") =>
    request<RecommendationResponse>(`/recommendations?category=${category}&context=${context}&limit=${limit}`),
  /** POST /recommendations/{id}/feedback — 찜(like) 등 반응으로 내 추천 가중치를 조정한다. 같은 반응은 한 번만 반영된다. */
  feedback: (recommendationId: string, shadeId: string, action: FeedbackAction) =>
    request<{ applied: boolean }>(`/recommendations/${encodeURIComponent(recommendationId)}/feedback`, {
      method: "POST",
      body: JSON.stringify({ shade_id: shadeId, action }),
    }),
  /** GET /recommendations?context=new_arrivals — 최근 1개월 신상 립(RAG). 진단 전이면 최신 출시순, q는 선택 질문. */
  /** 신상 립 RAG. q가 있으면 질문 임베딩 검색 + 근거 답변. lang은 화면 언어(답변·이유 문구 언어). */
  newArrivals: (limit = 6, q?: string, lang: Lang = getLang()) =>
    request<NewArrivalsResponse>(
      `/recommendations?category=lip&context=new_arrivals&limit=${limit}&lang=${lang}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
    ),
  /** GET /promotions/winter — 겨울 프로모션(쿠폰은 예시 정책). */
  winterPromotion: () => request<WinterPromotion>("/promotions/winter"),
  /** POST /benefits/calculate — 상품 금액·쿠폰 할인·결제 예정 금액(쿠폰은 예시 정책). */
  calculateBenefits: (items: { product_id: string; quantity: number }[], couponCode?: string) =>
    request<BenefitResult>("/benefits/calculate", {
      method: "POST",
      body: JSON.stringify({ items, coupon_code: couponCode }),
    }),
  /** GET /recommendations?category=skincare — 내 바우만 타입 4단계 루틴. 피부 진단 전이면 409. */
  skincareRoutine: (limit = 1) =>
    request<SkincareRoutine>(`/recommendations?category=skincare&context=skin&limit=${limit}`),
  /** POST /mood-logs — consent=false면 서버가 403으로 저장을 거부한다. */
  postMoodLog: (body: MoodLogRequest) =>
    request<MoodLogItem>("/mood-logs", { method: "POST", body: JSON.stringify(body) }),
  /** GET /me/mood-logs — 내 무드 기록(최근 것부터). */
  moodLogs: (limit = 30) => request<MoodLogsResponse>(`/me/mood-logs?limit=${limit}`),
  /** GET /products/{id}/link — 구매 링크(올리브영 검색, 제휴 가정). */
  productLink: (productId: string) => request<ProductLink>(`/products/${encodeURIComponent(productId)}/link`),
};
