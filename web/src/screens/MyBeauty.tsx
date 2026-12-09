// Figma 11-0 MY 뷰티 홈(564:57161). 프로필은 GET /me/beauty-id, 신상 타일 수는 GET /recommendations가 돌려준 추천 개수(추천 n개)만 쓴다.
// 카탈로그 전체 신상 수가 아니므로 타일에 '추천 n개'로 적고, 후보에 최근 출시 상품이 없으면(candidate_scope=all) 그렇게 밝힌다.
// Figma에는 찜 · 장바구니로 가는 입구가 없어 같은 EntryRow로 하나 더했다.
import { useEffect, useState } from "react";
import iconChevron from "../assets/figma/icon-chevron-entry.svg";
import iconSettings from "../assets/figma/icon-settings.svg";
import visualLip from "../assets/figma/home-product-6.png";
import visualBlusher from "../assets/figma/my-cat-blusher.jpg";
import visualShadow from "../assets/figma/my-cat-shadow.jpg";
import visualSkincare from "../assets/figma/my-cat-skincare.png";
import orbsSpring from "../assets/figma/my-orbs-spring.svg";
import auraLilac from "../assets/figma/skin-aura-lilac.svg";
import auraPink from "../assets/figma/skin-aura-pink.svg";
import { ApiError, api, type BeautyId, type ColorCategory } from "../api/client";
import { BottomNav } from "../components/BottomNav";
import { SeasonUnit } from "../components/SeasonUnit";
import { SKIN_LETTERS } from "../data/skin";
import { SEASONS } from "../data/seasons";
import { navigate } from "../lib/router";
import { useCart, useLastDiagnosis, useWishlist } from "../lib/store";

/** GET /recommendations limit 상한(api/routers/recommendations.py) */
const COLOR_LIMIT = 20;
/** 스킨케어 단계당 상한(services/skincare.MAX_PER_STEP) */
const SKINCARE_PER_STEP = 3;

type TileKey = ColorCategory | "skincare";
type TileState = { kind: "loading" } | { kind: "need" } | { kind: "ok"; count: number; newArrivals: boolean } | { kind: "error" };

const TILES: { key: TileKey; label: string; visual: string; bg: string }[] = [
  { key: "lip", label: "립", visual: visualLip, bg: "var(--berry-100)" },
  { key: "blusher", label: "블러셔", visual: visualBlusher, bg: "var(--berry-100)" },
  { key: "eyeshadow", label: "섀도우", visual: visualShadow, bg: "var(--line)" },
  { key: "skincare", label: "스킨케어", visual: visualSkincare, bg: "var(--line)" },
];

