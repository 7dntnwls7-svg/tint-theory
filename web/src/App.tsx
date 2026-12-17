import { useCallback, useState } from "react";
import { HomePopups } from "./components/HomePopups";
import { Splash } from "./components/Splash";
import { useLang } from "./lib/i18n";
import { useRoute } from "./lib/router";
import { BodyManual, BodyQuestion, BodyStart } from "./screens/BodyDiagnosis";
import { BodyResult, BodyTee } from "./screens/BodyResult";
import { Cart } from "./screens/Cart";
import { DiagnosisHub } from "./screens/DiagnosisHub";
import { Holiday } from "./screens/Holiday";
import { Home } from "./screens/Home";
import { MoodAdded } from "./screens/MoodAdded";
import { MoodHistory } from "./screens/MoodHistory";
import { MoodHome } from "./screens/MoodHome";
import { MoodProduct } from "./screens/MoodProduct";
import { MoodResult } from "./screens/MoodResult";
import { MoodStart } from "./screens/MoodStart";
import { MyBeauty } from "./screens/MyBeauty";
import { MoodEmotion, MoodFactor, MoodLevel } from "./screens/MoodSteps";
import { Result } from "./screens/Result";
import { Search } from "./screens/Search";
import { RecommendRetry, Selfie } from "./screens/Selfie";
import { SelfQuestion } from "./screens/SelfQuestion";
import { ShareMe, SharePicker, SharePublic } from "./screens/Share";
import { SkinPhoto, SkinQuestion, SkinStart } from "./screens/SkinDiagnosis";
import { SkinMap, SkinResult, SkinRoutine } from "./screens/SkinResult";
import { markSeenThisSession, seenThisSession } from "./lib/store";
import { SELF_QUESTIONS } from "./data/selfDiagnosis";
import { SKIN_STEPS } from "./data/skin";
import { BODY_QUESTIONS } from "./data/body";

function Screen({ path }: { path: string }) {
  // 공유 링크(#/share/card?tone=...)만 해시 안의 쿼리를 쓴다.
  const [base, query = ""] = path.split("?");
  if (base === "/share/card") return <SharePublic tone={new URLSearchParams(query).get("tone")} />;
  const self = path.match(/^\/diagnosis\/self\/(\d+)$/);
  if (self) {
    const index = Number(self[1]) - 1;
    if (index >= 0 && index < SELF_QUESTIONS.length) return <SelfQuestion key={index} index={index} />;
  }
  const skin = path.match(/^\/skin\/q\/(\d+)$/);
  if (skin) {
    const index = Number(skin[1]) - 1;
    if (index >= 0 && index < SKIN_STEPS.length) return <SkinQuestion key={index} index={index} />;
  }
  const body = path.match(/^\/body\/q\/(\d+)$/);
  if (body) {
    const index = Number(body[1]) - 1;
    if (index >= 0 && index < BODY_QUESTIONS.length) return <BodyQuestion key={index} index={index} />;
  }
  const moodProduct = path.match(/^\/mood\/product\/(\d+)$/);
  if (moodProduct) return <MoodProduct key={moodProduct[1]} index={Number(moodProduct[1])} />;
  switch (path) {
    case "/mood":
      return <MoodHome />;
    case "/mood/start":
      return <MoodStart />;
    case "/mood/level":
      return <MoodLevel />;
    case "/mood/emotion":
      return <MoodEmotion />;
    case "/mood/factor":
      return <MoodFactor />;
    case "/mood/result":
      return <MoodResult />;
    case "/mood/added":
      return <MoodAdded />;
    case "/mood/history":
      return <MoodHistory />;
    case "/diagnosis":
      return <DiagnosisHub />;
    case "/skin":
      return <SkinStart />;
    case "/skin/photo":
      return <SkinPhoto />;
    case "/skin/result":
      return <SkinResult />;
    case "/skin/map":
      return <SkinMap />;
    case "/skin/routine":
      return <SkinRoutine />;
    case "/body":
      return <BodyStart />;
    case "/body/manual":
      return <BodyManual />;
    case "/body/result":
      return <BodyResult />;
    case "/body/tee":
      return <BodyTee />;
    case "/result":
      return <Result />;
    case "/result/retry":
      return <RecommendRetry />;
    case "/selfie":
      return <Selfie />;
    case "/my":
      return <MyBeauty />;
    case "/cart":
      return <Cart />;
    case "/share":
      return <SharePicker />;
    case "/share/me":
      return <ShareMe />;
    case "/search":
      return <Search />;
    case "/holiday":
      return <Holiday />;
    default:
      return <Home />;
  }
}

export function App() {
  const path = useRoute();
  // 언어가 바뀌면 key로 화면을 새로 그려 tx()·데이터 getter 문구를 모두 바꾼다.
  const [lang] = useLang();
  // 앱을 처음 열어 홈으로 들어올 때만 스플래시(00-1)를 보여 준다. 홈은 뒤에서 미리 그려 데이터를 불러 둔다.
  const [splash, setSplash] = useState(() => path === "/" && !seenThisSession("splashSeen"));
  const endSplash = useCallback(() => {
    markSeenThisSession("splashSeen");
    setSplash(false);
  }, []);
  return (
    <div className="device">
      <Screen key={lang} path={path} />
      {/* 홈 팝업은 스플래시가 끝난 뒤에 띄운다(퍼스널컬러 안내 → 홀리데이 쿠폰). */}
      {path === "/" && !splash && <HomePopups />}
      {splash && <Splash onDone={endSplash} />}
    </div>
  );
}
