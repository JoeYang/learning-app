import type { Screen } from "@joes-learning-app/schema";
import { useSyncExternalStore } from "react";
import { currentScreen, watchScreen } from "./screen";

const subscribe = (onChange: () => void) => watchScreen(window, onChange);
const read = () => currentScreen(window);

/**
 * The screen the app is on: `desktop` from 1024 px wide, the breakpoint of the desktop layout,
 * else `phone`. It changes when the window crosses the breakpoint. A topic whose screen is not
 * this one is folded (`isFolded`). A thin wrapper: the decision is `currentScreen` and the
 * listening `watchScreen`, both tested in `screen.test.ts`.
 */
export function useScreen(): Screen {
  return useSyncExternalStore(subscribe, read);
}