export function MyBeauty() {
  /** undefined: 불러오는 중, null: 진단 기록 없음(409) */
  const [beauty, setBeauty] = useState<BeautyId | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [tiles, setTiles] = useState<Record<TileKey, TileState>>({
    lip: { kind: "loading" },
    blusher: { kind: "loading" },
    eyeshadow: { kind: "loading" },
    skincare: { kind: "loading" },
  });
  const [lastDiagnosis] = useLastDiagnosis();
  const cart = useCart();
  const wishlist = useWishlist();

  useEffect(() => {
    api.beautyId().then(setBeauty, (e: Error) => {
      setBeauty(null);
      setError(e.message);
    });
  }, []);

  const tone = beauty?.tone ?? null;
  const bauman = beauty?.skin?.bauman ?? null;

  useEffect(() => {
    if (beauty === undefined) return;
    let active = true;
    const set = (key: TileKey, state: TileState) => active && setTiles((prev) => ({ ...prev, [key]: state }));
    const fail = (key: TileKey) => (e: unknown) => set(key, e instanceof ApiError && e.status === 409 ? { kind: "need" } : { kind: "error" });
    for (const key of ["lip", "blusher", "eyeshadow"] as const) {
      // 톤 진단 전이면 서버가 409를 주므로 부르지 않는다.
      if (!tone) set(key, { kind: "need" });
      else
        api.recommendations(COLOR_LIMIT, "tone", key).then(
          (r) => set(key, { kind: "ok", count: r.items.length, newArrivals: r.candidate_scope !== "all" }),
          fail(key),
        );
    }
    if (!bauman) set("skincare", { kind: "need" });
    else
      api.skincareRoutine(SKINCARE_PER_STEP).then(
        (r) => set("skincare", { kind: "ok", count: r.steps.reduce((sum, step) => sum + step.items.length, 0), newArrivals: false }),
        fail("skincare"),
      );
    return () => {
      active = false;
    };
  }, [beauty, tone, bauman]);

  const tileSub = (key: TileKey, state: TileState) => {
    if (key === "skincare") return bauman ? `${bauman} 매칭` : "피부 진단 전";
    if (!tone) return "퍼스널컬러 진단 전";
    if (state.kind === "ok" && !state.newArrivals) return "신상 없음 · 전체 상품";
    return `${SEASONS[tone.season].name} 호수`;
  };
  const tileCount = (state: TileState) => {
    if (state.kind === "ok") return `추천 ${state.count}개`;
    if (state.kind === "need") return "진단 전";
    if (state.kind === "error") return "확인 불가";
    return "…";
  };

  return (
    <>
      <div className="screen screen--with-nav my-screen">
        <img src={auraLilac} alt="" className="my-aura" />
        <img src={auraPink} alt="" className="my-aura" />
        <header className="topnav my-topnav">
          <h1 className="my-title">MY 뷰티</h1>
          <button type="button" aria-label="설정" className="is-pending" title="다음 단계에서 연결해요">
            <img src={iconSettings} alt="" width={24} height={24} />
          </button>
        </header>
        <div className="body stack-24 my-body">
          <section className="my-profile">
            <p className="t-caption-b c-sub">내 뷰티 프로필</p>
            <div className="my-pair">
              <div className="my-cell">
                {tone ? (
                  <>
                    {tone.season === "spring" ? (
                      <img src={orbsSpring} alt="" width={62} height={26} />
                    ) : (
                      <SeasonUnit season={tone.season} size={26} />
                    )}
                    <p className="t-title-s nowrap">{SEASONS[tone.season].name}</p>
                    <p className="t-micro nowrap">퍼스널컬러{lastDiagnosis?.response.method === "self" ? " · 셀프 진단" : ""}</p>
                  </>
                ) : (
                  <>
                    <p className="t-title-s nowrap">{beauty === undefined ? "불러오는 중" : "아직 진단 전"}</p>
                    <p className="t-micro nowrap">퍼스널컬러 · 질문 4개</p>
                  </>
                )}
                <button type="button" className="my-cell__tap t-micro-m" onClick={() => navigate("/diagnosis/self/1")}>
                  {tone ? "수정 ›" : "진단하기 ›"}
                </button>
              </div>
              <button type="button" className="my-cell" onClick={() => navigate("/skin")}>
                {bauman ? (
                  <>
                    <span className="my-letters" aria-hidden>
                      {[...bauman].map((letter, i) => (
                        <span key={i}>{letter}</span>
                      ))}
                    </span>
                    <span className="my-code">{bauman}</span>
                    <span className="t-micro nowrap">{[...bauman].map((letter) => SKIN_LETTERS[letter]?.short ?? letter).join("·")}</span>
                  </>
                ) : (
                  <>
                    <span className="t-title-s nowrap">{beauty === undefined ? "불러오는 중" : "아직 진단 전"}</span>
                    <span className="t-micro nowrap">피부 · 바우만 16타입</span>
                  </>
                )}
                <span className="t-micro-m">{bauman ? "수정 ›" : "진단하기 ›"}</span>
              </button>
            </div>
          </section>
          {error && <p className="error-box">{error}</p>}

          <EntryRow title="찜 · 장바구니" desc={`찜 ${wishlist.items.length}개 · 장바구니 ${cart.items.length}개`} onClick={() => navigate("/cart")} />

          <p className="t-subhead">진단 더 해보기</p>
          <div className="stack-12">
            <EntryRow title="피부 타입 진단" desc="바우만 16타입 · 4단계 → 맞춤 스킨케어" onClick={() => navigate("/skin")} />
            <EntryRow title="피부타입별 통합 랭킹" desc="화해 · 글로우픽 순위를 한눈에" />
            <EntryRow title="체형별 스타일" desc="골격 3타입 → 맞춤 기본 티 · 질문 5개" onClick={() => navigate("/body")} />
          </div>

          <div className="row-between">
            <p className="t-subhead nowrap">나에게 맞춘 신상</p>
            <p className="t-caption c-muted nowrap">추천 결과 기준</p>
          </div>
          <div className="my-tiles">
            {TILES.map((tile) => {
              const state = tiles[tile.key];
              const content = (
                <>
                  <span className="my-tile__visual" style={{ background: tile.bg }}>
                    <img src={tile.visual} alt="" />
                  </span>
                  <span className="row-between" style={{ gap: 4 }}>
                    <span className="grow my-tile__text">
                      <span className="t-subhead nowrap">{tile.label}</span>
                      <span className="t-micro c-sub">{tileSub(tile.key, state)}</span>
                    </span>
                    <span className="my-count">{tileCount(state)}</span>
                  </span>
                </>
              );
              // Figma에서 링크가 있는 타일은 스킨케어(10-5)뿐이다.
              return tile.key === "skincare" ? (
                <button key={tile.key} type="button" className="my-tile" onClick={() => navigate(bauman ? "/skin/routine" : "/skin")}>
                  {content}
                </button>
              ) : (
                <div key={tile.key} className="my-tile">
                  {content}
                </div>
              );
            })}
          </div>
          <p className="note">색조는 옵션(호수)명, 스킨케어는 상품명 효능 키워드로 자동 분류했어요. 실제 색상·성분은 상품 페이지에서 확인해 주세요.</p>
        </div>
      </div>
      <BottomNav active="profile" />
    </>
  );
}

/** Figma 'EntryRow'(459:11432): 제목 + 한 줄 설명 + 화살표. onClick이 없으면 연결 전(is-pending)으로 둔다. */
function EntryRow({ title, desc, onClick }: { title: string; desc: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      className={`entry-row${onClick ? "" : " is-pending"}`}
      onClick={onClick}
      disabled={!onClick}
      title={onClick ? undefined : "다음 단계에서 연결해요"}
    >
      <span className="grow entry-row__text">
        <span className="t-subhead nowrap">{title}</span>
        <span className="t-caption c-sub">{desc}</span>
      </span>
      <img src={iconChevron} alt="" className="icon-20" />
    </button>
  );
}
