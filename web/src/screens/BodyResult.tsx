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
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useLastBody } from "../lib/store";

const selfNote = () => tx("질문 답(자기 보고)으로 정한 체형이에요. 몸을 측정한 값이 아니에요.", "This type comes from your answers (self-reported), not a body measurement.");
const manualNote = () => tx("직접 고른 체형이에요. 몸을 측정한 값이 아니에요.", "You chose this type yourself. It is not a body measurement.");

function BodyEmpty({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="screen">
      <NavBar title={title} onBack={onBack} />
      <div className="body stack-16">
        <p className="t-title-l">{tx("아직 체형 진단 결과가 없어요", "No body type result yet")}</p>
        <p className="t-body c-sub">{tx("질문 5개에 답하거나 체형을 직접 고르면 어울리는 옷을 알려드려요.", "Answer 5 questions or pick your type to see clothes that suit you.")}</p>
        <button type="button" className="btn-primary" onClick={() => navigate("/body")}>
          {tx("체형 진단 시작하기", "Start body type quiz")}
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
  if (!last) return <BodyEmpty title={tx("진단 결과", "Result")} onBack={() => navigate("/diagnosis")} />;

  const { result } = last.response;
  const info = BODY_TYPES[result.body_type];
  const self = result.match != null && result.total != null;
  const tone = beauty?.tone ?? null;

  return (
    <div className="screen">
      <NavBar title={tx("진단 결과", "Result")} onBack={() => navigate("/diagnosis")} />
      <div className="body body-result">
        <section className="card card--28 body-hero stack-12">
          <p className="body-eyebrow">BODY TYPE RESULT</p>
          <h2 className="t-headline">
            {tx(`${info.label} 타입${self ? "에" : "으로"}`, `${info.label} type`)}
            <br />
            {tx(self ? "가까워요" : "골랐어요", self ? "is your closest match" : "is your pick")}
          </h2>
          <p className="t-small c-sub">
            {self ? tx(`${result.total}개 답변 중 ${result.match}개가 ${info.frame}을 가리켰어요. `, `${result.match} of ${result.total} answers pointed to a ${info.frame}. `) : ""}
            {info.summary}
          </p>
          {self && (
            <>
              <div className="row-between">
                <span className="t-caption-m c-sub">{tx("일치도", "Match")}</span>
                <span className="t-en-caption-sb c-berry">
                  {result.match} / {result.total}
                </span>
              </div>
              <div
                className="body-match"
                role="meter"
                aria-label={tx("일치도", "Match")}
                aria-valuemin={0}
                aria-valuemax={result.total}
                aria-valuenow={result.match}
              >
                <div className="body-match__fill" style={{ width: `${(result.match! / result.total!) * 100}%` }} />
              </div>
            </>
          )}
          <p className="t-caption c-muted">{self ? selfNote() : manualNote()}</p>
        </section>

        <section className="body-panel stack-12">
          <p className="t-subhead">{tx("이렇게 입으면 잘 어울려요", "What suits you")}</p>
          {info.wear.map(([label, value]) => (
            <div key={label} className="body-wear">
              <span className="body-wear__label">{label}</span>
              <span className="grow t-small">{value}</span>
            </div>
          ))}
        </section>

        <section className="body-panel body-panel--avoid stack-8">
          <p className="t-body-b">{tx("피하면 좋아요", "Better to avoid")}</p>
          <p className="t-caption c-sub">{info.avoid}</p>
        </section>

        <div className="stack-12">
          <button type="button" className="btn-primary" onClick={() => navigate("/body/tee")}>
            {tone ? tx(`${SEASONS[tone.season].name} × ${info.label} 기본 티 보기`, `See ${SEASONS[tone.season].name} × ${info.label} basic tees`) : tx(`${info.label} 기본 티 보기`, `See ${info.label} basic tees`)}
          </button>
          <button type="button" className="btn-secondary glass" onClick={() => navigate("/body")}>
            {tx("다른 타입 설명 보기", "See other types")}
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
        <NavBar title={tx("기본 티 추천", "Basic Tees")} onBack={back} />
        <div className="body">
          <p className="t-body c-sub">{tx("내 톤과 체형을 불러오는 중…", "Loading your tone and body type…")}</p>
        </div>
      </div>
    );
  }
  if (!bodyType) return <BodyEmpty title={tx("기본 티 추천", "Basic Tees")} onBack={back} />;

  const info = BODY_TYPES[bodyType];
  const tone = beauty?.tone ?? null;
  const season = tone ? SEASONS[tone.season] : null;
  const palette = tone ? teePalette(bodyType, tone.season) : null;
  const cards = palette ? palette.cards : neutralCards(bodyType);
  const tint = tone ? SEASON_TINT[tone.season] : "var(--surface)";
  const findTone = () => navigate("/diagnosis/self/1");

  return (
    <div className="screen">
      <NavBar title={tx("기본 티 추천", "Basic Tees")} onBack={back} />
      <div className="body body-tee-screen">
        {error && <p className="error-box">{error}</p>}
        <section className="body-header">
          <p className="body-eyebrow nowrap">{season ? `${info.en} × ${season.eyebrow}` : `${info.en} · ${tx("톤 정보 없음", "No tone yet")}`}</p>
          <h2 className="t-title-l">
            {season ? tx(`${info.label} · ${season.name}에 맞는`, `3 basic tees for`) : tx(`${info.label} 체형에 맞는`, `Basic tees for`)}
            <br />
            {season ? tx("기본 티 3장", `${info.label} · ${season.name}`) : tx("기본 티부터 볼게요", `${info.label} body type`)}
          </h2>
          <p className="t-small c-sub">
            {season ? tx("핏·넥라인·소재는 체형으로, 색은 퍼스널 컬러로 골랐어요.", "Fit, neckline and fabric are picked by body type, color by personal color.") : tx("핏·넥라인·소재만 체형으로 골랐어요. 색은 무난한 쪽으로 보여 줘요.", "Only fit, neckline and fabric are picked by body type. Colors shown are neutral.")}
          </p>
        </section>

        {!season && (
          <button type="button" className="body-banner" onClick={findTone}>
            <span className="grow body-banner__text">
              <span className="t-body-b">{tx("내 톤을 알면 색까지 골라 드려요", "Know your tone and we will pick colors too")}</span>
              <span className="t-caption">{tx("질문 4개 · 1분 · 사진 없이", "4 questions · 1 min · no photo")}</span>
            </span>
            <img src={chevronWhite} alt="" width={20} height={20} />
          </button>
        )}

        <section className="body-rule">
          <div className="body-rule__row body-rule__row--wrap">
            <span className="t-caption-b c-sub">{tx("체형", "Body")}</span>
            {info.rule.map((chip) => (
              <span key={chip} className="body-rule__chip">
                {chip}
              </span>
            ))}
          </div>
          {palette && season ? (
            <>
              <div className="body-rule__row">
                <span className="t-caption-b c-sub">{tx("톤", "Tone")}</span>
                {palette.tones.map((chip) => (
                  <span key={chip.label} className="row t-caption" style={{ gap: 4 }}>
                    <img src={chip.dot} alt="" className="body-rule__dot" />
                    {chip.label}
                  </span>
                ))}
              </div>
              <p className="t-caption c-muted">{tx("피할 색", "Colors to avoid")} · {palette.avoid}</p>
            </>
          ) : (
            <div className="body-rule__row t-caption c-sub">
              <span className="t-caption-b">{tx("톤", "Tone")}</span>
              <span>{tx("아직 몰라요 · 진단하면 어울리는 색으로 바뀌어요", "Not known yet · colors update once you take the tone quiz")}</span>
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
                <span className="t-caption c-muted nowrap">{tx("기본 티", "Basic tee")} · {season ? season.short : info.label} · {tx("스타일 예시", "style example")}</span>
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
            {tx("진단으로 돌아가기", "Back to diagnosis")}
          </button>
        ) : (
          <button type="button" className="btn-primary body-cta" onClick={findTone}>
            {tx("1분 만에 내 톤 찾기", "Find my tone in 1 min")}
          </button>
        )}
      </div>
    </div>
  );
}
