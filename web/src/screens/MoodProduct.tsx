// Figma MOOD PICK P 상품 상세(730:36750 외). R에서 받은 추천 항목(상품·쉐이드·이유)을 그대로 보여 준다.
// 상품 사진은 API가 주소를 줄 때만 쓰고, 없으면 쉐이드 색(hex)으로 이미지 자리를 채운다(장바구니와 같은 방식).
// Figma의 '오늘의 무드 매칭 92%' 배지는 0~1 매칭값이 있을 때만 쓰는데, API score가 0~100 종합 점수라 넣지 않았다.
// 찜: P 프레임에는 없고 Figma 'Save / Heart'(564:58708, 추천 상품 찜)를 추천 상품 시트처럼 가격 줄 오른쪽에 둔다.
// 찜은 기기에만 저장하고, 찜할 때 POST /recommendations/{id}/feedback(like)로 추천 가중치에 반영한다.
import { useState } from "react";
import iconHeart from "../assets/figma/icon-heart.svg";
import iconHeartOn from "../assets/figma/icon-heart-on.svg";
import { api } from "../api/client";
import { MoodTexture, Pending, ProductImage } from "../components/Mood";
import { NavBar } from "../components/NavBar";
import { BANDS, TEXTURES, levelInfo } from "../data/mood";
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { oliveYoungPurchaseUrl } from "../lib/purchase";
import { useCart, useMoodDraft, useWishlist } from "../lib/store";
import { won } from "./Cart";
import { hasEstimatedColor } from "./MoodResult";

/** 서버 finish 값(규칙 기반 추정) 표시 */
const finishLabel = (finish: string): string | undefined =>
  ({ matte: tx("매트", "matte"), glossy: tx("글로시", "glossy"), sheer: tx("시어", "sheer"), satin: tx("새틴", "satin") } as Record<string, string>)[finish];
const QUANTITY_MAX = 99;

