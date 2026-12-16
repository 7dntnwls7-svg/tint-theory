// Figma ④ 공유: 결과 카드 고르기(567:29245) · 08-7 결과 카드 저장 · 공유(봄 564:49610 · 여름 564:50509 · 가을 564:50533 · 겨울 564:50557).
// 공유 카드와 링크에는 톤 이름과 색만 넣는다. 사용자 ID·사진은 넣지 않고, 카드 이미지는 기기 안 캔버스로 만들어 서버에 올리지 않는다.
// 감정·피부·체형 카드는 Figma에 카드 디자인이 없어 고르기 화면에서 진단 유도 또는 '준비 중'으로만 둔다.
import { useEffect, useState } from "react";
import logo from "../assets/figma/logo-mood-t.svg";
import orb from "../assets/figma/orb.svg";
import basicTee from "../assets/figma/basic-tee.svg";
import { api, type BeautyId, type Season } from "../api/client";
import { BottomNav } from "../components/BottomNav";
import { NavBar } from "../components/NavBar";
import { SeasonUnit } from "../components/SeasonUnit";
import { SEASONS, SEASON_ORDER, isToneId, seasonOf } from "../data/seasons";
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useLastBody, useLastDiagnosis, useLastSkin, useMoodDraft } from "../lib/store";
import { HubCard } from "./DiagnosisHub";

const cardFooter = () => tx("tint theory · 집에서 1분 피부톤 진단", "tint theory · 1-minute skin tone check at home");

/** 공유 링크: tone 값 하나만 싣는다. */
function shareLink(toneId: string): string {
  return `${location.origin}${location.pathname}#/share/card?tone=${encodeURIComponent(toneId)}`;
}

function StoryCard({ season }: { season: Season }) {
  const info = SEASONS[season];
  return (
    <section className="story-card" style={{ background: `var(${info.cardBg})` }} aria-label={tx(`${info.name} 결과 카드`, `${info.name} result card`)}>
      <img src={logo} alt="" width={40} height={40} />
      <p className="t-body c-sub">{tx("나는", "I'm")}</p>
      <h2 className="story-card__tone">{info.name}</h2>
      <SeasonUnit season={season} size={96} />
      <p className="t-small-m c-sub">{info.cardColors}</p>
      <p className="t-caption c-sub">{cardFooter()}</p>
    </section>
  );
}

// ---- 카드 이미지(Canvas 2D) ----

const PNG_W = 1080;
const PNG_H = 1920;
/** Figma 카드(335px 폭) 수치를 3배로 그린다. */
const S = 3;

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(tx("이미지를 만들지 못했어요", "Couldn't create the image")))), "image/png"),
  );
}

