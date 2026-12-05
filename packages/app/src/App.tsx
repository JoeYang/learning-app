import { Home } from "./screens/Home";
import { Library } from "./screens/Library";
import { LookAgain } from "./screens/LookAgain";
import { Progress } from "./screens/Progress";
import { Session } from "./screens/Session";
import { Start } from "./screens/Start";
import { useRoute } from "./useRoute";

export function App() {
  const route = useRoute();
  switch (route.kind) {
    case "start":
      return <Start key={route.item} item={route.item} />;
    case "session":
      return <Session />;
    case "look":
      return (
        <LookAgain
          key={`${route.item}/${String(route.slide)}`}
          item={route.item}
          slide={route.slide}
        />
      );
    case "library":
      return <Library />;
    case "progress":
      return <Progress />;
    case "home":
      return <Home />;
  }
}
