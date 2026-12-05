import { Home } from "./screens/Home";
import { LookAgain } from "./screens/LookAgain";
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
    case "home":
      return <Home />;
  }
}
