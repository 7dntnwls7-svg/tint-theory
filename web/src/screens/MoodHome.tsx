// Figma MOOD PICK MH 홈(730:37341). 기록 시작 → M0, 기록 보기 → H.
// '제형으로 고르기' 카드는 MT 제형 라이브러리(미구현)로 이어지므로 준비 중으로 둔다.
// '무드 루틴 베스트'는 무드별 구매 집계 데이터가 없어 빈 상태로 둔다.
import { useEffect, useState } from "react";
import { api, type MoodLogItem } from "../api/client";
import heroGel from "../assets/figma/mood-hero-gel.svg";
import { MoodTexture, WeekDots } from "../components/Mood";
import { TEXTURE_ORDER, TEXTURES } from "../data/mood";
import { navigate } from "../lib/router";

export function MoodHome() {
  const [logs, setLogs] = useState<MoodLogItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .moodLogs(30)
      .then((r) => active && setLogs(r.items))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="screen mood-screen" style={{ paddingTop: 0 }}>
      <header className="row-between mood-topbar">
        <h1 className="mood-brand">MOOD PICK</h1>
        <button type="button" className="mood-topbar__link" onClick={() => navigate("/mood/history")}>
          무드 기록
        </button>
      </header>

      <section className="mood-hero-home">
        <img className="mood-hero-home__art" src={heroGel} alt="" aria-hidden />
        <span className="mood-hero-home__fade" aria-hidden />
        <p className="mood-hero-home__eyebrow">TODAY’S MOOD TEXTURE</p>
        <h2 className="mood-hero-home__title">
          오늘 기분에 닿는
          <br />
          텍스처를 골라요
        </h2>
        <p className="mood-hero-home__sub">
          기분을 기록하면 컬러 · 제형 · 향까지
          <br />
          그날의 무드에 맞춰 골라드려요
        </p>
        <button type="button" className="mood-hero-home__cta" onClick={() => navigate("/mood/start")}>
          지금 기분 기록하기
        </button>
      </section>

      <div className="mood-home-body">
        <section className="stack-12">
          <div className="row-between mood-pad">
            <h3 className="mood-home-title">제형으로 고르기</h3>
            <span className="mood-caption-13">밀어서 보기 →</span>
          </div>
          <div className="mood-carousel">
            {TEXTURE_ORDER.map((kind) => (
              <div key={kind} className="mood-texture-card is-pending" title="제형 라이브러리는 준비 중이에요">
                <div className="texture-media" style={{ width: 200, height: 250, borderRadius: 24 }}>
                  <MoodTexture kind={kind} size={250} />
                  <span className="texture-media__label">TEXTURE · {TEXTURES[kind].name}</span>
                </div>
                <p className="mood-card-title">{TEXTURES[kind].name}</p>
                <p className="mood-texture-card__desc">{TEXTURES[kind].desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="stack-12 mood-pad">
          <div className="row-between">
            <h3 className="mood-home-title">이번 주 나의 무드</h3>
            <button type="button" className="mood-caption-13" onClick={() => navigate("/mood/history")}>
              기록 보기
            </button>
          </div>
          <div className="mood-home-week">
            {logs && logs.length > 0 && <WeekDots items={logs} size={30} />}
            {logs && logs.length === 0 && <p className="mood-caption-13">아직 기록이 없어요. 오늘 기분부터 남겨 보세요.</p>}
            {!logs && <p className="mood-caption-13">{failed ? "기록을 불러오지 못했어요." : "기록을 불러오는 중이에요."}</p>}
          </div>
        </section>

        <section className="stack-12 mood-pad">
          <div className="row-between">
            <h3 className="mood-home-title">무드 루틴 베스트</h3>
            <span className="mood-caption-13">이번 주</span>
          </div>
          <div className="mood-insight glass-mood">
            <p className="mood-caption-13">아직 무드별로 모은 구매 기록이 없어요. 기록과 구매가 쌓이면 보여 드릴게요.</p>
          </div>
        </section>

        <p className="mood-note mood-pad" style={{ paddingTop: 8 }}>
          기분 기록 기반 추천이며 의학적 진단이 아니에요
        </p>
      </div>
    </div>
  );
}
