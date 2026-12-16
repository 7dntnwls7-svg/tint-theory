// Figma 01 홈(564:50763)
import logo from "../assets/figma/logo-mood-t.svg";
import iconChevron from "../assets/figma/icon-chevron.svg";
import iconArrowRight from "../assets/figma/icon-arrow-right.svg";
import moodCalm from "../assets/figma/logo-mood-calm.svg";
import moodWarm from "../assets/figma/logo-mood-warm.svg";
import moodDreamy from "../assets/figma/logo-mood-dreamy.svg";
import moodInsight from "../assets/figma/logo-mood-insight.svg";
import { useEffect, useState } from "react";
import { api, type NewArrivalItem, type NewArrivalsResponse, type Season } from "../api/client";
import { BottomNav } from "../components/BottomNav";
import { OnboardingSheet } from "../components/OnboardingSheet";
import { SeasonUnit } from "../components/SeasonUnit";
import { SEASON_ORDER, SEASONS, seasonOf } from "../data/seasons";
import { navigate } from "../lib/router";
import { useChosenTone, useLastDiagnosis, useOnboardingSeen } from "../lib/store";

const TICKER = "WINTER LIP FESTA  ·  톤별 립 최대 40%  ·  쿠폰 3종 받기  ·  올영 카드 즉시 10%  ·  스탬프 5개 = 립 샘플 키트  ·  ";

const MOODS = [
  // 설렘 전용 아이콘은 잉크(선택) 카드용 흰 몸통이라, 흰 카드에서는 같은 모양의 헤더 로고(잉크 몸통 + 베리 별)를 쓴다.
  { label: "설렘", logo },
  { label: "차분", logo: moodCalm },
  { label: "다정", logo: moodWarm },
  { label: "몽글", logo: moodDreamy },
];

const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
const NEW_ARRIVAL_COUNT = 6;

/** '2026-11-30' → '2026.11.30' */
const dotted = (iso: string) => iso.replaceAll("-", ".");

/** 직접 고른 톤 키워드(tone_tags)가 붙은 호수 수. 호수 색은 이름 키워드 추정이라 정렬 보조로만 쓴다. */
const toneMatches = (item: NewArrivalItem, tone: Season) => item.shades.filter((s) => s.tone_tags.includes(tone)).length;

/** 신상 썸네일: 상품 이미지(올리브영), 없거나 못 불러오면 내 톤에 가까운 호수 색. 누르면 판매처 링크를 새 탭으로 연다. */
function NewArrivalThumb({ item, tone }: { item: NewArrivalItem; tone: Season | null }) {
  const [broken, setBroken] = useState(false);
  const toneShade = tone ? item.shades.find((s) => s.tone_tags.includes(tone)) : undefined;
  const swatch = item.best_shade?.hex ?? toneShade?.hex ?? item.shades[0]?.hex ?? "#f3eee9";
  const label = `${item.brand} ${item.name}${item.external ? ` (외부 링크: ${item.seller_name})` : ""}`;
  return (
    <a href={item.url} target="_blank" rel="noopener noreferrer" className="stack-8 new-arrival" aria-label={label} title={label}>
      {item.image_url && !broken ? (
        <img src={item.image_url} alt="" className="thumb" referrerPolicy="no-referrer" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <span className="thumb" style={{ background: swatch }} aria-hidden />
      )}
      <span className="t-caption-m c-sub nowrap">{item.brand}</span>
      {item.external && <span className="t-micro c-muted nowrap">외부 링크 ↗</span>}
    </a>
  );
}

