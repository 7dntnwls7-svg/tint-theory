// Figma MOOD PICK H 무드 기록(730:37218). 모두 GET /me/mood-logs 기록으로 그린다(하루에 여러 번 기록하면 그날 마지막 기록).
// Figma의 '무드 × 구매 패턴'은 구매와 무드를 잇는 데이터가 없어 기록만으로 만든 '무드 패턴'으로 바꿨다.
import { useEffect, useState } from "react";
import { api, type MoodLogItem } from "../api/client";
import { MoodClose } from "../components/Mood";
import { NavBar } from "../components/NavBar";
import { emotionLabel, factorLabel, itemsIn, lastDays, latestOn, levelInfo, sameDay, timeLabel, weekPattern, weekdayLabel } from "../data/mood";
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { clearMoodDraft } from "../lib/store";

const RECENT_COUNT = 10;
const legend = () => [
  { label: tx("불쾌함", "Low"), color: "#8c8ae8" },
  { label: tx("보통", "Neutral"), color: "#4fb6cb" },
  { label: tx("기분 좋음", "Good"), color: "#f29a82" },
];

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateLabel = (d: Date) => tx(`${d.getMonth() + 1}월 ${d.getDate()}일`, `${MONTHS_EN[d.getMonth()]} ${d.getDate()}`);

function startRecord() {
  clearMoodDraft();
  navigate("/mood/level");
}

export function MoodHistory() {
  const [logs, setLogs] = useState<MoodLogItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .moodLogs(100)
      .then((r) => active && setLogs(r.items))
      .catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, []);

  const today = new Date();
  const days = lastDays(7, new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset * 7));
  const week = logs ? itemsIn(logs, days) : [];
  const oldest = logs?.length ? new Date(logs[logs.length - 1].created_at) : null;
  const canPrev = oldest != null && oldest.getTime() < days[0].getTime();
  const pattern = weekPattern(week);

  return (
    <div className="screen mood-screen">
      <NavBar title={tx("무드 기록", "Mood log")} onBack={() => navigate("/mood")} right={<MoodClose />} />
      <div className="body mood-body mood-result">
        {error && <p className="error-box">{error}</p>}
        {!logs && !error && <p className="mood-sub">{tx("기록을 불러오는 중이에요.", "Loading your log…")}</p>}

        {logs && logs.length === 0 && (
          <section className="mood-insight glass-mood">
            <p className="mood-card-title">{tx("아직 무드 기록이 없어요", "No mood entries yet")}</p>
            <p className="mood-caption-13">{tx("기분을 기록하면 주간 흐름과 감정 패턴을 여기서 볼 수 있어요.", "Log your mood to see weekly flow and emotion patterns here.")}</p>
          </section>
        )}

        {logs && logs.length > 0 && (
          <>
            <section className="mood-week glass-mood">
              <div className="row-between">
                <p className="mood-card-title">
                  {dateLabel(days[0])} – {dateLabel(days[6])}
                </p>
                <span className="row c-rose" style={{ gap: 4 }}>
                  <button type="button" className="mood-arrow" aria-label={tx("이전 주", "Previous week")} disabled={!canPrev} onClick={() => setOffset((o) => o + 1)}>
                    ‹
                  </button>
                  <button type="button" className="mood-arrow" aria-label={tx("다음 주", "Next week")} disabled={offset === 0} onClick={() => setOffset((o) => o - 1)}>
                    ›
                  </button>
                </span>
              </div>
              <div className="mood-week__days">
                {days.map((day) => {
                  const item = latestOn(week, day);
                  const isToday = sameDay(day, today);
                  return (
                    <div key={day.getTime()} className={`mood-week__day${isToday ? " mood-week__day--today" : ""}`}>
                      <span className="mood-week__weekday">{weekdayLabel(day)}</span>
                      <span className="mood-week__date">{day.getDate()}</span>
                      <span
                        className={`mood-week__dot${item ? "" : " mood-week__dot--empty"}`}
                        style={{ background: item?.level ? levelInfo(item.level).color : undefined }}
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="mood-insight glass-mood">
              <p className="mood-card-title">{offset === 0 ? tx("이번 주 기분 흐름", "This week’s mood flow") : tx("이 주의 기분 흐름", "Mood flow this week")}</p>
              <div className="mood-chart">
                {days.map((day) => {
                  const level = latestOn(week, day)?.level;
                  return (
                    <div key={day.getTime()} className="mood-chart__col">
                      <span className="mood-chart__slot">
                        {level ? <span className="mood-chart__bar" style={{ height: 24 + 20 * level, background: levelInfo(level).color }} title={levelInfo(level).label} /> : <span className="mood-chart__none" />}
                      </span>
                      <span className="mood-micro">{weekdayLabel(day)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="row" style={{ gap: 12 }}>
                {legend().map((l) => (
                  <span key={l.label} className="row mood-legend" style={{ gap: 4 }}>
                    <span className="mood-legend__dot" style={{ background: l.color }} />
                    {l.label}
                  </span>
                ))}
              </div>
            </section>

            <section className="mood-pattern">
              <p className="mood-pattern__title">{offset === 0 ? tx("이번 주 무드 패턴", "This week’s mood pattern") : tx("이 주의 무드 패턴", "Mood pattern this week")}</p>
              {pattern.length ? pattern.map((line) => <p key={line}>· {line}</p>) : <p>{tx("이 주에는 기록이 없어요.", "No entries this week.")}</p>}
            </section>

            <section className="stack-12">
              <h3 className="mood-section-title">{tx("최근 기록", "Recent entries")}</h3>
              {logs.slice(0, RECENT_COUNT).map((item) => {
                const info = item.level ? levelInfo(item.level) : null;
                return (
                  <article key={item.id} className="mood-record glass-mood">
                    <span className="mood-record__dot" style={{ background: info?.color ?? "var(--warm-400)" }} />
                    <div className="grow stack-4" style={{ gap: 6 }}>
                      <div>
                        <p className="mood-micro">{timeLabel(item.created_at)}</p>
                        <p className="mood-record__label">{info?.label ?? tx("기분 기록", "Mood entry")}</p>
                      </div>
                      {item.emotions.length > 0 && (
                        <div className="row" style={{ gap: 4, flexWrap: "wrap" }}>
                          {item.emotions.map((e) => (
                            <span key={e} className="mood-tag">
                              {emotionLabel(e)}
                            </span>
                          ))}
                        </div>
                      )}
                      {item.factors.length > 0 && <p className="mood-caption">○ {item.factors.map(factorLabel).join(", ")}</p>}
                      {item.note && <p className="mood-caption">“{item.note}”</p>}
                    </div>
                  </article>
                );
              })}
            </section>
          </>
        )}

        <button type="button" className="btn-mood" onClick={startRecord}>
          {tx("오늘 기분 기록하기", "Log today’s mood")}
        </button>
      </div>
    </div>
  );
}
