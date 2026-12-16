// Figma 'Nav / Bottom'(564:58339): 글래스 알약 + 활성 탭 잉크 알약
import { tx } from "../lib/i18n";
import { navigate } from "../lib/router";

export type Tab = "home" | "diagnosis" | "result" | "share" | "profile";

// label은 getter라 그릴 때마다 현재 언어로 평가된다.
const TABS: { key: Tab; label: string; path: string; en?: boolean }[] = [
  { key: "home", get label() { return tx("홈", "Home"); }, path: "/" },
  { key: "diagnosis", get label() { return tx("진단", "Test"); }, path: "/diagnosis" },
  { key: "result", get label() { return tx("결과", "Result"); }, path: "/result" },
  { key: "share", get label() { return tx("공유", "Share"); }, path: "/share" },
  { key: "profile", get label() { return tx("내 프로필", "Profile"); }, path: "/my", en: true },
];

export function BottomNav({ active }: { active: Tab }) {
  return (
    <nav className="bottom-nav glass" aria-label={tx("하단 메뉴", "Bottom menu")}>
      {TABS.map((tab) => (
        <button
          key={tab.key}
          type="button"
          className={[
            "bottom-nav__tab",
            tab.en ? "bottom-nav__tab--en" : "",
            tab.key === active ? "bottom-nav__tab--active" : "",
          ].join(" ")}
          aria-current={tab.key === active ? "page" : undefined}
          onClick={() => navigate(tab.path)}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
