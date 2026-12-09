// Figma 진단 허브(564:52517). 퍼스널컬러·피부·체형 진단이 연결되어 있고 감정 기반 진단은 다음 단계에서 연결한다.
import { useEffect, useState } from "react";
import iconChevronRight from "../assets/figma/icon-chevron-right.svg";
import orb from "../assets/figma/orb.svg";
import basicTee from "../assets/figma/basic-tee.svg";
import { api, type BeautyId } from "../api/client";
import { BottomNav } from "../components/BottomNav";
import { SeasonUnit } from "../components/SeasonUnit";
import { BODY_TYPES } from "../data/body";
import { SEASONS } from "../data/seasons";
import { navigate } from "../lib/router";
import { useLastBody, useLastSkin } from "../lib/store";

export function DiagnosisHub() {
  const [beauty, setBeauty] = useState<BeautyId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSkin] = useLastSkin();
  const [lastBody] = useLastBody();

  useEffect(() => {
    api.beautyId().then(setBeauty, (e: Error) => setError(e.message));
  }, []);

  const tone = beauty?.tone ?? null;
  const bauman = beauty?.skin?.bauman ?? null;
  const bodyType = beauty?.body_type ?? null;
  const done = (tone ? 1 : 0) + (bauman ? 1 : 0) + (bodyType ? 1 : 0);

  return (
    <>
      <div className="screen screen--with-nav">
        <header className="hub-top">
          <h1 className="t-title-m">진단</h1>
        </header>
        <div className="body stack-12" style={{ paddingTop: 8 }}>
          <p className="hub-title">어떤 진단부터 해볼까요?</p>
          <p className="t-body c-sub">4가지를 모두 하면 색 · 기분 · 피부 · 핏까지 맞춰 추천해요</p>
          <div className="stack-8">
            <div className="row-between">
              <span className="t-small-b nowrap">4개 중 {done}개 완료</span>
              <span className="t-caption c-sub nowrap">결과는 결과 탭에 모여요</span>
            </div>
            <div className="progress" style={{ gap: 6 }}>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className={`progress__seg${i < done ? " progress__seg--on" : ""}`} style={{ borderRadius: 2 }} />
              ))}
            </div>
          </div>
          {error && <p className="error-box">{error}</p>}

          <HubCard
            step={1}
            title="퍼스널컬러 진단"
            desc="어울리는 색 4계절 · 질문 4개 · 1분"
            iconBg="var(--surface)"
            icon={
              <span className="hub-units">
                {(["spring", "summer", "autumn", "winter"] as const).map((s) => (
                  <SeasonUnit key={s} season={s} size={18} />
                ))}
              </span>
            }
            status={tone ? `완료 · ${SEASONS[tone.season].name}` : "아직 안 했어요"}
            statusKind={tone ? "berry" : "surface"}
            onClick={() => navigate(tone ? "/result" : "/diagnosis/self/1")}
          />
          <HubCard
            step={2}
            title="감정 기반 진단"
            desc="오늘 기분 5단계 → 무드 컬러 · 30초"
            iconBg="var(--mood-100)"
            icon={<img src={orb} alt="" width={40} height={40} />}
            status="오늘 기록 전"
            statusKind="surface"
          />
          <HubCard
            step={3}
            title="피부 진단"
            desc="바우만 16타입 · 4단계 · 2분"
            iconBg="var(--lilac-100)"
            icon={
              <span className="hub-units hub-units--tiles">
                <span>D</span>
                <span>S</span>
                <span className="c-berry">P</span>
                <span>W</span>
              </span>
            }
            status={bauman ? `완료 · ${bauman}` : tone ? "다음 추천" : "아직 안 했어요"}
            statusKind={bauman ? "berry" : tone ? "ink" : "surface"}
            onClick={() => navigate(bauman && lastSkin ? "/skin/result" : "/skin")}
          />
          <HubCard
            step={4}
            title="체형 진단"
            desc="골격 3타입 → 맞춤 기본 티 · 질문 5개"
            iconBg="var(--coral-100)"
            icon={<img src={basicTee} alt="" width={44} height={44} />}
            status={bodyType ? `완료 · ${BODY_TYPES[bodyType].label}` : "아직 안 했어요"}
            statusKind={bodyType ? "berry" : "surface"}
            onClick={() => navigate(bodyType && lastBody ? "/body/result" : "/body")}
          />
        </div>
      </div>
      <BottomNav active="diagnosis" />
    </>
  );
}

/** 진단 허브와 공유 카드 고르기(567:29245)가 같은 행 모양을 쓴다. */
export function HubCard(props: {
  step: number;
  title: string;
  desc: string;
  icon: React.ReactNode;
  iconBg: string;
  status: string;
  statusKind: "berry" | "surface" | "ink";
  onClick?: () => void;
}) {
  const Tag = props.onClick ? "button" : "div";
  return (
    <Tag
      type={props.onClick ? "button" : undefined}
      className={`hub-card${props.onClick ? "" : " is-pending"}`}
      onClick={props.onClick}
      title={props.onClick ? undefined : "다음 단계에서 연결해요"}
    >
      <span className="hub-card__icon" style={{ background: props.iconBg }}>
        {props.icon}
      </span>
      <span className="grow stack-4">
        <span className="row" style={{ gap: 6 }}>
          <span className="hub-card__step">{props.step}</span>
          <span className="t-body-b nowrap">{props.title}</span>
        </span>
        <span className="t-small c-sub">{props.desc}</span>
        <span className={`pill pill--${props.statusKind}`}>{props.status}</span>
      </span>
      <img src={iconChevronRight} alt="" className="icon-20" />
    </Tag>
  );
}
