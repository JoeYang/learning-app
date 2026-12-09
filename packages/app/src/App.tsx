import type { ReactNode } from "react";
import { TodayAside } from "./components/TodayAside";
import { Home } from "./screens/Home";
import { Library } from "./screens/Library";
import { LookAgain } from "./screens/LookAgain";
import { Progress } from "./screens/Progress";
import { Session } from "./screens/Session";
import { Settings } from "./screens/Settings";
import { Start } from "./screens/Start";
import { TopicPage } from "./screens/TopicPage";
import { useRoute } from "./useRoute";

/**
 * The two-pane layout (Figure 2): from 720 px wide, today's list sits beside the session and
 * look screens. Below that the aside is hidden and the screens stand alone.
 */
function TwoPane({ children }: { children: ReactNode }) {
  return (
    <div className="twopane">
      <TodayAside />
      <div className="twopane__main">{children}</div>
    </div>
  );
}

export function App() {
  const route = useRoute();
  switch (route.kind) {
    case "start":
      return <Start key={route.item} item={route.item} />;
    case "session":
      return (
        <TwoPane>
          <Session />
        </TwoPane>
      );
    case "look":
      return (
        <TwoPane>
          <LookAgain
            key={`${route.item}/${String(route.slide)}`}
            item={route.item}
            slide={route.slide}
          />
        </TwoPane>
      );
    case "library":
      return <Library />;
    case "topic":
      return <TopicPage id={route.topic} />;
    case "progress":
      return <Progress />;
    case "settings":
      return <Settings />;
    case "home":
      return <Home />;
  }
}
