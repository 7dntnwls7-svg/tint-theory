import { useRoute } from "./lib/router";
import { Cart } from "./screens/Cart";
import { DiagnosisHub } from "./screens/DiagnosisHub";
import { Home } from "./screens/Home";
import { Result } from "./screens/Result";
import { SelfQuestion } from "./screens/SelfQuestion";
import { SELF_QUESTIONS } from "./data/selfDiagnosis";

function Screen({ path }: { path: string }) {
  const self = path.match(/^\/diagnosis\/self\/(\d+)$/);
  if (self) {
    const index = Number(self[1]) - 1;
    if (index >= 0 && index < SELF_QUESTIONS.length) return <SelfQuestion key={index} index={index} />;
  }
  switch (path) {
    case "/diagnosis":
      return <DiagnosisHub />;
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
