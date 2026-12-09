// Figma 찜 · 장바구니 목록(571:16726) · 장바구니 · 계절별 추천(573:16830 외). 상품은 GET /recommendations 결과, 구매는 GET /products/{id}/link.
// 찜(tint.wishlist)과 장바구니(tint.cart)를 한 목록으로 보여 준다. 같은 쉐이드는 한 줄로 합치고 수량·선택은 두 저장소에 함께 반영한다.
// 금액은 POST /benefits/calculate 응답을 쓰고, 쿠폰은 GET /promotions/winter의 첫 쿠폰(예시 정책)을 적용한다.
// 카탈로그에 상품 사진이 없어 쉐이드 색(hex)으로 이미지 자리를 채운다.
import { useEffect, useState } from "react";
import iconCheck from "../assets/figma/icon-check.svg";
import iconRemove from "../assets/figma/icon-remove.svg";
import { api, type BenefitResult, type PromotionCoupon, type Season } from "../api/client";
import { BottomNav } from "../components/BottomNav";
import { SeasonUnit } from "../components/SeasonUnit";
import { SEASONS } from "../data/seasons";
import { navigate } from "../lib/router";
import { useCart, useWishlist, type CartItem } from "../lib/store";

/** 상품 배지 계절: 쉐이드 태그를 먼저, 없으면 상품 태그를 쓴다(값은 spring·summer·autumn·winter). */
function seasonOfProduct(item: CartItem): Season | null {
  const tag = [...(item.shade.season_tags ?? []), ...item.product.season_tags].find((t) => t in SEASONS);
  return (tag as Season | undefined) ?? null;
}

export const won = (value: number) => `${value.toLocaleString("ko-KR")}원`;

