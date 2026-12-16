// Figma 07 입력 · 직접 선택(306:7878 · 343:16944 · 343:17000 · 343:17056).
// 세부 톤 · 좋아하는 질감은 지금 신상 정렬에 쓰지 않아 뺐다. 고른 톤은 진단 결과가 아니므로
// 서버로 보내지 않고 이 탭에서만(sessionStorage) 홈 신상 정렬에 쓴다.
import { useState } from "react";
import type { Season } from "../api/client";
import radioOn from "../assets/figma/skin-radio-on.svg";
import { NavBar } from "../components/NavBar";
import { SeasonUnit } from "../components/SeasonUnit";
import { SEASON_ORDER, SEASONS } from "../data/seasons";
import { navigate } from "../lib/router";
import { useChosenTone } from "../lib/store";

export function ToneSelect({ initial }: { initial: Season | null }) {
  const [chosen, setChosen] = useChosenTone();
  const [pick, setPick] = useState<Season | null>(initial ?? chosen);

  const apply = () => {
    if (!pick) return;
    setChosen(pick);
    navigate("/");
  };

  return (
    <div className="screen question-screen">
      <NavBar title="직접 선택" onBack={() => navigate("/")} />
      <div className="body stack-24 grow" style={{ paddingBottom: 36 }}>
        <div className="stack-12">
          <p className="t-micro-b c-berry">MY TONE · 직접 선택</p>
          <h2 className="t-title-l">
            내 퍼스널컬러를
            <br />
            선택해 주세요
          </h2>
          <p className="t-body c-sub">진단받은 결과가 있다면 그대로 골라 주세요.</p>
        </div>

        <div className="stack-12" role="radiogroup" aria-label="퍼스널컬러">
          {SEASON_ORDER.map((season) => {
            const info = SEASONS[season];
            const on = pick === season;
            return (
              <button
                key={season}
                type="button"
                role="radio"
                aria-checked={on}
                className={`skin-option body-option${on ? " skin-option--on" : ""}`}
                onClick={() => setPick(season)}
              >
                <SeasonUnit season={season} size={40} />
                <span className="grow stack-4">
                  <span className="t-subhead">{info.name}</span>
                  <span className="t-caption c-sub">{info.palette}</span>
                </span>
                {on ? <img src={radioOn} alt="" width={24} height={24} /> : <span className="skin-radio" aria-hidden />}
              </button>
            );
          })}
        </div>

        <p className="note">고른 톤은 이 탭에서만 쓰고 저장하지 않아요. 진단 결과가 아니라서 판정 근거는 표시하지 않아요.</p>
        <div className="grow" />
        <div className="row" style={{ gap: 12 }}>
          <button type="button" className="btn-secondary glass" style={{ width: 128 }} onClick={() => navigate("/diagnosis/self/1")}>
            잘 모르겠어요
          </button>
          <button type="button" className="btn-primary grow" disabled={!pick} onClick={apply}>
            {pick ? `${SEASONS[pick].name}으로 신상 보기` : "톤을 골라 주세요"}
          </button>
        </div>
      </div>
    </div>
  );
}
