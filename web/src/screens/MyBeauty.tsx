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
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useCart, useLastDiagnosis, useWishlist } from "../lib/store";

/** GET /recommendations limit 상한(api/routers/recommendations.py) */
const COLOR_LIMIT = 20;
/** 스킨케어 단계당 상한(services/skincare.MAX_PER_STEP) */
const SKINCARE_PER_STEP = 3;

type TileKey = ColorCategory | "skincare";
type TileState = { kind: "loading" } | { kind: "need" } | { kind: "ok"; count: number; newArrivals: boolean } | { kind: "error" };

// label은 getter라 그릴 때마다 현재 언어로 평가된다.
const TILES: { key: TileKey; label: string; visual: string; bg: string }[] = [
  { key: "lip", get label() { return tx("립", "Lip"); }, visual: visualLip, bg: "var(--berry-100)" },
  { key: "blusher", get label() { return tx("블러셔", "Blush"); }, visual: visualBlusher, bg: "var(--berry-100)" },
  { key: "eyeshadow", get label() { return tx("섀도우", "Shadow"); }, visual: visualShadow, bg: "var(--line)" },
  { key: "skincare", get label() { return tx("스킨케어", "Skincare"); }, visual: visualSkincare, bg: "var(--line)" },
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
    if (key === "skincare") return bauman ? tx(`${bauman} 매칭`, `${bauman} match`) : tx("피부 진단 전", "Skin test not done");
    if (!tone) return tx("퍼스널컬러 진단 전", "Color test not done");
    if (state.kind === "ok" && !state.newArrivals) return tx("신상 없음 · 전체 상품", "No new arrivals · all products");
    return tx(`${SEASONS[tone.season].name} 호수`, `${SEASONS[tone.season].name} shades`);
  };
  const tileCount = (state: TileState) => {
    if (state.kind === "ok") return tx(`추천 ${state.count}개`, `${state.count} picks`);
    if (state.kind === "need") return tx("진단 전", "Not done");
    if (state.kind === "error") return tx("확인 불가", "Unavailable");
    return "…";
  };

  return (
    <>
      <div className="screen screen--with-nav my-screen">
        <img src={auraLilac} alt="" className="my-aura" />
        <img src={auraPink} alt="" className="my-aura" />
        <header className="topnav my-topnav">
          <h1 className="my-title">{tx("MY 뷰티", "MY Beauty")}</h1>
          <button type="button" aria-label={tx("설정", "Settings")} className="is-pending" title={tx("다음 단계에서 연결해요", "Coming in the next step")}>
            <img src={iconSettings} alt="" width={24} height={24} />
          </button>
        </header>
        <div className="body stack-24 my-body">
          <section className="my-profile">
            <p className="t-caption-b c-sub">{tx("내 뷰티 프로필", "My beauty profile")}</p>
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
                    <p className="t-micro nowrap">{tx("퍼스널컬러", "Personal color")}{lastDiagnosis?.response.method === "self" ? tx(" · 셀프 진단", " · Self test") : ""}</p>
                  </>
                ) : (
                  <>
                    <p className="t-title-s nowrap">{beauty === undefined ? tx("불러오는 중", "Loading") : tx("아직 진단 전", "Not tested")}</p>
                    <p className="t-micro nowrap">{tx("퍼스널컬러 · 질문 4개", "Color · 4 Qs")}</p>
                  </>
                )}
                <button type="button" className="my-cell__tap t-micro-m" onClick={() => navigate("/diagnosis/self/1")}>
                  {tone ? tx("수정 ›", "Edit ›") : tx("진단하기 ›", "Test ›")}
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
                    <span className="t-title-s nowrap">{beauty === undefined ? tx("불러오는 중", "Loading") : tx("아직 진단 전", "Not tested")}</span>
                    <span className="t-micro nowrap">{tx("피부 · 바우만 16타입", "Skin · Baumann 16")}</span>
                  </>
                )}
                <span className="t-micro-m">{bauman ? tx("수정 ›", "Edit ›") : tx("진단하기 ›", "Test ›")}</span>
              </button>
            </div>
          </section>
          {error && <p className="error-box">{error}</p>}

          <EntryRow title={tx("찜 · 장바구니", "Wishlist · Cart")} desc={tx(`찜 ${wishlist.items.length}개 · 장바구니 ${cart.items.length}개`, `Wishlist ${wishlist.items.length} · Cart ${cart.items.length}`)} onClick={() => navigate("/cart")} />

          <p className="t-subhead">{tx("진단 더 해보기", "More tests")}</p>
          <div className="stack-12">
            <EntryRow title={tx("피부 타입 진단", "Skin type test")} desc={tx("바우만 16타입 · 4단계 → 맞춤 스킨케어", "Baumann 16 types · 4 steps → your skincare")} onClick={() => navigate("/skin")} />
            <EntryRow title={tx("피부타입별 통합 랭킹", "Rankings by skin type")} desc={tx("화해 · 글로우픽 순위를 한눈에", "Hwahae · Glowpick ranks at a glance")} />
            <EntryRow title={tx("체형별 스타일", "Style by body type")} desc={tx("골격 3타입 → 맞춤 기본 티 · 질문 5개", "3 frame types → your best basic tee · 5 questions")} onClick={() => navigate("/body")} />
          </div>

          <div className="row-between">
            <p className="t-subhead nowrap">{tx("나에게 맞춘 신상", "New for you")}</p>
            <p className="t-caption c-muted nowrap">{tx("추천 결과 기준", "Based on your picks")}</p>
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
          <p className="note">{tx("색조는 옵션(호수)명, 스킨케어는 상품명 효능 키워드로 자동 분류했어요. 실제 색상·성분은 상품 페이지에서 확인해 주세요.", "Makeup is sorted by shade name, skincare by benefit keywords in the product name. Please check actual colors and ingredients on the product page.")}</p>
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
      title={onClick ? undefined : tx("다음 단계에서 연결해요", "Coming in the next step")}
    >
      <span className="grow entry-row__text">
        <span className="t-subhead nowrap">{title}</span>
        <span className="t-caption c-sub">{desc}</span>
      </span>
      <img src={iconChevron} alt="" className="icon-20" />
    </button>
  );
}