export function Home() {
  const [lastDiagnosis] = useLastDiagnosis();
  const [chosenTone] = useChosenTone();
  const [onboardingSeen, setOnboardingSeen] = useOnboardingSeen();
  // 진단 기록도, 직접 고른 톤도 없는 첫 방문에만 06 안내 시트를 띄운다.
  const showOnboarding = !lastDiagnosis && !chosenTone && !onboardingSeen;
  const insightSeason: Season | null = lastDiagnosis ? seasonOf(lastDiagnosis.response.result.tone_id) : chosenTone;
  const [arrivals, setArrivals] = useState<NewArrivalsResponse | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api
      .newArrivals(NEW_ARRIVAL_COUNT)
      .then(setArrivals)
      .catch(() => setFailed(true));
  }, []);
  // 서버가 Beauty ID로 정렬하지 못한 경우(진단 전)에만, 직접 고른 톤 키워드가 붙은 호수가 많은 상품을 앞으로 둔다.
  const sortTone: Season | null = !arrivals?.tone && !lastDiagnosis ? chosenTone : null;
  const rawItems = arrivals?.items ?? [];
  const items = sortTone ? [...rawItems].sort((a, b) => toneMatches(b, sortTone) - toneMatches(a, sortTone)) : rawItems;
  const month = arrivals ? MONTHS[Number(arrivals.window.to.slice(5, 7)) - 1] : "";

  return (
    <>
      <div className="screen screen--with-nav">
        <header className="topnav">
          <img src={logo} alt="" width={27} height={27} />
          <p className="topnav__title">tint theory</p>
          {/* Figma의 '스캔'·검색은 아직 동작이 없어, 누를 수 있어 보이지만 반응 없는 버튼이 되지 않게 빈 자리로 둔다. */}
          <span style={{ width: 27 }} aria-hidden />
        </header>
        <div className="marquee" aria-label={TICKER}>
          <div className="marquee__track t-caption-b">
            <span>{TICKER}</span>
            <span aria-hidden>{TICKER}</span>
          </div>
        </div>

        <div className="body stack-32" style={{ paddingTop: 20 }}>
          <section className="stack-12">
            <p className="t-eyebrow">NEW ARRIVALS{month && ` · ${month}`}</p>
            <h2 className="t-headline">
              내 톤에 꼭 맞는
              <br />
              이번 달 신상 립
            </h2>
            <p className="t-body c-sub">
              올리브영에 최근 한 달 새로 나온 립 {items.length || NEW_ARRIVAL_COUNT}종을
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
              {!lastDiagnosis && <span className="t-micro-b c-berry nowrap">퍼스널컬러가 없어요?</span>}
              <span className="t-subhead nowrap">1분 만에 내 톤 찾기</span>
              <span className="t-caption c-sub nowrap">질문 4개 · 가입 없이 · 사진은 선택</span>
            </span>
            <img src={iconChevron} alt="" className="icon-24" />
          </button>

          {!lastDiagnosis && (
            <button type="button" className="tone-known" onClick={() => navigate("/tone/select")}>
              {chosenTone ? (
                <>
                  <span className="t-small-b">{SEASONS[chosenTone].name} 기준으로 보는 중</span>
                  <span className="t-small-m c-berry">바꾸기 ›</span>
                </>
              ) : (
                <>
                  <span className="t-small-m c-sub">퍼스널컬러를 이미 알고 있어요</span>
                  <span className="t-small-b c-berry">톤 바로 고르기 ›</span>
                </>
              )}
            </button>
          )}

          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn-pill grow" onClick={() => navigate("/diagnosis")}>
              피부 · 체형 진단
            </button>
            <button type="button" className="btn-pill grow" onClick={() => navigate("/mood/start")}>
              오늘 기분으로 고르기
            </button>
          </div>

          {/* 고른 무드가 아직 없으므로 미리 켜진 칸 없이 둔다. 어느 칸이든 무드 홈으로 간다. */}
          <div className="mood-picker glass" style={{ marginTop: -8 }}>
            {MOODS.map((mood) => (
              <button type="button" key={mood.label} className="mood-card" onClick={() => navigate("/mood")}>
                <img src={mood.logo} alt="" width={52} height={52} />
                <span className="t-caption-b">{mood.label}</span>
              </button>
            ))}
          </div>

          {/* 예전에는 모든 사용자에게 같은 고정 문구(무드 기록 7일 + 여름 쿨)를 보여 줬다. 실제 근거가 있을 때만 그 근거로 쓴다. */}
          {insightSeason && (
            <div className="ai-insight glass">
              <img src={moodInsight} alt="" width={41} height={41} />
              <div className="stack-8">
                <p className="t-small-b">
                  {SEASONS[insightSeason].name}엔 {SEASONS[insightSeason].palette} 계열이 잘 어울려요
                </p>
                <p className="t-micro c-sub">근거 · {lastDiagnosis ? "내 셀프 진단 결과" : "직접 고른 톤(진단 아님)"}</p>
              </div>
            </div>
          )}

          <section className="stack-12">
            <div className="row-between">
              <h3 className="t-title-s">이번 달 신상</h3>
              <span className="t-small-m c-muted">{arrivals ? `${items.length}개` : ""}</span>
            </div>
            {arrivals?.tone && <p className="t-caption c-sub">{arrivals.tone.label}에 가까운 순서예요</p>}
            {sortTone && (
              <p className="t-caption c-sub">{SEASONS[sortTone].name} 키워드가 붙은 호수가 있는 상품부터 보여 드려요</p>
            )}
            {failed ? (
              <p className="t-caption c-sub">신상 정보를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>
            ) : (
              <div className="thumbs" aria-busy={!arrivals}>
                {arrivals
                  ? items.map((item) => <NewArrivalThumb key={item.id} item={item} tone={sortTone} />)
                  : Array.from({ length: NEW_ARRIVAL_COUNT }, (_, i) => <span key={i} className="thumb" aria-hidden />)}
              </div>
            )}
          </section>

          <section className="stack-12">
            <div className="row-between">
              <h3 className="t-title-s">퍼스널컬러로 고르기</h3>
              <span className="t-small-m c-muted">4가지 톤</span>
            </div>
            <div className="stack-12">
              {SEASON_ORDER.map((season) => {
                const info = SEASONS[season];
                // Figma ToneRow는 계절 결과 화면으로 간다. 웹 결과는 실제 답이 있어야 하므로 진단이 있으면 내 결과,
                // 없으면 그 톤을 미리 고른 직접 선택(07)으로 보낸다. 톤을 모르면 그 화면에서 진단으로 갈 수 있다.
                return (
                  <button
                    type="button"
                    key={season}
                    className="tone-row glass"
                    onClick={() => navigate(lastDiagnosis ? "/result" : `/tone/select?season=${season}`)}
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
              올리브영 립 카테고리에서 {dotted(arrivals.window.from)} ~ {dotted(arrivals.window.to).slice(5)}에 판매를 시작한 상품 기준이에요. 가격은{" "}
              {dotted(arrivals.window.to).slice(5)} 할인 적용가예요. 호수 색은 이름으로 추정한 값이고, 올리브영 외 판매처는 외부 링크로 열려요.
            </p>
          )}
        </div>
      </div>
      <BottomNav active="home" />
      {showOnboarding && (
        <OnboardingSheet
          onKnow={() => {
            setOnboardingSeen(true);
            navigate("/tone/select");
          }}
          onUnknown={() => {
            setOnboardingSeen(true);
            navigate("/diagnosis/self/1");
          }}
          onClose={() => setOnboardingSeen(true)}
        />
      )}
    </>
  );
}