/** 08-7 StoryCard를 9:16 스토리 크기로 그린다. 로고·유닛 SVG를 못 그리면 그 자리를 비우고 나머지만 그린다. */
async function renderCardPng(season: Season): Promise<Blob> {
  const info = SEASONS[season];
  // 한글 웹폰트는 글자 범위별로 나뉘어 있어 그릴 글자로 미리 불러온다.
  const text = `${tx("나는", "I'm")}${info.name}${info.cardColors}${cardFooter()}`;
  await Promise.all([400, 500, 700].map((w) => document.fonts.load(`${w} 16px "Noto Sans KR"`, text))).catch(() => undefined);
  const images = await Promise.all([loadImage(logo), loadImage(info.unit)]);

  const draw = (withImages: boolean) => {
    const canvas = document.createElement("canvas");
    canvas.width = PNG_W;
    canvas.height = PNG_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(tx("이미지를 만들지 못했어요", "Couldn't create the image"));
    ctx.fillStyle = token(info.cardBg);
    ctx.fillRect(0, 0, PNG_W, PNG_H);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const cx = PNG_W / 2;
    // 로고 40 · 나는 24 · 톤 40 · 유닛 96 · 색 20 · 문구 20, 간격 16
    const heights = [40, 24, 40, 96, 20, 20];
    let y = (PNG_H - (heights.reduce((a, b) => a + b, 0) + 16 * (heights.length - 1)) * S) / 2;
    const image = (img: HTMLImageElement | null, size: number) => {
      if (withImages && img) {
        try {
          ctx.drawImage(img, cx - (size * S) / 2, y, size * S, size * S);
        } catch {
          // 그리지 못한 이미지는 건너뛴다.
        }
      }
      y += (size + 16) * S;
    };
    const line = (value: string, weight: number, size: number, lineHeight: number, color: string, spacing = 0) => {
      ctx.font = `${weight} ${size * S}px "Noto Sans KR", sans-serif`;
      ctx.letterSpacing = `${spacing * S}px`;
      ctx.fillStyle = color;
      ctx.fillText(value, cx, y + (lineHeight * S) / 2);
      y += (lineHeight + 16) * S;
    };
    const sub = token("--text-sub");
    image(images[0], 40);
    line(tx("나는", "I'm"), 400, 14, 24, sub);
    line(info.name, 700, 32, 40, token("--ink"), -0.64);
    image(images[1], 96);
    line(info.cardColors, 500, 13, 20, sub);
    line(cardFooter(), 400, 12, 20, sub);
    return canvas;
  };

  try {
    return await toPng(draw(true));
  } catch {
    // SVG 때문에 캔버스를 내보낼 수 없으면 이미지 없이 다시 그린다.
    return toPng(draw(false));
  }
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- 화면 ----

/** #/share — 공유 · 결과 카드 고르기 */
export function SharePicker() {
  const [last] = useLastDiagnosis();
  const [lastSkin] = useLastSkin();
  const [lastBody] = useLastBody();
  const [moodDraft] = useMoodDraft();
  const [beauty, setBeauty] = useState<BeautyId | null>(null);
  const [hasMoodLog, setHasMoodLog] = useState(false);

  useEffect(() => {
    api.beautyId().then(setBeauty, () => setBeauty(null));
    api.moodLogs(1).then((res) => setHasMoodLog(res.items.length > 0), () => undefined);
  }, []);

  const toneId = beauty?.tone?.id ?? last?.response.result.tone_id ?? null;
  const season = isToneId(toneId) ? seasonOf(toneId) : null;
  const hasMood = hasMoodLog || Boolean(moodDraft.log);
  const hasSkin = Boolean(beauty?.skin?.bauman || lastSkin);
  const hasBody = Boolean(beauty?.body_type || lastBody);

  return (
    <>
      <div className="screen screen--with-nav">
        <header className="hub-top">
          <h1 className="t-title-m">{tx("공유", "Share")}</h1>
        </header>
        <div className="body stack-12" style={{ paddingTop: 8 }}>
          <p className="hub-title">{tx("결과 카드 공유하기", "Share your result card")}</p>
          <p className="t-body c-sub">{tx("카드로 저장하거나 친구에게 보낼 수 있어요", "Save it as a card or send it to friends")}</p>
          <HubCard
            step={1}
            title={tx("퍼스널컬러 카드", "Personal color card")}
            desc={
              season
                ? tx(`${SEASONS[season].name} · 팔레트 3색 + 유닛 캐릭터`, `${SEASONS[season].name} · 3-color palette + character`)
                : tx("퍼스널컬러 진단 후 공유할 수 있어요", "Share after your personal color diagnosis")
            }
            iconBg="var(--surface)"
            icon={
              <span className="hub-units">
                {SEASON_ORDER.map((s) => (
                  <SeasonUnit key={s} season={s} size={18} />
                ))}
              </span>
            }
            status={season ? tx("카드 만들기", "Make card") : tx("진단하러 가기", "Diagnose")}
            statusKind={season ? "berry" : "surface"}
            onClick={() => navigate(season ? "/share/me" : "/diagnosis/self/1")}
          />
          <HubCard
            step={2}
            title={tx("감정 기반 카드", "Mood card")}
            desc={tx("오늘 기분 기록 후 공유할 수 있어요", "Share after logging today's mood")}
            iconBg="var(--mood-100)"
            icon={<img src={orb} alt="" width={40} height={40} />}
            status={hasMood ? tx("준비 중", "Coming soon") : tx("기분 기록하기", "Log mood")}
            statusKind="surface"
            onClick={hasMood ? undefined : () => navigate("/mood/start")}
          />
          <HubCard
            step={3}
            title={tx("피부 카드", "Skin card")}
            desc={tx("피부 진단 후 공유할 수 있어요", "Share after your skin diagnosis")}
            iconBg="var(--lilac-100)"
            icon={
              <span className="hub-units hub-units--tiles">
                <span>D</span>
                <span>S</span>
                <span className="c-berry">P</span>
                <span>W</span>
              </span>
            }
            status={hasSkin ? tx("준비 중", "Coming soon") : tx("진단하러 가기", "Diagnose")}
            statusKind="surface"
            onClick={hasSkin ? undefined : () => navigate("/skin")}
          />
          <HubCard
            step={4}
            title={tx("체형 카드", "Body card")}
            desc={tx("체형 진단 후 공유할 수 있어요", "Share after your body type diagnosis")}
            iconBg="var(--coral-100)"
            icon={<img src={basicTee} alt="" width={44} height={44} />}
            status={hasBody ? tx("준비 중", "Coming soon") : tx("진단하러 가기", "Diagnose")}
            statusKind="surface"
            onClick={hasBody ? undefined : () => navigate("/body")}
          />
        </div>
      </div>
      <BottomNav active="share" />
    </>
  );
}

/** #/share/me — 내 퍼스널컬러 결과 카드(Beauty ID, 없으면 마지막 진단 사본) */
export function ShareMe() {
  const [last] = useLastDiagnosis();
  const [beauty, setBeauty] = useState<BeautyId | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    api.beautyId().then(setBeauty, () => setBeauty(null));
  }, []);

  const back = () => navigate("/share");
  const toneId = beauty?.tone?.id ?? last?.response.result.tone_id ?? null;

  if (!isToneId(toneId)) {
    return (
      <div className="screen">
        <NavBar title={tx("결과 카드", "Result card")} onBack={back} />
        {beauty !== undefined && (
          <div className="body stack-16">
            <p className="t-title-l">{tx("아직 진단 결과가 없어요", "No result yet")}</p>
            <p className="t-body c-sub">{tx("질문 4개에 답하면 내 톤을 알려드려요.", "Answer 4 questions to find your tone.")}</p>
            <button type="button" className="btn-primary" onClick={() => navigate("/diagnosis/self/1")}>
              {tx("1분 만에 내 톤 찾기", "Find your tone in 1 min")}
            </button>
          </div>
        )}
      </div>
    );
  }

  const season = seasonOf(toneId);
  const fileName = `tint-theory-${season}.png`;

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await action());
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const saveImage = () =>
    run(async () => {
      saveBlob(await renderCardPng(season), fileName);
      return tx("이미지를 저장했어요", "Image saved");
    });

  const shareStory = () =>
    run(async () => {
      const blob = await renderCardPng(season);
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return null;
        } catch (e) {
          // 사용자가 공유 창을 닫으면 그대로 끝낸다. 그 밖의 실패는 저장으로 넘어간다.
          if ((e as Error).name === "AbortError") return null;
        }
      }
      saveBlob(blob, fileName);
      return tx("이미지를 저장했어요. 스토리에 올려 보세요", "Image saved. Post it to your story");
    });

  const copyLink = () =>
    run(async () => {
      const link = shareLink(toneId);
      try {
        await navigator.clipboard.writeText(link);
        return tx("링크를 복사했어요", "Link copied");
      } catch {
        return tx(`링크를 복사하지 못했어요. ${link}`, `Couldn't copy the link. ${link}`);
      }
    });

  return (
    <div className="screen">
      <NavBar title={tx("결과 카드", "Result card")} onBack={back} />
      <div className="body share-body">
        <StoryCard season={season} />
        <div className="share-actions">
          <button type="button" className="btn-primary share-primary" disabled={busy} onClick={saveImage}>
            {tx("이미지로 저장", "Save as image")}
          </button>
          <div className="row" style={{ gap: 12 }}>
            <button type="button" className="btn-pill grow" disabled={busy} onClick={shareStory}>
              {tx("스토리에 공유", "Share to story")}
            </button>
            <button type="button" className="btn-pill grow" disabled={busy} onClick={copyLink}>
              {tx("링크 복사", "Copy link")}
            </button>
          </div>
          {message && (
            <p className="t-caption c-berry" role="status">
              {message}
            </p>
          )}
          <p className="t-caption c-sub">{tx("공유 카드에는 톤 이름과 색만 들어가요. 얼굴 사진은 포함되지 않아요.", "The card only shows your tone name and colors. No face photo is included.")}</p>
        </div>
      </div>
    </div>
  );
}