export function Cart() {
  const cart = useCart();
  const wishlist = useWishlist();
  const [error, setError] = useState<string | null>(null);
  /** undefined: 불러오는 중, null: 쓸 쿠폰 없음 */
  const [coupon, setCoupon] = useState<PromotionCoupon | null | undefined>(undefined);
  const [benefit, setBenefit] = useState<{ key: string; result: BenefitResult } | null>(null);
  const [benefitError, setBenefitError] = useState<string | null>(null);
  const items: CartItem[] = [...cart.items, ...wishlist.items.filter((w) => !cart.items.some((c) => c.shade.id === w.shade.id))];
  const selected = items.filter((it) => it.selected);
  const allSelected = items.length > 0 && selected.length === items.length;
  const localTotal = selected.reduce((sum, it) => sum + (it.product.sale_price ?? 0) * it.quantity, 0);
  const hasStartingPrice = selected.some((it) => it.product.price_is_starting);
  const benefitItems = selected.map((it) => ({ product_id: it.product.id, quantity: it.quantity }));
  const benefitKey = JSON.stringify([benefitItems, coupon?.code ?? null]);
  const current = benefit?.key === benefitKey ? benefit.result : null;

  useEffect(() => {
    api.winterPromotion().then(
      (promo) => setCoupon(promo.coupons[0] ?? null),
      () => setCoupon(null),
    );
  }, []);

  useEffect(() => {
    if (coupon === undefined || benefitItems.length === 0) return;
    let active = true;
    setBenefitError(null);
    api.calculateBenefits(benefitItems, coupon?.code).then(
      (result) => active && setBenefit({ key: benefitKey, result }),
      (e: Error) => active && setBenefitError(e.message),
    );
    return () => {
      active = false;
    };
    // benefitKey가 선택 상품·수량·쿠폰을 모두 담으므로 이것만 의존한다.
  }, [benefitKey]);

  /** 같은 쉐이드가 찜·장바구니 양쪽에 있으면 둘 다 고친다. */
  const updateAll = (fn: (prev: CartItem[]) => CartItem[]) => {
    cart.setItems(fn);
    wishlist.setItems((prev) => fn(prev) as typeof prev);
  };
  const update = (shadeId: string, patch: Partial<CartItem>) =>
    updateAll((prev) => prev.map((it) => (it.shade.id === shadeId ? { ...it, ...patch } : it)));
  const remove = (shadeIds: string[]) => updateAll((prev) => prev.filter((it) => !shadeIds.includes(it.shade.id)));
  const priceSuffix = hasStartingPrice ? "~" : "";

  const openOliveYoung = async () => {
    setError(null);
    try {
      // 제휴 가정: 올리브영 검색 링크. 상품마다 링크가 달라 첫 상품부터 새 탭으로 연다.
      for (const item of selected) {
        const link = await api.productLink(item.product.id);
        window.open(link.url, "_blank", "noopener");
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <>
      <div className="screen screen--with-nav">
        <header className="row-between" style={{ height: 48, padding: "8px 16px" }}>
          <h1 className="t-title-l nowrap">찜 · 장바구니</h1>
          <span className="t-small-m c-sub is-pending" title="다음 단계에서 연결해요">
            편집
          </span>
        </header>
        <div className="body stack-16" style={{ paddingBottom: 24 }}>
          <div className="row" style={{ gap: 8 }}>
            <span className="chip chip--filter chip--on" style={{ padding: "4px 16px" }}>
              상품 {items.length}
            </span>
            {/* 룩 · 호수 변환 저장은 아직 데이터가 없어 개수 없이 대기 표시만 한다. */}
            <span className="chip chip--filter is-pending" style={{ padding: "4px 16px" }} title="다음 단계에서 연결해요">
              룩
            </span>
            <span className="chip chip--filter is-pending" style={{ padding: "4px 16px" }} title="다음 단계에서 연결해요">
              호수 변환
            </span>
          </div>

          {items.length === 0 ? (
            <div className="stack-16">
              <p className="t-body c-sub">찜하거나 담은 상품이 없어요. 진단 결과에서 추천 립을 담아 보세요.</p>
              <button type="button" className="btn-primary" onClick={() => navigate("/result")}>
                진단 결과 보기
              </button>
            </div>
          ) : (
            <>
              <div className="row" style={{ gap: 8 }}>
                <Checkbox checked={allSelected} onChange={(v) => updateAll((prev) => prev.map((it) => ({ ...it, selected: v })))} label="전체 선택" />
                <span className="grow t-small-b">
                  전체 선택 ({selected.length}/{items.length})
                </span>
                <button type="button" className="t-small-m c-sub" onClick={() => remove(selected.map((it) => it.shade.id))}>
                  선택 삭제
                </button>
              </div>

              {items.map((item) => {
                const season = seasonOfProduct(item);
                return (
                  <article key={item.shade.id} className="card saved-item">
                    <Checkbox checked={item.selected} onChange={(v) => update(item.shade.id, { selected: v })} label={item.product.name} />
                    <div className="saved-item__image" style={{ background: item.shade.hex }}>
                      {season && (
                        <span className="badge-unit">
                          <SeasonUnit season={season} size={14} />
                        </span>
                      )}
                    </div>
                    <div className="grow stack-4">
                      <span className="t-caption c-sub nowrap">{item.product.brand}</span>
                      <span className="t-small-b">{item.product.name}</span>
                      <span className="t-caption c-sub">
                        {item.shade.name}
                        {season ? ` · ${SEASONS[season].short}` : ""}
                      </span>
                      <span className="row nowrap" style={{ gap: 4 }}>
                        {item.product.discount_pct ? <span className="t-en-body-sb c-berry">{item.product.discount_pct}%</span> : null}
                        <span className="t-body-b">
                          {item.product.sale_price != null ? won(item.product.sale_price) : "가격 정보 없음"}
                          {item.product.price_is_starting ? "~" : ""}
                        </span>
                      </span>
                      <div className="stepper">
                        <button type="button" aria-label="수량 줄이기" className="c-muted" disabled={item.quantity <= 1} onClick={() => update(item.shade.id, { quantity: item.quantity - 1 })}>
                          −
                        </button>
                        <span>{item.quantity}</span>
                        <button type="button" aria-label="수량 늘리기" onClick={() => update(item.shade.id, { quantity: Math.min(99, item.quantity + 1) })}>
                          +
                        </button>
                      </div>
                    </div>
                    <button type="button" aria-label="삭제" onClick={() => remove([item.shade.id])}>
                      <img src={iconRemove} alt="" className="icon-20" />
                    </button>
                  </article>
                );
              })}

              <section className="card stack-8" style={{ padding: 20 }}>
                <div className="row-between t-small">
                  <span className="c-sub">선택 상품</span>
                  <span className="t-small-m">{selected.length}개</span>
                </div>
                <div className="row-between t-small">
                  <span className="c-sub">상품 금액</span>
                  <span className="t-small-m">
                    {won(current?.subtotal ?? localTotal)}
                    {priceSuffix}
                  </span>
                </div>
                {coupon && selected.length > 0 && (
                  <div className="row-between t-small">
                    <span className="c-sub">윈터 쿠폰 할인</span>
                    <span className="t-small-m c-berry">{current ? `${current.coupon_discount > 0 ? "-" : ""}${won(current.coupon_discount)}` : benefitError ? "계산 실패" : "계산 중…"}</span>
                  </div>
                )}
                <div style={{ height: 1, background: "var(--line)" }} />
                <div className="row-between">
                  <span className="t-body-b">결제 예정 금액</span>
                  <span className="t-title-m">
                    {won(selected.length === 0 ? 0 : current?.total ?? localTotal)}
                    {priceSuffix}
                  </span>
                </div>
                {coupon && selected.length > 0 && (
                  <div className="stack-4" style={{ paddingTop: 4 }}>
                    <p className="note">{coupon.name} 적용 기준이에요. 실제 올리브영 결제 금액과 다를 수 있어요.</p>
                    {current?.notes.map((note) => (
                      <p key={note} className="note">
                        {note}
                      </p>
                    ))}
                  </div>
                )}
              </section>
              {benefitError && <p className="error-box">쿠폰 할인을 계산하지 못했어요. {benefitError}</p>}
              {error && <p className="error-box">{error}</p>}
              <button type="button" className="btn-primary" style={{ fontSize: 14, borderRadius: 28 }} disabled={selected.length === 0} onClick={openOliveYoung}>
                올리브영 장바구니에 담기 ({selected.length})
              </button>
              <p className="t-caption c-muted">가격은 오늘 기준이에요. 결제는 올리브영 앱에서 이어서 진행돼요.</p>
            </>
          )}
        </div>
      </div>
      <BottomNav active="profile" />
    </>
  );
}

function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} className={`checkbox${checked ? " checkbox--on" : ""}`} onClick={() => onChange(!checked)}>
      {checked && <img src={iconCheck} alt="" width={24} height={24} />}
    </button>
  );
}
