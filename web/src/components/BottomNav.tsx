// Figma 'Nav / Bottom'(564:58339): 글래스 알약 + 활성 탭 잉크 알약
import { navigate } from "../lib/router";

export type Tab = "home" | "diagnosis" | "result" | "share" | "profile";

const TABS: { key: Tab; label: string; path: string; en?: boolean }[] = [
  { key: "home", label: "홈", path: "/" },
  { key: "diagnosis", label: "진단", path: "/diagnosis" },
  { key: "result", label: "결과", path: "/result" },
  { key: "share", label: "공유", path: "/share" },
  // 한글 라벨이라 영문 글꼴(--font-en)을 쓰지 않고 다른 탭과 같은 글꼴로 둔다.
  { key: "profile", label: "내 프로필", path: "/my" },
];

export function BottomNav({ active }: { active: Tab }) {
  return (
    <nav className="bottom-nav glass" aria-label="하단 메뉴">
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
