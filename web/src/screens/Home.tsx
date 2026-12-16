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
import { useEffect, useRef, useState } from "react";
import { api, type NewArrivalItem, type NewArrivalsResponse } from "../api/client";
import { BottomNav } from "../components/BottomNav";
import { SeasonUnit } from "../components/SeasonUnit";
import { SEASON_ORDER, SEASONS } from "../data/seasons";
import { tx, useLang, type Lang } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useLastDiagnosis } from "../lib/store";

const ticker = () =>
  tx(
    "WINTER LIP FESTA  ·  톤별 립 최대 40%  ·  쿠폰 3종 받기  ·  올영 카드 즉시 10%  ·  스탬프 5개 = 립 샘플 키트  ·  ",
    "WINTER LIP FESTA  ·  Up to 40% off lips by tone  ·  Get 3 coupons  ·  10% off with Olive Young card  ·  5 stamps = lip sample kit  ·  ",
  );

const MOODS = [
  { get label() { return tx("설렘", "Excited"); }, logo: moodExcited },
  { get label() { return tx("차분", "Calm"); }, logo: moodCalm },
  { get label() { return tx("다정", "Warm"); }, logo: moodWarm },
  { get label() { return tx("몽글", "Dreamy"); }, logo: moodDreamy },
];

const LANGS: { code: Lang; name: string }[] = [
  { code: "ko", name: "한국어" },
  { code: "en", name: "English" },
];

// 언어를 바꾸면 화면이 다시 마운트되므로, 새 화면에서 언어 버튼으로 포커스를 돌려주기 위한 표시
let focusLangButton = false;

