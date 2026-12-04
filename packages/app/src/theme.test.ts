import { describe, expect, it } from "vitest";
import {
  THEME_KEY,
  appliedTheme,
  applyTheme,
  browserEnv,
  currentTheme,
  initTheme,
  savedTheme,
  systemTheme,
  toggleTheme,
  type ThemeEnv,
} from "./theme";

interface FakeOptions {
  saved?: string;
  dark?: boolean;
  /** `null` means the browser has no localStorage. */
  storage?: "ok" | "none" | "get throws" | "set throws";
  media?: "ok" | "none" | "throws";
}

/** An environment with fakes for localStorage, matchMedia and the root element. */
function fake(options: FakeOptions = {}) {
  const store = new Map<string, string>();
  if (options.saved !== undefined) store.set(THEME_KEY, options.saved);
  const attributes = new Map<string, string>();
  const mode = options.storage ?? "ok";
  const env: ThemeEnv = {
    storage:
      mode === "none"
        ? null
        : {
            getItem(key) {
              if (mode === "get throws") throw new Error("SecurityError");
              return store.get(key) ?? null;
            },
            setItem(key, value) {
              if (mode === "set throws") throw new Error("QuotaExceededError");
              store.set(key, value);
            },
          },
    prefersDark:
      options.media === "none"
        ? null
        : () => {
            if (options.media === "throws") throw new Error("no matchMedia");
            return options.dark ?? false;
          },
    root: {
      setAttribute: (name, value) => attributes.set(name, value),
      getAttribute: (name) => attributes.get(name) ?? null,
    },
  };
  return { env, store, attributes };
}

describe("the default theme follows the system", () => {
  it("is Night when the system is dark", () => {
    expect(currentTheme(fake({ dark: true }).env)).toBe("night");
  });

  it("is Day when the system is light", () => {
    expect(currentTheme(fake({ dark: false }).env)).toBe("day");
  });

  it("is Day when matchMedia is missing", () => {
    expect(systemTheme(fake({ media: "none" }).env)).toBe("day");
  });

  it("is Day when matchMedia throws", () => {
    expect(systemTheme(fake({ media: "throws" }).env)).toBe("day");
  });
});

describe("a saved choice", () => {
  it.each([
    ["day", true, "day"],
    ["night", false, "night"],
  ])("beats the system: saved %s, system dark %s", (saved, dark, expected) => {
    expect(currentTheme(fake({ saved, dark }).env)).toBe(expected);
  });

  it.each(["", "dark", "Night", "blue", "null", "undefined", " night"])(
    "is ignored when it is %j",
    (saved) => {
      const { env } = fake({ saved, dark: true });
      expect(savedTheme(env)).toBeNull();
      expect(currentTheme(env)).toBe("night");
    },
  );

  it("is ignored when localStorage is missing, and the system decides", () => {
    expect(currentTheme(fake({ storage: "none", dark: true }).env)).toBe(
      "night",
    );
  });

  it("is ignored when localStorage throws on a read, and nothing is thrown", () => {
    const { env } = fake({ storage: "get throws", dark: true });
    expect(() => savedTheme(env)).not.toThrow();
    expect(currentTheme(env)).toBe("night");
  });
});

describe("applyTheme and initTheme", () => {
  it("sets data-theme on the root", () => {
    const { env, attributes } = fake();
    applyTheme(env, "night");
    expect(attributes.get("data-theme")).toBe("night");
    applyTheme(env, "day");
    expect(attributes.get("data-theme")).toBe("day");
  });

  it("applies the default before anything is shown, and saves nothing", () => {
    const { env, attributes, store } = fake({ dark: true });
    expect(initTheme(env)).toBe("night");
    expect(attributes.get("data-theme")).toBe("night");
    expect(store.size).toBe(0);
  });

  it("applies a saved choice", () => {
    const { env, attributes } = fake({ saved: "day", dark: true });
    expect(initTheme(env)).toBe("day");
    expect(attributes.get("data-theme")).toBe("day");
  });

  it("reads back the theme that is applied", () => {
    const { env } = fake({ dark: true });
    expect(appliedTheme(env)).toBe("night");
    applyTheme(env, "day");
    expect(appliedTheme(env)).toBe("day");
  });
});

describe("toggleTheme", () => {
  it("turns Night on in one call, applies it and saves it", () => {
    const { env, attributes, store } = fake({ dark: false });
    initTheme(env);
    expect(toggleTheme(env)).toEqual({ theme: "night", saved: true });
    expect(attributes.get("data-theme")).toBe("night");
    expect(store.get(THEME_KEY)).toBe("night");
  });

  it("turns it off again", () => {
    const { env, store } = fake({ saved: "night" });
    initTheme(env);
    expect(toggleTheme(env)).toEqual({ theme: "day", saved: true });
    expect(store.get(THEME_KEY)).toBe("day");
  });

  it("starts from the system theme when nothing is applied yet", () => {
    const { env } = fake({ dark: true });
    expect(toggleTheme(env).theme).toBe("day");
  });

  it("keeps the choice for the next visit", () => {
    const first = fake({ dark: false });
    toggleTheme(first.env);
    const next = fake({ saved: first.store.get(THEME_KEY) ?? "", dark: false });
    expect(initTheme(next.env)).toBe("night");
  });

  it("still switches when the choice cannot be saved, and says so", () => {
    const { env, attributes } = fake({ storage: "set throws" });
    expect(() => toggleTheme(env)).not.toThrow();
    expect(attributes.get("data-theme")).toBe("night");
    expect(toggleTheme(env)).toEqual({ theme: "day", saved: false });
  });

  it("still switches when localStorage is missing", () => {
    const { env, attributes } = fake({ storage: "none" });
    expect(toggleTheme(env)).toEqual({ theme: "night", saved: false });
    expect(attributes.get("data-theme")).toBe("night");
  });
});

describe("browserEnv", () => {
  const attributes = new Map<string, string>();
  const root = {
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    getAttribute: (name: string) => attributes.get(name) ?? null,
  };

  it("has no storage when reading window.localStorage throws", () => {
    const win = {
      get localStorage(): Storage {
        throw new Error("SecurityError");
      },
      matchMedia: () => ({ matches: true }),
      document: { documentElement: root },
    };
    const env = browserEnv(win);
    expect(env.storage).toBeNull();
    expect(currentTheme(env)).toBe("night");
  });

  it("has no media query when matchMedia is missing", () => {
    const env = browserEnv({
      localStorage: {
        getItem: () => null,
        setItem: () => undefined,
      },
      document: { documentElement: root },
    });
    expect(env.prefersDark).toBeNull();
    expect(currentTheme(env)).toBe("day");
  });

  it("asks for the dark colour scheme", () => {
    const asked: string[] = [];
    const env = browserEnv({
      matchMedia: (query: string) => {
        asked.push(query);
        return { matches: true };
      },
      document: { documentElement: root },
    });
    expect(env.prefersDark?.()).toBe(true);
    expect(asked).toEqual(["(prefers-color-scheme: dark)"]);
  });
});
