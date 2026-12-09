// Figma 01 홈(564:50763)
import logo from "../assets/figma/logo-mood-t.svg";
import iconSearch from "../assets/figma/icon-search.svg";
import iconChevron from "../assets/figma/icon-chevron.svg";
import iconArrowRight from "../assets/figma/icon-arrow-right.svg";
import moodExcited from "../assets/figma/logo-mood-excited.svg";
import moodCalm from "../assets/figma/logo-mood-calm.svg";
import moodWarm from "../assets/figma/logo-mood-warm.svg";
import moodDreamy from "../assets/figma/logo-mood-dreamy.svg";
import moodInsight from "../assets/figma/logo-mood-insight.svg";
import product1 from "../assets/figma/home-product-1.png";
import product2 from "../assets/figma/home-product-2.png";
import product3 from "../assets/figma/home-product-3.png";
import product4 from "../assets/figma/home-product-4.png";
import product5 from "../assets/figma/home-product-5.png";
import product6 from "../assets/figma/home-product-6.png";
import { BottomNav } from "../components/BottomNav";
import { SeasonUnit } from "../components/SeasonUnit";
import { SEASON_ORDER, SEASONS } from "../data/seasons";
import { navigate } from "../lib/router";

const TICKER = "WINTER LIP FESTA  ·  톤별 립 최대 40%  ·  쿠폰 3종 받기  ·  올영 카드 즉시 10%  ·  스탬프 5개 = 립 샘플 키트  ·  ";

const MOODS = [
  { label: "설렘", logo: moodExcited },
  { label: "차분", logo: moodCalm },
  { label: "다정", logo: moodWarm },
  { label: "몽글", logo: moodDreamy },
];

const NEW_ARRIVALS = [
  { brand: "웨이크메이크", image: product1 },
  { brand: "딘토", image: product2 },
  { brand: "롬앤", image: product3 },
  { brand: "맥(MAC)", image: product4 },
  { brand: "오아드", image: product5 },
  { brand: "정샘물", image: product6 },
];

export function Home() {
  return (
    <>
      <div className="screen screen--with-nav">
        <header className="topnav">
          <img src={logo} alt="" width={27} height={27} />
          <p className="topnav__title">tint theory</p>
          <span className="topnav__scan">스캔</span>
          <img src={iconSearch} alt="" className="icon-24" />
        </header>
        <div className="marquee" aria-label={TICKER}>
          <div className="marquee__track t-caption-b">
            <span>{TICKER}</span>
            <span aria-hidden>{TICKER}</span>
          </div>
        </div>

        <div className="body stack-32" style={{ paddingTop: 20 }}>
          <section className="stack-12">
            <p className="t-eyebrow">NEW ARRIVALS · NOVEMBER</p>
            <h2 className="t-headline">
              내 톤에 꼭 맞는
              <br />
              이번 달 신상 립
            </h2>
            <p className="t-body c-sub">
              올리브영에 최근 한 달 새로 나온 립 6종을
              <br />
              퍼스널컬러별로 골라드려요.
            </p>
          </section>

          <button type="button" className="card quick-diagnosis" onClick={() => navigate("/diagnosis/self/1")}>
            <span className="quick-diagnosis__units">
              {SEASON_ORDER.map((s) => (
                <SeasonUnit key={s} season={s} size={20} />
              ))}
            </span>
            <span className="grow stack-4">
              <span className="t-subhead nowrap">1분 만에 내 톤 찾기</span>
              <span className="t-caption c-sub nowrap">질문 4개 · 가입 없이 · 사진은 선택</span>
            </span>
            <img src={iconChevron} alt="" className="icon-24" />
          </button>

          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn-pill grow" onClick={() => navigate("/diagnosis")}>
              피부 · 체형 진단
            </button>
            <button type="button" className="btn-pill grow" onClick={() => navigate("/mood/start")}>
              오늘 기분으로 고르기
            </button>
          </div>

          <div className="mood-picker glass" style={{ marginTop: -8 }}>
            {MOODS.map((mood, i) => (
              <button type="button" key={mood.label} className={`mood-card${i === 0 ? " mood-card--on" : ""}`} onClick={() => navigate("/mood")}>
                <img src={mood.logo} alt="" width={52} height={52} />
                <span className="t-caption-b">{mood.label}</span>
              </button>
            ))}
          </div>

          <div className="ai-insight glass">
            <img src={moodInsight} alt="" width={41} height={41} />
            <div className="stack-8">
              <p className="t-small-b">설렘 무드엔 맑은 로즈 계열이 잘 어울려요</p>
              <p className="t-micro c-sub">AI 근거 · 무드 기록 7일 + 여름 쿨 진단 결과</p>
            </div>
          </div>

          <section className="stack-12">
            <div className="row-between">
              <h3 className="t-title-s">이번 달 신상</h3>
              <span className="t-small-m c-muted">6개</span>
            </div>
            <div className="thumbs">
              {NEW_ARRIVALS.map((item) => (
                <div key={item.brand} className="stack-8">
                  <img src={item.image} alt={item.brand} className="thumb" />
                  <span className="t-caption-m c-sub nowrap">{item.brand}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="stack-12">
            <div className="row-between">
              <h3 className="t-title-s">퍼스널컬러로 고르기</h3>
              <span className="t-small-m c-muted">4가지 톤</span>
            </div>
            <div className="stack-12">
              {SEASON_ORDER.map((season) => {
                const info = SEASONS[season];
                return (
                  <div key={season} className="tone-row glass">
                    <SeasonUnit season={season} size={52} />
                    <div className="grow stack-4">
                      <span className="t-eyebrow">{info.eyebrow}</span>
                      <span className="t-subhead">{info.name}</span>
                      <span className="t-caption c-sub">{info.palette}</span>
                    </div>
                    <img src={iconArrowRight} alt="" className="icon-20" />
                  </div>
                );
              })}
            </div>
          </section>

          <p className="note">
            올리브영 립스틱 카테고리에서 2026.10.30 ~ 11.30에 판매를 시작한 상품 기준이에요. 가격은 11.30 할인 적용가예요.
          </p>
        </div>
      </div>
      <BottomNav active="home" />
    </>
  );
}
