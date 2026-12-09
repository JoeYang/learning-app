import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  DESKTOP_QUERY,
  currentScreen,
  isFolded,
  watchScreen,
  type ScreenWindow,
} from "./screen";

/** A window of `width` px whose media queries answer `(min-width: Npx)` as a browser does. */
function windowOf(width: number) {
  const listeners = new Set<() => void>();
  const page = {
    width,
    listeners,
    matchMedia: vi.fn((query: string) => {
      const min = /^\(min-width: (\d+)px\)$/.exec(query);
      if (min === null)
        throw new Error(`a query this fake does not know: ${query}`);
      return {
        get matches() {
          return page.width >= Number(min[1]);
        },
        addEventListener: (_type: "change", listener: () => void) => {
          listeners.add(listener);
        },
        removeEventListener: (_type: "change", listener: () => void) => {
          listeners.delete(listener);
        },
      };
    }),
  };
  return page;
}

describe("currentScreen: the 1024 px breakpoint", () => {
  it.each([
    [320, "phone"],
    [719, "phone"],
    [1023, "phone"],
    [1024, "desktop"],
    [1025, "desktop"],
    [1440, "desktop"],
  ] as const)("is %i px wide: %s", (width, screen) => {
    expect(currentScreen(windowOf(width))).toBe(screen);
  });

  it("is a phone when the browser has no matchMedia", () => {
    expect(currentScreen({})).toBe("phone");
  });

  it("is a phone when matchMedia throws", () => {
    const broken: ScreenWindow = {
      matchMedia: () => {
        throw new Error("no");
      },
    };
    expect(currentScreen(broken)).toBe("phone");
  });

  it("asks the breakpoint that the desktop layout of app.css uses", () => {
    const css = readFileSync(
      join(import.meta.dirname, "..", "styles", "app.css"),
      "utf8",
    );
    expect(DESKTOP_QUERY).toBe("(min-width: 1024px)");
    expect(css).toContain(`@media ${DESKTOP_QUERY} {`);
  });
});

describe("watchScreen", () => {
  it("tells of a change of the breakpoint, and stops when it is stopped", () => {
    const page = windowOf(800);
    const changed = vi.fn();
    const stop = watchScreen(page, changed);
    page.width = 1200;
    for (const listener of page.listeners) listener();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(currentScreen(page)).toBe("desktop");
    stop();
    expect(page.listeners.size).toBe(0);
  });

  it("watches nothing, and stops cleanly, with no matchMedia or a query list that cannot be watched", () => {
    expect(() => {
      watchScreen({}, vi.fn())();
    }).not.toThrow();
    const old: ScreenWindow = { matchMedia: () => ({ matches: true }) };
    expect(() => {
      watchScreen(old, vi.fn())();
    }).not.toThrow();
  });
});

describe("isFolded", () => {
  it.each([
    ["phone", "phone", false],
    ["desktop", "phone", true],
    ["phone", "desktop", true],
    ["desktop", "desktop", false],
  ] as const)(
    "a %s topic on a %s is folded: %s",
    (topicScreen, screen, folded) => {
      expect(isFolded({ screen: topicScreen }, screen)).toBe(folded);
    },
  );
});
