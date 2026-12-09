import { useRoute } from "./lib/router";
import { Cart } from "./screens/Cart";
import { DiagnosisHub } from "./screens/DiagnosisHub";
import { Home } from "./screens/Home";
import { MoodAdded } from "./screens/MoodAdded";
import { MoodHistory } from "./screens/MoodHistory";
import { MoodHome } from "./screens/MoodHome";
import { MoodProduct } from "./screens/MoodProduct";
import { MoodResult } from "./screens/MoodResult";
import { MoodStart } from "./screens/MoodStart";
import { MoodEmotion, MoodFactor, MoodLevel } from "./screens/MoodSteps";
import { Result } from "./screens/Result";
import { SelfQuestion } from "./screens/SelfQuestion";
import { SkinQuestion, SkinStart } from "./screens/SkinDiagnosis";
import { SkinMap, SkinResult, SkinRoutine } from "./screens/SkinResult";
import { SELF_QUESTIONS } from "./data/selfDiagnosis";
import { SKIN_STEPS } from "./data/skin";

function Screen({ path }: { path: string }) {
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
    case "/skin/result":
      return <SkinResult />;
    case "/skin/map":
      return <SkinMap />;
    case "/skin/routine":
      return <SkinRoutine />;
    case "/result":
      return <Result />;
    case "/cart":
      return <Cart />;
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
