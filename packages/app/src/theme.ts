import type { Theme } from "@joes-learning-app/schema";

/** The key in localStorage that holds the choice of the person: `day` or `night`. */
export const THEME_KEY = "study.theme";

/** What the theme code needs from the browser, so that a test can give it fakes. */
export interface ThemeEnv {
  /** localStorage, or null when the browser has none or will not give it (private mode). */
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  /** Whether the system asks for the dark scheme, or null when there is no matchMedia. */
  prefersDark: (() => boolean) | null;
  /** The root element of the page: it gets `data-theme`. */
  root: {
    setAttribute(name: string, value: string): void;
    getAttribute(name: string): string | null;
  };
}

/** The part of `window` that `browserEnv` reads. */
export interface WindowLike {
  readonly localStorage?: Pick<Storage, "getItem" | "setItem">;
  readonly matchMedia?: (query: string) => { matches: boolean };
  readonly document: { documentElement: ThemeEnv["root"] };
}

/** The environment of the page. Reading `localStorage` can throw, so that is caught here. */
export function browserEnv(win: WindowLike): ThemeEnv {
  let storage: ThemeEnv["storage"];
  try {
    storage = win.localStorage ?? null;
  } catch {
    storage = null;
  }
  const media = win.matchMedia?.bind(win);
  return {
    storage,
    prefersDark:
      media === undefined
        ? null
        : () => media("(prefers-color-scheme: dark)").matches,
    root: win.document.documentElement,
  };
}

const isTheme = (value: unknown): value is Theme =>
  value === "day" || value === "night";

/** The choice the person saved, or null: none, a value that is not a theme, or storage that fails. */
export function savedTheme(env: ThemeEnv): Theme | null {
  try {
    const value = env.storage?.getItem(THEME_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null;
  }
}

/** The theme of the system: Night when it asks for dark, else Day (also with no matchMedia). */
export function systemTheme(env: ThemeEnv): Theme {
  try {
    return env.prefersDark?.() === true ? "night" : "day";
  } catch {
    return "day";
  }
}

/** The saved choice, or else the system's theme. */
export function currentTheme(env: ThemeEnv): Theme {
  return savedTheme(env) ?? systemTheme(env);
}

/** Sets `data-theme` on the root element. The Preprint tokens switch on it. */
export function applyTheme(env: ThemeEnv, theme: Theme): void {
  env.root.setAttribute("data-theme", theme);
}

/** The theme that is on the page now, or the current one when none has been applied. */
export function appliedTheme(env: ThemeEnv): Theme {
  const applied = env.root.getAttribute("data-theme");
  return isTheme(applied) ? applied : currentTheme(env);
}

/** Applies the current theme. It runs before the first render, so the page never flashes. */
export function initTheme(env: ThemeEnv): Theme {
  const theme = currentTheme(env);
  applyTheme(env, theme);
  return theme;
}

/**
 * Switches Day and Night with one call: applies the other theme and saves it. When the browser
 * will not save it, the page still switches, and `saved` is false.
 */
export function toggleTheme(env: ThemeEnv): { theme: Theme; saved: boolean } {
  const theme: Theme = appliedTheme(env) === "night" ? "day" : "night";
  applyTheme(env, theme);
  try {
    if (env.storage === null) return { theme, saved: false };
    env.storage.setItem(THEME_KEY, theme);
    return { theme, saved: true };
  } catch {
    return { theme, saved: false };
  }
}
