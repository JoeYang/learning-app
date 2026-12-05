import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";

/** The library: every live item, by track. */
export function Library() {
  return (
    <Screen title="Library" bottom={<TabBar current="library" />}>
      <h1 className="pp-h pp-h--1">Library</h1>
    </Screen>
  );
}
