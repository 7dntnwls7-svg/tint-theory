// Figma ⑥ E-4 홀리데이 쿠폰팩(730:38288) · E-5 받기 완료(730:38382).
// 제휴가 없어 쿠폰은 예시 정책이다. 받으면 기기에만 표시해 두고 서버로 보내지 않는다.
import { useEffect, useState } from "react";
import antlers from "../assets/figma/holiday-antlers.svg";
import couponNotch from "../assets/figma/holiday-coupon-notch.svg";
import divider from "../assets/figma/holiday-divider.svg";
import download from "../assets/figma/holiday-download.svg";
import lightA from "../assets/figma/holiday-light-a.svg";
import lightB from "../assets/figma/holiday-light-b.svg";
import lightC from "../assets/figma/holiday-light-c.svg";
import lightD from "../assets/figma/holiday-light-d.svg";
import redNose from "../assets/figma/holiday-red-nose.svg";
import santaHat from "../assets/figma/holiday-santa-hat.svg";
import { Buddy } from "../components/Buddy";
import { NavBar } from "../components/NavBar";
import { SEASON_ORDER } from "../data/seasons";
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useHolidayCoupons } from "../lib/store";

const TOAST_MS = 2600;

/** Hero 배경 마름모: 세 줄(위 -79.5 · 가운데 0.5 · 아래 80.5), 100px 간격. 가운데 줄은 50px 밀려 있다. */
const DIAMONDS = [
  ...[0, 100, 200, 300, 400].map((left) => ({ left, top: -79.5 })),
  ...[50, 150, 250, 350, 450].map((left) => ({ left, top: 0.5 })),
  ...[0, 100, 200, 300, 400].map((left) => ({ left, top: 80.5 })),
];
/** Stage 윗줄 전구 14개(번갈아 높이·색이 다름)와 양옆 전구 9쌍 */
const TOP_LIGHTS = Array.from({ length: 14 }, (_, i) => ({ left: 14 + i * 25.5, top: i % 2 ? 19 : 14, src: i % 2 ? lightB : lightA }));
const SIDE_LIGHTS = Array.from({ length: 9 }, (_, i) => ({ top: 44 + i * 30, src: i % 2 ? lightD : lightC }));

