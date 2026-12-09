// Figma 15-2 체형 결과(웨이브 564:57079 · 스트레이트 564:57414 · 내추럴 564:57455) · 15-4 기본 티 추천(564:57517 · 57556 · 57595) · 15-4e 톤 정보 없음(564:57840).
// 체형·일치도는 서버 판정(POST /diagnoses 응답)을, 톤은 GET /me/beauty-id를 쓴다.
// 질문 답(자기 보고)이나 직접 고른 체형이라 측정값처럼 보이지 않게 안내 문구를 함께 보여 준다.
// 기본 티는 카탈로그 상품이 아니라 고르는 기준(핏·넥라인·소재 + 색)이라 가격·구매 링크가 없다.
import { useEffect, useState } from "react";
import chevronWhite from "../assets/figma/icon-chevron-right-white.svg";
import { api, type BeautyId } from "../api/client";
import { NavBar } from "../components/NavBar";
import { BODY_TYPES, SEASON_TINT, neutralCards, teePalette, type BodyType, type TeeColor } from "../data/body";
import { SEASONS } from "../data/seasons";
import { navigate } from "../lib/router";
import { useLastBody } from "../lib/store";

const SELF_NOTE = "질문 답(자기 보고)으로 정한 체형이에요. 몸을 측정한 값이 아니에요.";
const MANUAL_NOTE = "직접 고른 체형이에요. 몸을 측정한 값이 아니에요.";

function BodyEmpty({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="screen">
      <NavBar title={title} onBack={onBack} />
      <div className="body stack-16">
        <p className="t-title-l">아직 체형 진단 결과가 없어요</p>
        <p className="t-body c-sub">질문 5개에 답하거나 체형을 직접 고르면 어울리는 옷을 알려드려요.</p>
        <button type="button" className="btn-primary" onClick={() => navigate("/body")}>
          체형 진단 시작하기
        </button>
      </div>
    </div>
  );
}

/** GET /me/beauty-id. 진단 기록이 없으면(404·409) null로 끝난다. */
function useBeautyId() {
  const [beauty, setBeauty] = useState<BeautyId | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.beautyId().then(setBeauty, (e: Error) => {
      setBeauty(null);
      setError(e.message);
    });
  }, []);
  return { beauty, error };
}

export function BodyResult() {
  const [last] = useLastBody();
  const { beauty } = useBeautyId();
  if (!last) return <BodyEmpty title="진단 결과" onBack={() => navigate("/diagnosis")} />;

  const { result } = last.response;
  const info = BODY_TYPES[result.body_type];
  const self = result.match != null && result.total != null;
  const tone = beauty?.tone ?? null;

  return (
    <div className="screen">
      <NavBar title="진단 결과" onBack={() => navigate("/diagnosis")} />
      <div className="body body-result">
        <section className="card card--28 body-hero stack-12">
          <p className="body-eyebrow">BODY TYPE RESULT</p>
          <h2 className="t-headline">
            {info.label} 타입{self ? "에" : "으로"}
            <br />
            {self ? "가까워요" : "골랐어요"}
          </h2>
          <p className="t-small c-sub">
            {self ? `${result.total}개 답변 중 ${result.match}개가 ${info.frame}을 가리켰어요. ` : ""}
            {info.summary}
          </p>
          {self && (
            <>
              <div className="row-between">
                <span className="t-caption-m c-sub">일치도</span>
                <span className="t-en-caption-sb c-berry">
                  {result.match} / {result.total}
                </span>
              </div>
              <div
                className="body-match"
                role="meter"
                aria-label="일치도"
                aria-valuemin={0}
                aria-valuemax={result.total}
                aria-valuenow={result.match}
              >
                <div className="body-match__fill" style={{ width: `${(result.match! / result.total!) * 100}%` }} />
              </div>
            </>
          )}
          <p className="t-caption c-muted">{self ? SELF_NOTE : MANUAL_NOTE}</p>
        </section>

        <section className="body-panel stack-12">
          <p className="t-subhead">이렇게 입으면 잘 어울려요</p>
          {info.wear.map(([label, value]) => (
            <div key={label} className="body-wear">
              <span className="body-wear__label">{label}</span>
              <span className="grow t-small">{value}</span>
            </div>
          ))}
        </section>

        <section className="body-panel body-panel--avoid stack-8">
          <p className="t-body-b">피하면 좋아요</p>
          <p className="t-caption c-sub">{info.avoid}</p>
        </section>

        <div className="stack-12">
          <button type="button" className="btn-primary" onClick={() => navigate("/body/tee")}>
            {tone ? `${SEASONS[tone.season].name} × ${info.label} 기본 티 보기` : `${info.label} 기본 티 보기`}
          </button>
          <button type="button" className="btn-secondary glass" onClick={() => navigate("/body")}>
            다른 타입 설명 보기
          </button>
        </div>
      </div>
    </div>
  );
}

