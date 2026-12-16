// Figma MOOD PICK C 담기 완료(730:37186).
// 담은 상품과 무드 기록을 서버에서 잇지는 않으므로 '함께 기록해 둘게요' 대신 실제로 저장된 것(무드 기록)만 알린다.
import { NavBar } from "../components/NavBar";
import { emotionLabel, levelInfo } from "../data/mood";
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useMoodDraft } from "../lib/store";

export function MoodAdded() {
  const [draft] = useMoodDraft();
  const log = draft.log;
  const label = log ? levelInfo(log.level ?? draft.level).label : null;

  return (
    <div className="screen mood-screen">
      <NavBar title="" onBack={() => navigate("/mood/result")} />
      <div className="body mood-added">
        <div className="grow" />
        <span className="mood-added__check" aria-hidden>
          ✓
        </span>
        <h2 className="mood-title" style={{ textAlign: "center" }}>
          {tx("장바구니에 담았어요", "Added to your cart")}
        </h2>
        <p className="mood-sub" style={{ textAlign: "center" }}>
          {log ? tx("오늘의 무드 기록은 저장되어 있어요.", "Today’s mood entry is saved.") : tx("담은 상품은 장바구니에서 확인할 수 있어요.", "You can find your items in the cart.")}
          <br />
          {tx("무드 기록에서 기분 흐름을 돌아볼 수 있어요.", "Look back on your mood flow in Mood History.")}
        </p>
        <section className="mood-insight glass-mood" style={{ alignSelf: "stretch" }}>
          <div className="row-between mood-row">
            <span className="c-warm-500">{tx("담은 상품", "Items added")}</span>
            <span className="t-body-b">{draft.added ?? 0}{tx("개", "")}</span>
          </div>
          {log && (
            <div className="row-between mood-row" style={{ gap: 12 }}>
              <span className="c-warm-500 nowrap">{tx("무드 태그", "Mood tags")}</span>
              <span className="row" style={{ gap: 6, minWidth: 0 }}>
                <span className="t-body-b mood-ellipsis">{[label, ...log.emotions.map(emotionLabel)].join(" · ")}</span>
                <span className="mood-saved nowrap">{tx("기록 저장됨", "Saved")}</span>
              </span>
            </div>
          )}
          <div className="row-between mood-row">
            <span className="c-warm-500">{tx("결제", "Checkout")}</span>
            <span className="t-body-b">{tx("올리브영 앱에서 진행", "In the Olive Young app")}</span>
          </div>
        </section>
        <div className="grow" />
        <button type="button" className="btn-mood" onClick={() => navigate("/mood/history")}>
          {tx("무드 기록 보기", "View mood history")}
        </button>
        <button type="button" className="btn-mood btn-mood--glass glass-mood" onClick={() => navigate("/cart")}>
          {tx("장바구니로 이동", "Go to cart")}
        </button>
        <button type="button" className="mood-link" onClick={() => navigate("/")}>
          {tx("홈으로", "Home")}
        </button>
      </div>
    </div>
  );
}