export function Holiday() {
  const [claimed, setClaimed] = useHolidayCoupons();
  const [toast, setToast] = useState(false);
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(false), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const claim = () => {
    if (claimed) return;
    setClaimed(true);
    setToast(true);
  };

  return (
    <div className="screen holiday">
      {/* Figma 뒤로는 MY 뷰티로 가지만, 홈 팝업에서 들어오므로 홈으로 돌아간다. */}
      <NavBar title={tx("tint theory 홀리데이", "tint theory Holiday")} onBack={() => navigate("/")} />
      <div className="holiday__tabs" aria-hidden>
        <span className="holiday__tab holiday__tab--on">{tx("쿠폰팩 받기", "Coupon pack")}</span>
        <span className="holiday__tab">{tx("톤별 기획전", "By tone")}</span>
        <span className="holiday__tab">{tx("30% 쿠폰", "30% coupon")}</span>
        <span className="holiday__tab">{tx("실시간 랭킹", "Live ranking")}</span>
      </div>

      <section className="holiday__hero">
        <div className="holiday__hero-inner">
        {DIAMONDS.map((d) => (
          <span key={`${d.left}-${d.top}`} className="holiday__diamond" style={{ left: d.left + 14.5, top: d.top + 14.5 }} aria-hidden />
        ))}
        <p className="holiday__hero-sub">{tx("산타 버디가 선물 드려요", "A gift from Santa Buddy")}</p>
        <h2 className="holiday__hero-title">{tx("홀리데이 쿠폰팩", "Holiday Coupon Pack")}</h2>
        <div className="holiday__stage">
          {TOP_LIGHTS.map((l) => (
            <img key={l.left} src={l.src} alt="" className="hp-abs" style={{ left: l.left, top: l.top }} width={7} height={7} />
          ))}
          {SIDE_LIGHTS.map((l) => (
            <span key={l.top} aria-hidden>
              <img src={l.src} alt="" className="hp-abs" style={{ left: 8, top: l.top }} width={6} height={6} />
              <img src={l.src} alt="" className="hp-abs" style={{ left: 355, top: l.top }} width={6} height={6} />
            </span>
          ))}
          <Buddy season="winter" size={54} className="hp-abs holiday__santa" />
          <img src={santaHat} alt="" className="hp-abs" style={{ left: 118, top: 12 }} width={52} height={42} />
          <Buddy season="autumn" size={54} className="hp-abs holiday__rudolph" />
          <img src={antlers} alt="" className="hp-abs" style={{ left: 196, top: 16 }} width={54} height={28} />
          <img src={redNose} alt="" className="hp-abs" style={{ left: 240, top: 70 }} width={12} height={12} />

          <div className="holiday__coupon">
            <img src={couponNotch} alt="" className="hp-abs" style={{ left: -14, top: 71 }} width={28} height={28} />
            <img src={couponNotch} alt="" className="hp-abs" style={{ left: 308, top: 71 }} width={28} height={28} />
            <span className="holiday__coupon-label">COUPON</span>
            <span className="holiday__coupon-value">~20%</span>
            <img src={divider} alt="" className="hp-abs" style={{ left: 236, top: 20 }} width={2} height={130} />
            <img src={download} alt="" className="hp-abs" style={{ left: 261, top: 67 }} width={36} height={36} />
            {claimed && <span className="holiday__stamp">{tx("발급 완료", "Issued")}</span>}
          </div>

          <button
            type="button"
            className={`holiday__claim${claimed ? " holiday__claim--done" : ""}`}
            onClick={claim}
            aria-disabled={claimed}
          >
            {claimed ? tx("받기 완료 ✓", "Received ✓") : tx("쿠폰 한 번에 받기", "Get all coupons")}
          </button>
        </div>
        <button type="button" className="holiday__notice-toggle" aria-expanded={notice} onClick={() => setNotice((v) => !v)}>
          {tx("쿠폰 유의사항 보기 ›", "Coupon terms ›")}
        </button>
        </div>
      </section>
      {notice && (
        <p className="holiday__notice">
          {tx(
            "제휴 가정의 예시 쿠폰이에요. 받은 쿠폰은 이 기기에만 표시되고 실제 결제에는 쓰이지 않아요.",
            "These are sample coupons under an assumed partnership. They’re shown only on this device and can’t be used for real payments.",
          )}
        </p>
      )}

      <section className="holiday__deals">
        <div>
          <p className="holiday__deals-sub">{tx("특별한 혜택과 함께하는 연말 쇼핑", "Year-end shopping with special perks")}</p>
          <p className="holiday__deals-title">{tx("홀리데이 특가", "Holiday Deals")}</p>
        </div>
        <span className="holiday__deals-buddies" aria-hidden>
          {SEASON_ORDER.map((s) => (
            <Buddy key={s} season={s} size={26} />
          ))}
        </span>
      </section>

      <div className="holiday__cta">
        {claimed ? (
          <button type="button" className="holiday__cta-button" onClick={() => navigate("/my")}>
            {tx("내 쿠폰함 보기", "View my coupons")}
          </button>
        ) : (
          <button type="button" className="holiday__cta-button" onClick={claim}>
            {tx("전 상품 쿠폰팩 받기", "Get the coupon pack")}
          </button>
        )}
      </div>

      <p className="holiday__toast" role="status" aria-live="polite">
        {toast && <span>{tx("쿠폰 3장이 내 쿠폰함에 들어갔어요", "3 coupons were added to My coupons")}</span>}
      </p>
    </div>
  );
}
