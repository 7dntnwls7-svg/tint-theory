import { useRoute } from "./lib/router";
import { BodyManual, BodyQuestion, BodyStart } from "./screens/BodyDiagnosis";
import { BodyResult, BodyTee } from "./screens/BodyResult";
import { Cart } from "./screens/Cart";
import { DiagnosisHub } from "./screens/DiagnosisHub";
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
import { RecommendRetry, Selfie } from "./screens/Selfie";
import { SelfQuestion } from "./screens/SelfQuestion";
import { ShareMe, SharePicker, SharePublic } from "./screens/Share";
import { SkinPhoto, SkinQuestion, SkinStart } from "./screens/SkinDiagnosis";
import { SkinMap, SkinResult, SkinRoutine } from "./screens/SkinResult";
import { ToneSelect } from "./screens/ToneSelect";
import { SEASON_ORDER } from "./data/seasons";
import type { Season } from "./api/client";
import { SELF_QUESTIONS } from "./data/selfDiagnosis";
import { SKIN_STEPS } from "./data/skin";
import { BODY_QUESTIONS } from "./data/body";

function Screen({ path }: { path: string }) {
  // 공유 링크(#/share/card?tone=...)만 해시 안의 쿼리를 쓴다.
  const [base, query = ""] = path.split("?");
  if (base === "/share/card") return <SharePublic tone={new URLSearchParams(query).get("tone")} />;
  if (base === "/tone/select") {
    const season = new URLSearchParams(query).get("season");
    return <ToneSelect initial={SEASON_ORDER.includes(season as Season) ? (season as Season) : null} />;
  }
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
    default:
      return <Home />;
  }
}

export function App() {
  const path = useRoute();
  return (
    <div className="device">
      <Screen path={path} />
    </div>
  );
}
