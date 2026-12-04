import { Home } from "./screens/Home";
import { useRoute } from "./useRoute";

export function App() {
  const route = useRoute();
  switch (route.kind) {
    case "home":
    case "start":
    case "session":
    case "look":
      return <Home />;
  }
}