/** 상단 'KO/EN' 아이콘. 누르면 EN·KO 버튼이 펼쳐지고, 고른 언어는 기기에 저장된다. Esc·바깥을 누르면 닫힌다. */
function LangSwitch() {
  const [lang, setLang] = useLang();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focusLangButton) {
      focusLangButton = false;
      button.current?.focus();
    }
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  return (
    <div className="lang-switch" ref={root}>
      <button
        ref={button}
        type="button"
        className="lang-switch__current"
        aria-expanded={open}
        aria-controls="lang-switch-menu"
        aria-label={tx("언어 변경 (현재 한국어)", "Change language (current: English)")}
        onClick={() => setOpen((v) => !v)}
      >
        {lang.toUpperCase()}
      </button>
      {open && (
        <div id="lang-switch-menu" className="lang-switch__menu" role="group" aria-label={tx("언어", "Language")}>
          {LANGS.map(({ code, name }) => (
            <button
              key={code}
              type="button"
              lang={code}
              className={`lang-switch__option${code === lang ? " lang-switch__option--on" : ""}`}
              aria-pressed={code === lang}
              onClick={() => {
                setOpen(false);
                focusLangButton = code !== lang;
                setLang(code);
              }}
            >
              <b>{code.toUpperCase()}</b>
              <span>{name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
const NEW_ARRIVAL_COUNT = 6;

/** '2026-11-30' → '2026.11.30' */
const dotted = (iso: string) => iso.replaceAll("-", ".");

/** 신상 썸네일: 상품 이미지(올리브영), 없거나 못 불러오면 내 톤에 가까운 호수 색. 누르면 판매처 링크를 새 탭으로 연다. */
function NewArrivalThumb({ item }: { item: NewArrivalItem }) {
  const [broken, setBroken] = useState(false);
  const swatch = item.best_shade?.hex ?? item.shades[0]?.hex ?? "#f3eee9";
  const label = `${item.brand} ${item.name}${item.external ? tx(` (외부 링크: ${item.seller_name})`, ` (external link: ${item.seller_name})`) : ""}`;
  return (
    <a href={item.url} target="_blank" rel="noopener noreferrer" className="stack-8 new-arrival" aria-label={label} title={label}>
      {item.image_url && !broken ? (
        <img src={item.image_url} alt="" className="thumb" referrerPolicy="no-referrer" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <span className="thumb" style={{ background: swatch }} aria-hidden />
      )}
      <span className="t-caption-m c-sub nowrap">{item.brand}</span>
      {item.external && <span className="t-micro c-muted nowrap">{tx("외부 링크 ↗", "External ↗")}</span>}
    </a>
  );
}

export function Home() {
  const [lastDiagnosis] = useLastDiagnosis();
  const [arrivals, setArrivals] = useState<NewArrivalsResponse | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api
      .newArrivals(NEW_ARRIVAL_COUNT)
      .then(setArrivals)
      .catch(() => setFailed(true));
  }, []);
  const items = arrivals?.items ?? [];
  const month = arrivals ? MONTHS[Number(arrivals.window.to.slice(5, 7)) - 1] : "";

  return (
    <>
      <div className="screen screen--with-nav">
        <header className="topnav">
          <img src={logo} alt="" width={27} height={27} />
          <p className="topnav__title">tint theory</p>
          <span className="topnav__scan">{tx("스캔", "Scan")}</span>
          <LangSwitch />
          <button type="button" className="topnav__search" aria-label={tx("신상 립 검색", "Search new lips")} onClick={() => navigate("/search")}>
            <img src={iconSearch} alt="" className="icon-24" />
          </button>
        </header>
        <div className="marquee" aria-label={ticker()}>
          <div className="marquee__track t-caption-b">
            <span>{ticker()}</span>
            <span aria-hidden>{ticker()}</span>
          </div>
        </div>

        <div className="body stack-32" style={{ paddingTop: 20 }}>
          <section className="stack-12">
            <p className="t-eyebrow">NEW ARRIVALS{month && ` · ${month}`}</p>
            <h2 className="t-headline">
              {tx("내 톤에 꼭 맞는", "This month’s new lips")}
              <br />
              {tx("이번 달 신상 립", "made for your tone")}
            </h2>
            <p className="t-body c-sub">
              {tx(
                `올리브영에 최근 한 달 새로 나온 립 ${items.length || NEW_ARRIVAL_COUNT}종을`,
                `${items.length || NEW_ARRIVAL_COUNT} lips launched at Olive Young this month,`,
              )}
              <br />
              {tx("퍼스널컬러별로 골라드려요.", "picked for your personal color.")}
            </p>
          </section>

          <button type="button" className="card quick-diagnosis" onClick={() => navigate("/diagnosis/self/1")}>
            <span className="quick-diagnosis__units">
              {SEASON_ORDER.map((s) => (
                <SeasonUnit key={s} season={s} size={20} />
              ))}
            </span>
            <span className="grow stack-4">
              <span className="t-subhead nowrap">{tx("1분 만에 내 톤 찾기", "Find my tone in 1 min")}</span>
              <span className="t-caption c-sub nowrap">{tx("질문 4개 · 가입 없이 · 사진은 선택", "4 questions · no sign-up · photo optional")}</span>
            </span>
            <img src={iconChevron} alt="" className="icon-24" />
          </button>

          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn-pill grow" onClick={() => navigate("/diagnosis")}>
              {tx("피부 · 체형 진단", "Skin · Body test")}
            </button>
            <button type="button" className="btn-pill grow" onClick={() => navigate("/mood/start")}>
              {tx("오늘 기분으로 고르기", "Pick by today’s mood")}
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
              <p className="t-small-b">{tx("설렘 무드엔 맑은 로즈 계열이 잘 어울려요", "Clear rose shades suit an excited mood")}</p>
              <p className="t-micro c-sub">{tx("AI 근거 · 무드 기록 7일 + 여름 쿨 진단 결과", "AI basis · 7-day mood log + Summer Cool result")}</p>
            </div>
          </div>

          <section className="stack-12">
            <div className="row-between">
              <h3 className="t-title-s">{tx("이번 달 신상", "New this month")}</h3>
              <span className="t-small-m c-muted">{arrivals ? tx(`${items.length}개`, `${items.length} items`) : ""}</span>
            </div>
            {arrivals?.tone && <p className="t-caption c-sub">{tx(`${arrivals.tone.label}에 가까운 순서예요`, `Sorted by closeness to ${arrivals.tone.label}`)}</p>}
            {failed ? (
              <p className="t-caption c-sub">{tx("신상 정보를 불러오지 못했어요. 잠시 후 다시 열어 주세요.", "Couldn’t load new arrivals. Please try again shortly.")}</p>
            ) : (
              <div className="thumbs" aria-busy={!arrivals}>
                {arrivals
                  ? items.map((item) => <NewArrivalThumb key={item.id} item={item} />)
                  : Array.from({ length: NEW_ARRIVAL_COUNT }, (_, i) => <span key={i} className="thumb" aria-hidden />)}
              </div>
            )}
          </section>

          <section className="stack-12">
            <div className="row-between">
              <h3 className="t-title-s">{tx("퍼스널컬러로 고르기", "Shop by personal color")}</h3>
              <span className="t-small-m c-muted">{tx("4가지 톤", "4 tones")}</span>
            </div>
            <div className="stack-12">
              {SEASON_ORDER.map((season) => {
                const info = SEASONS[season];
                // Figma ToneRow는 계절 결과 화면으로 간다. 웹 결과는 실제 답이 있어야 하므로 진단이 있으면 내 결과, 없으면 질문 1번으로 보낸다.
                return (
                  <button
                    type="button"
                    key={season}
                    className="tone-row glass"
                    onClick={() => navigate(lastDiagnosis ? "/result" : "/diagnosis/self/1")}
                  >
                    <SeasonUnit season={season} size={52} />
                    <div className="grow stack-4">
                      <span className="t-eyebrow">{info.eyebrow}</span>
                      <span className="t-subhead">{info.name}</span>
                      <span className="t-caption c-sub">{info.palette}</span>
                    </div>
                    <img src={iconArrowRight} alt="" className="icon-20" />
                  </button>
                );
              })}
            </div>
          </section>

          {arrivals && (
            <p className="note">
              {tx(
                `올리브영 립 카테고리에서 ${dotted(arrivals.window.from)} ~ ${dotted(arrivals.window.to).slice(5)}에 판매를 시작한 상품 기준이에요. 가격은 ${dotted(arrivals.window.to).slice(5)} 할인 적용가예요. 호수 색은 이름으로 추정한 값이고, 올리브영 외 판매처는 외부 링크로 열려요.`,
                `Based on products launched in Olive Young’s lip category from ${dotted(arrivals.window.from)} to ${dotted(arrivals.window.to).slice(5)}. Prices are sale prices as of ${dotted(arrivals.window.to).slice(5)}. Shade colors are estimated from their names, and sellers other than Olive Young open as external links.`,
              )}
            </p>
          )}
        </div>
      </div>
      <BottomNav active="home" />
    </>
  );
}
