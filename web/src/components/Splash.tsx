// Figma 00-1 스플래시 · 무드 불러오기(730:34699). 앱을 열면 한 번 보이고, 2초 뒤나 누르면 홈으로 넘어간다.
import { useEffect, useRef, useState } from "react";
import auraLilac from "../assets/figma/splash-aura-lilac.svg";
import auraPink from "../assets/figma/splash-aura-pink.svg";
import logo from "../assets/figma/splash-logo.svg";
import { api } from "../api/client";
import { levelInfo } from "../data/mood";
import { tx } from "../lib/i18n";
import { Buddy } from "./Buddy";
import { useCoverLayer } from "./HomePopups";

/** Figma 로더 한 바퀴(2초)만큼 보여 준다. */
const SPLASH_MS = 2000;

export function Splash({ onDone }: { onDone: () => void }) {
  // 지난 무드 기록이 있으면 '지난 기분 · 차분'처럼 보여 주고, 없거나 못 불러오면 그 줄은 뺀다.
  const [lastMood, setLastMood] = useState<string | null>(null);
  const root = useRef<HTMLButtonElement>(null);
  useCoverLayer(root);
  useEffect(() => root.current?.focus(), []);
  useEffect(() => {
    let alive = true;
    api
      .moodLogs(1)
      .then((res) => {
        const level = res.items[0]?.level;
        if (alive && level) setLastMood(levelInfo(level).label);
      })
      .catch(() => undefined);
    const timer = window.setTimeout(onDone, SPLASH_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [onDone]);

  return (
    <button ref={root} type="button" className="splash" onClick={onDone}>
      <img src={auraLilac} alt="" className="splash__aura splash__aura--lilac" />
      <img src={auraPink} alt="" className="splash__aura splash__aura--pink" />
      <span className="splash__center">
        <img src={logo} alt="" width={96} height={96} />
        <span className="splash__title">tint theory</span>
        <span className="splash__tagline">BEAUTY, IN YOUR OWN COLOR.</span>
        <span className="splash__units" aria-hidden>
          <Buddy season="spring" size={28} />
          <Buddy season="summer" size={28} />
          <Buddy season="autumn" size={28} />
          <Buddy season="winter" size={28} />
        </span>
        <span className="splash__message">
          {lastMood && <span>{tx(`지난 기분 · ${lastMood}`, `Last mood · ${lastMood}`)}</span>}
          <span>{tx("오늘의 컬러를 준비하고 있어요", "Getting today’s colors ready")}</span>
        </span>
        <span className="splash__loader" aria-hidden>
          <span className="splash__loader-fill" />
        </span>
      </span>
      <span className="splash__footer">tint theory · 2026</span>
    </button>
  );
}