function Tee({ body, color }: { body: BodyType; color: TeeColor }) {
  if (color.img) return <img src={color.img} alt="" width={64} height={64} />;
  // Figma Basic tee / Shape: 체형 실루엣의 채우기를 옷 색으로 덮어쓴다.
  const shape = `url("${BODY_TYPES[body].shape}")`;
  return (
    <span className="body-tee" aria-hidden>
      <span className="body-tee__fill" style={{ background: color.fill, maskImage: shape, WebkitMaskImage: shape }} />
    </span>
  );
}

export function BodyTee() {
  const [last] = useLastBody();
  const { beauty, error } = useBeautyId();
  const back = () => navigate("/body/result");
  const bodyType = last?.response.result.body_type ?? beauty?.body_type ?? null;

  if (beauty === undefined && !error) {
    return (
      <div className="screen">
        <NavBar title="기본 티 추천" onBack={back} />
        <div className="body">
          <p className="t-body c-sub">내 톤과 체형을 불러오는 중…</p>
        </div>
      </div>
    );
  }
  if (!bodyType) return <BodyEmpty title="기본 티 추천" onBack={back} />;

  const info = BODY_TYPES[bodyType];
  const tone = beauty?.tone ?? null;
  const season = tone ? SEASONS[tone.season] : null;
  const palette = tone ? teePalette(bodyType, tone.season) : null;
  const cards = palette ? palette.cards : neutralCards(bodyType);
  const tint = tone ? SEASON_TINT[tone.season] : "var(--surface)";
  const findTone = () => navigate("/diagnosis/self/1");

  return (
    <div className="screen">
      <NavBar title="기본 티 추천" onBack={back} />
      <div className="body body-tee-screen">
        {error && <p className="error-box">{error}</p>}
        <section className="body-header">
          <p className="body-eyebrow nowrap">{season ? `${info.en} × ${season.eyebrow}` : `${info.en} · 톤 정보 없음`}</p>
          <h2 className="t-title-l">
            {season ? `${info.label} · ${season.name}에 맞는` : `${info.label} 체형에 맞는`}
            <br />
            {season ? "기본 티 3장" : "기본 티부터 볼게요"}
          </h2>
          <p className="t-small c-sub">
            {season ? "핏·넥라인·소재는 체형으로, 색은 퍼스널 컬러로 골랐어요." : "핏·넥라인·소재만 체형으로 골랐어요. 색은 무난한 쪽으로 보여 줘요."}
          </p>
        </section>

        {!season && (
          <button type="button" className="body-banner" onClick={findTone}>
            <span className="grow body-banner__text">
              <span className="t-body-b">내 톤을 알면 색까지 골라 드려요</span>
              <span className="t-caption">질문 4개 · 1분 · 사진 없이</span>
            </span>
            <img src={chevronWhite} alt="" width={20} height={20} />
          </button>
        )}

        <section className="body-rule">
          <div className="body-rule__row body-rule__row--wrap">
            <span className="t-caption-b c-sub">체형</span>
            {info.rule.map((chip) => (
              <span key={chip} className="body-rule__chip">
                {chip}
              </span>
            ))}
          </div>
          {palette && season ? (
            <>
              <div className="body-rule__row">
                <span className="t-caption-b c-sub">톤</span>
                {palette.tones.map((chip) => (
                  <span key={chip.label} className="row t-caption" style={{ gap: 4 }}>
                    <img src={chip.dot} alt="" className="body-rule__dot" />
                    {chip.label}
                  </span>
                ))}
              </div>
              <p className="t-caption c-muted">피할 색 · {palette.avoid}</p>
            </>
          ) : (
            <div className="body-rule__row t-caption c-sub">
              <span className="t-caption-b">톤</span>
              <span>아직 몰라요 · 진단하면 어울리는 색으로 바뀌어요</span>
            </div>
          )}
        </section>

        <div className="stack-12">
          {info.tees.map((tee, i) => (
            <div key={tee.name} className="body-tee-card">
              <span className="body-tee-card__swatch" style={{ background: tint }}>
                <Tee body={bodyType} color={cards[i]} />
              </span>
              <span className="grow stack-4">
                <span className="t-caption c-muted nowrap">기본 티 · {season ? season.short : info.label} · 스타일 예시</span>
                <span className="t-body-b">{tee.name}</span>
                <span className="t-small c-sub">{cards[i].colors}</span>
                <span className="body-reason">
                  {tee.reason} · {cards[i].tone}
                </span>
              </span>
            </div>
          ))}
        </div>

        {season ? (
          <button type="button" className="btn-primary body-cta" onClick={() => navigate("/diagnosis")}>
            진단으로 돌아가기
          </button>
        ) : (
          <button type="button" className="btn-primary body-cta" onClick={findTone}>
            1분 만에 내 톤 찾기
          </button>
        )}
      </div>
    </div>
  );
}