export function MoodProduct({ index }: { index: number }) {
  const [draft, setDraft] = useMoodDraft();
  const { setItems } = useCart();
  const wishlist = useWishlist();
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const item = draft.log && draft.rec?.logId === draft.log.id ? draft.rec.items[index] : undefined;

  if (!item) {
    return (
      <div className="screen mood-screen">
        <NavBar title={tx("상품 상세", "Product")} onBack={() => navigate("/mood/result")} />
        <div className="body mood-body stack-16">
          <p className="mood-sub">{tx("상품 정보를 찾지 못했어요. 무드 추천에서 다시 골라 주세요.", "Couldn’t find this product. Please pick again from your mood picks.")}</p>
          <button type="button" className="btn-mood" onClick={() => navigate("/mood/result")}>
            {tx("무드 추천 보기", "View mood picks")}
          </button>
        </div>
      </div>
    );
  }

  const { product, shade } = item;
  const band = BANDS[levelInfo(draft.log?.level ?? draft.level).band];
  const texture = TEXTURES[band.texture];
  const finish = shade.finish ? finishLabel(shade.finish) : undefined;
  const recommendationId = draft.rec?.id;
  const saved = wishlist.items.some((it) => it.shade.id === shade.id);

  const toggleWish = async () => {
    setError(null);
    if (saved) {
      wishlist.setItems((prev) => prev.filter((it) => it.shade.id !== shade.id));
      return;
    }
    if (!recommendationId) return;
    wishlist.setItems((prev) => [...prev, { product, shade, quantity: 1, selected: true, recommendationId }]);
    try {
      await api.feedback(recommendationId, shade.id, "like");
    } catch (e) {
      setError(tx(`찜은 저장했지만 추천에 반영하지 못했어요. ${(e as Error).message}`, `Saved to favorites, but couldn’t update your picks. ${(e as Error).message}`));
    }
  };

  const add = () => {
    setItems((prev) =>
      prev.some((it) => it.shade.id === shade.id)
        ? prev.map((it) => (it.shade.id === shade.id ? { ...it, quantity: Math.min(QUANTITY_MAX, it.quantity + quantity), selected: true } : it))
        : [...prev, { product, shade, quantity, selected: true }],
    );
    setDraft((prev) => ({ ...prev, added: quantity }));
    navigate("/mood/added");
  };

  return (
    <div className="screen mood-screen">
      <NavBar title={tx("상품 상세", "Product")} onBack={() => navigate("/mood/result")} right={<Pending className="mood-nav-link">{tx("공유", "Share")}</Pending>} />
      <div className="body mood-body mood-result">
        <ProductImage className="mood-hero" product={product} shade={shade} label />

        <div className="stack-4">
          <p className="mood-eyebrow-s" style={{ letterSpacing: 0.48 }}>
            LIP · {product.brand}
          </p>
          <h2 className="mood-product-title">{product.name}</h2>
          <div className="row-between" style={{ gap: 8 }}>
            <p className="row" style={{ gap: 6, alignItems: "baseline" }}>
              {product.discount_pct ? <span className="mood-price c-rose">{product.discount_pct}%</span> : null}
              <span className="mood-price">
                {product.sale_price != null ? won(product.sale_price) : tx("가격 정보 없음", "Price unavailable")}
                {product.price_is_starting ? "~" : ""}
              </span>
            </p>
            {(saved || recommendationId) && (
              <button type="button" className={`save-heart${saved ? " save-heart--on" : ""}`} aria-pressed={saved} onClick={toggleWish}>
                <img src={saved ? iconHeartOn : iconHeart} alt="" width={16} height={16} />
                {saved ? tx("찜했어요", "Saved") : tx("찜하기", "Save")}
              </button>
            )}
          </div>
        </div>

        <section className="stack-12" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 8 }}>
            <h3 className="mood-section-title">{tx("제형 미리보기", "Texture preview")}</h3>
            <Pending className="mood-pill">{tx("▶ 제형 영상", "▶ Texture video")}</Pending>
          </div>
          <div className="texture-media" style={{ height: 220 }}>
            <MoodTexture kind={band.texture} size={354} />
            <span className="texture-media__label">TEXTURE · {texture.name}</span>
          </div>
          <p className="mood-sub">
            {texture.name} · {tx("오늘 무드 텍스처 예시예요 · 실제 상품 제형과 다를 수 있어요", "A sample texture for today’s mood · may differ from the actual product")}
            {finish ? tx(` · 이 쉐이드는 ${finish} 제형으로 추정돼요(이름 기반 추정치)`, ` · This shade is estimated to be ${finish} (based on its name)`) : ""}
          </p>
        </section>

        <section className="mood-insight glass-mood">
          <h3 className="mood-card-title">{tx("왜 추천했나요?", "Why this pick?")}</h3>
          {item.reasons.map((reason) => (
            <p key={reason} className="mood-reason">
              <span className="mood-reason__dot" aria-hidden />
              {reason}
            </p>
          ))}
        </section>

        <section className="stack-12" style={{ gap: 10 }}>
          <p className="row" style={{ gap: 8, alignItems: "baseline" }}>
            <span className="mood-card-title">{tx("컬러", "Color")}</span>
            <span className="mood-caption-13">{shade.name} {tx("선택됨", "selected")}</span>
          </p>
          <span className="mood-shade" style={{ background: shade.hex }} aria-hidden />
          {hasEstimatedColor([item]) && <p className="mood-micro">{tx("쉐이드 색은 실측이 아닌 이름 키워드 추정치예요.", "Shade color is estimated from its name, not measured.")}</p>}
        </section>

        <div className="row-between">
          <span className="mood-card-title">{tx("수량", "Quantity")}</span>
          <div className="mood-stepper glass-mood">
            <button type="button" aria-label={tx("수량 줄이기", "Decrease quantity")} disabled={quantity <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
              −
            </button>
            <span>{quantity}</span>
            <button type="button" aria-label={tx("수량 늘리기", "Increase quantity")} className="c-rose" onClick={() => setQuantity((q) => Math.min(QUANTITY_MAX, q + 1))}>
              +
            </button>
          </div>
        </div>

        {error && <p className="error-box">{error}</p>}
        <button type="button" className="btn-mood" onClick={add}>
          {tx("장바구니 담기", "Add to cart")}
        </button>
        <a className="btn-mood btn-mood--glass glass-mood" href={oliveYoungPurchaseUrl(product)} target="_blank" rel="noopener noreferrer">
          {product.purchase_link_kind === "product" ? tx("올리브영 상품 보기", "View on Olive Young") : tx("올리브영에서 검색하기", "Search on Olive Young")}
        </a>
      </div>
    </div>
  );
}
