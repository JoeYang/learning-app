import type { Screen, Topic } from "@joes-learning-app/schema";

/**
 * Where the desktop layout starts: the breakpoint of "The desktop layout" in `styles/app.css`.
 * A test checks that the CSS asks the same query.
 */
export const DESKTOP_QUERY = "(min-width: 1024px)";

/** The part of a media query list that the screen reads. An old one may have no listeners. */
interface ScreenQuery {
  readonly matches: boolean;
  addEventListener?(type: "change", listener: () => void): void;
  removeEventListener?(type: "change", listener: () => void): void;
}

/** The part of `window` that the screen reads, so that a test can give a fake. */
export interface ScreenWindow {
  readonly matchMedia?: (query: string) => ScreenQuery;
}

/** The desktop query list, or null when the browser has none or refuses it. */
function query(win: ScreenWindow): ScreenQuery | null {
  try {
    return win.matchMedia?.(DESKTOP_QUERY) ?? null;
  } catch {
    return null;
  }
}

/** The screen the app is on now: `desktop` from 1024 px wide, else `phone` (also with no matchMedia). */
export function currentScreen(win: ScreenWindow): Screen {
  return query(win)?.matches === true ? "desktop" : "phone";
}

/** Calls `onChange` when the window crosses the breakpoint. Returns the function that stops it. */
export function watchScreen(
  win: ScreenWindow,
  onChange: () => void,
): () => void {
  const list = query(win);
  list?.addEventListener?.("change", onChange);
  return () => {
    list?.removeEventListener?.("change", onChange);
  };
}

/**
 * Whether a topic is folded on this screen: a desktop topic on a phone, or a phone topic on a
 * desktop. A folded topic can still be opened.
 */
export function isFolded(
  topic: Pick<Topic, "screen">,
  screen: Screen,
): boolean {
  return topic.screen !== screen;
}
