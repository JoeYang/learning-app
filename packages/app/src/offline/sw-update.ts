import type { Route } from "../route";

/**
 * Whether a waiting version of the app may be applied (the page reloads) on this screen. It
 * may only on Home: a reload in the middle of a session, a look at a slide, or the start of
 * one would break what the person is doing (design 5.3). Pure.
 */
export function mayApplyUpdate(route: Route): boolean {
  return route.kind === "home";
}

/** How long a waiting version may take to take over before the app starts on the old one. */
export const TAKE_OVER_TIMEOUT_MS = 3000;

/** What `applyWaitingAtStart` uses of the page: given, so that a test can fake it. */
export interface StartUpdateDeps {
  /** The screen the page opens on. */
  readonly route: Route;
  readonly container: {
    /** The worker in control of the page, or null. */
    readonly controller: unknown;
    getRegistration(): Promise<
      | { readonly waiting: { postMessage(message: unknown): void } | null }
      | undefined
    >;
    addEventListener(type: "controllerchange", listener: () => void): void;
  };
  readonly setTimeout: (callback: () => void, ms: number) => unknown;
  readonly reload: () => void;
  /**
   * Called when the new worker takes over after all, once the start has timed out: a
   * `SKIP_WAITING` that was sent cannot be taken back. The page then runs the old build under
   * the new worker, and must reload on it when that is safe.
   */
  readonly onLateTakeOver?: () => void;
}

/**
 * Reloads the page on a new version that has taken over it, but only on a screen where a
 * reload breaks nothing (`mayApplyUpdate`: Home). On any other screen the reload waits for
 * the next address that allows it.
 */
export interface ReloadWhenSafe {
  /** A new version took over the page: reload now if the screen allows it, else later. */
  needReload(): void;
  /** The address changed: reload now if a reload waits and the new screen allows it. */
  routeChanged(): void;
}

/** What `ReloadWhenSafe` uses of the page: given, so that a test can fake it. */
export interface ReloadWhenSafeDeps {
  /** The screen the page is on now. */
  readonly route: () => Route;
  readonly reload: () => void;
}

/**
 * Applies a waiting version at the start of the page, before the app runs, when it opens on
 * Home: it tells the waiting worker to take over (`SKIP_WAITING`) and reloads the page on it.
 * It is done before the app starts because a request that the page makes while the new worker
 * takes over can hold the take-over up in Chromium, for minutes: the old worker gets a fetch
 * event in the middle of it. Before the app starts, the page makes none. `reloading`: the page
 * reloads on the new version. `none`: nothing waits, the screen is not Home, or no worker controls
 * the page. `timed-out`: the new version did not take over within `TAKE_OVER_TIMEOUT_MS`, and the
 * app starts on the old one. The message cannot be taken back, so the new version may still take
 * over later: that is passed to `onLateTakeOver`, which reloads only on a safe screen
 * (`reloadWhenSafe`). It never throws.
 */
export async function applyWaitingAtStart(
  deps: StartUpdateDeps,
): Promise<"reloading" | "none" | "timed-out"> {
  if (!mayApplyUpdate(deps.route) || deps.container.controller === null) {
    return "none";
  }
  const waiting = await deps.container.getRegistration().then(
    (registration) => registration?.waiting ?? null,
    () => null,
  );
  if (waiting === null) return "none";
  let timedOut = false;
  const tookOver = new Promise<boolean>((resolve) => {
    deps.container.addEventListener("controllerchange", () => {
      // After the timeout the app runs: the take-over is passed on, never a reload from here.
      if (timedOut) deps.onLateTakeOver?.();
      else resolve(true);
    });
    deps.setTimeout(() => {
      timedOut = true;
      resolve(false);
    }, TAKE_OVER_TIMEOUT_MS);
  });
  waiting.postMessage({ type: "SKIP_WAITING" });
  if (!(await tookOver)) return "timed-out";
  deps.reload();
  return "reloading";
}

/**
 * Reloads the page on a new version that has taken over it, only where a reload breaks nothing
 * (`mayApplyUpdate`: Home); elsewhere, at the next address that allows it. It reloads once.
 */
export function reloadWhenSafe(deps: ReloadWhenSafeDeps): ReloadWhenSafe {
  let needed = false;
  let reloading = false;
  const reloadIfSafe = () => {
    if (needed && !reloading && mayApplyUpdate(deps.route())) {
      reloading = true;
      deps.reload();
    }
  };
  return {
    needReload() {
      needed = true;
      reloadIfSafe();
    },
    routeChanged: reloadIfSafe,
  };
}