/** #/share/card?tone=... — 받은 링크로 여는 읽기 전용 카드. 저장된 데이터나 API 없이 tone 값만으로 그린다. */
export function SharePublic({ tone }: { tone: string | null }) {
  const valid = isToneId(tone);
  return (
    <div className="screen">
      <NavBar title={tx("결과 카드", "Result card")} onBack={() => navigate("/")} />
      <div className="body share-body">
        {valid ? (
          <StoryCard season={seasonOf(tone)} />
        ) : (
          <section className="card card--28 stack-12" style={{ padding: 24 }}>
            <p className="t-title-l">{tx("카드를 찾을 수 없어요", "Card not found")}</p>
            <p className="t-body c-sub">{tx("링크가 잘못되었거나 지원하지 않는 톤이에요.", "The link is invalid or the tone isn't supported.")}</p>
          </section>
        )}
        <div className="share-actions">
          <p className="t-body c-sub">
            {valid
              ? tx("친구가 공유한 결과 카드예요. 내 톤도 찾아보세요.", "A friend shared this result card. Find your own tone too.")
              : tx("나에게 어울리는 톤을 직접 찾아보세요.", "Find the tone that suits you.")}
          </p>
          <button type="button" className="btn-primary share-primary" onClick={() => navigate("/diagnosis/self/1")}>
            {tx("1분 만에 내 톤 찾기", "Find your tone in 1 min")}
          </button>
        </div>
      </div>
    </div>
  );
}
