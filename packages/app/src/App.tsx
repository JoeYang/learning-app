import { Home } from "./screens/Home";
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
    case "home":
    case "look":
      return <Home />;
  }
}
