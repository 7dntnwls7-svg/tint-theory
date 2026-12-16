// Figma MOOD PICK MH 홈(730:37341). 기록 시작 → M0, 기록 보기 → H.
// '제형으로 고르기' 카드는 MT 제형 라이브러리(미구현)로 이어지므로 준비 중으로 둔다.
// '무드 루틴 베스트'는 무드별 구매 집계 데이터가 없어 빈 상태로 둔다.
import { useEffect, useState } from "react";
import { api, type MoodLogItem } from "../api/client";
import heroGel from "../assets/figma/mood-hero-gel.svg";
import { MoodTexture, WeekDots } from "../components/Mood";
import { TEXTURE_ORDER, TEXTURES } from "../data/mood";
import { tx } from "../lib/i18n";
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
          {tx("무드 기록", "Mood log")}
        </button>
      </header>

      <section className="mood-hero-home">
        <img className="mood-hero-home__art" src={heroGel} alt="" aria-hidden />
        <span className="mood-hero-home__fade" aria-hidden />
        <p className="mood-hero-home__eyebrow">TODAY’S MOOD TEXTURE</p>
        <h2 className="mood-hero-home__title">
          {tx("오늘 기분에 닿는", "Pick the texture")}
          <br />
          {tx("텍스처를 골라요", "that fits your mood")}
        </h2>
        <p className="mood-hero-home__sub">
          {tx("기분을 기록하면 컬러 · 제형 · 향까지", "Log your mood and we’ll pick color · texture · scent")}
          <br />
          {tx("그날의 무드에 맞춰 골라드려요", "to match your day")}
        </p>
        <button type="button" className="mood-hero-home__cta" onClick={() => navigate("/mood/start")}>
          {tx("지금 기분 기록하기", "Log mood now")}
        </button>
      </section>

      <div className="mood-home-body">
        <section className="stack-12">
          <div className="row-between mood-pad">
            <h3 className="mood-home-title">{tx("제형으로 고르기", "Browse by texture")}</h3>
            <span className="mood-caption-13">{tx("밀어서 보기 →", "Swipe →")}</span>
          </div>
          <div className="mood-carousel">
            {TEXTURE_ORDER.map((kind) => (
              <div key={kind} className="mood-texture-card is-pending" title={tx("제형 라이브러리는 준비 중이에요", "Texture library is coming soon")}>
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
            <h3 className="mood-home-title">{tx("이번 주 나의 무드", "My mood this week")}</h3>
            <button type="button" className="mood-caption-13" onClick={() => navigate("/mood/history")}>
              {tx("기록 보기", "View log")}
            </button>
          </div>
          <div className="mood-home-week">
            {logs && logs.length > 0 && <WeekDots items={logs} size={30} />}
            {logs && logs.length === 0 && <p className="mood-caption-13">{tx("아직 기록이 없어요. 오늘 기분부터 남겨 보세요.", "No entries yet. Start with today’s mood.")}</p>}
            {!logs && <p className="mood-caption-13">{failed ? tx("기록을 불러오지 못했어요.", "Couldn’t load your log.") : tx("기록을 불러오는 중이에요.", "Loading your log…")}</p>}
          </div>
        </section>

        <section className="stack-12 mood-pad">
          <div className="row-between">
            <h3 className="mood-home-title">{tx("무드 루틴 베스트", "Mood routine best")}</h3>
            <span className="mood-caption-13">{tx("이번 주", "This week")}</span>
          </div>
          <div className="mood-insight glass-mood">
            <p className="mood-caption-13">{tx("아직 무드별로 모은 구매 기록이 없어요. 기록과 구매가 쌓이면 보여 드릴게요.", "No purchases grouped by mood yet. We’ll show them as logs and purchases build up.")}</p>
          </div>
        </section>

        <p className="mood-note mood-pad" style={{ paddingTop: 8 }}>
          {tx("기분 기록 기반 추천이며 의학적 진단이 아니에요", "Based on your mood log, not a medical diagnosis")}
        </p>
      </div>
    </div>
  );
}
