import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";

/** The progress screen: what this phone has finished. */
export function Progress() {
  return (
    <Screen title="Progress" bottom={<TabBar current="progress" />}>
      <h1 className="pp-h pp-h--1">Progress</h1>
    </Screen>
  );
}
