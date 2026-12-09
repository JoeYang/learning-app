import { parseHash } from "../route";
import {
  applyWaitingAtStart,
  mayApplyUpdate,
  reloadWhenSafe,
} from "./sw-update";

/**
 * The take-over at the start of this page did not happen in time. The page does not reload for
 * a waiting version again (no loop); a take-over that still comes is `reloadOnNewVersion`'s.
 */
let tookTooLong = false;

/**
 * Reloads the page on a new version that took it over, but only on Home: a late take-over
 * from the start of the page, or one that another tab made. A session is never reloaded.
 */
const reloadOnNewVersion = reloadWhenSafe({
  route: () => parseHash(window.location.hash),
  reload: () => {
    window.location.reload();
  },
});

/**
 * Before the app starts: on Home, a waiting version takes over and the page reloads on it
 * (`applyWaitingAtStart`), in a production build only. True when the page is reloading, so
 * that the app is not started on the old version.
 */
export async function applyUpdateBeforeStart(): Promise<boolean> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return false;
  const result = await applyWaitingAtStart({
    route: parseHash(window.location.hash),
    container: navigator.serviceWorker,
    setTimeout: (callback, ms) => window.setTimeout(callback, ms),
    reload: () => {
      window.location.reload();
    },
    onLateTakeOver: () => {
      reloadOnNewVersion.needReload();
    },
  });
  tookTooLong = result === "timed-out";
  return result === "reloading";
}

/**
 * Registers the service worker of the app shell (design 5.3), in a production build only: the
 * dev server has no worker, so that its tests and its hot reload are not changed by one.
 *
 * - It asks the browser to look for a new version at the start and each time the page comes back
 *   to the front. A check that fails (no network, a server fault) is ignored: the version that
 *   works keeps working.
 * - A new version waits. It is applied only when the person is on Home (`mayApplyUpdate`), so
 *   a session is never reloaded under them. The check is made again whenever the address
 *   changes. To apply it, the page reloads, and `applyUpdateBeforeStart` lets the new worker
 *   take over before the app starts: the app's own requests would hold the take-over up. When
 *   that took too long on this page, the page does not reload for it again (no loop).
 * - A new version that takes over this page anyway (the take-over asked for at the start, come
 *   late, or one made by another tab) reloads the page only on Home (`reloadWhenSafe`), never
 *   in a session. `onNeedReload` stops the plugin's own reload, which would come on any screen.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  void import("virtual:pwa-register").then(({ registerSW }) => {
    let waiting = false;
    registerSW({
      immediate: true,
      onNeedRefresh() {
        waiting = true;
        applyIfSafe();
      },
      onNeedReload() {
        reloadOnNewVersion.needReload();
      },
      onRegisterError() {
        // No worker: the app still runs from the network.
      },
    });

    function applyIfSafe(): void {
      if (
        waiting &&
        !tookTooLong &&
        mayApplyUpdate(parseHash(window.location.hash))
      ) {
        waiting = false;
        // Not `updateSW`: the take-over is made by the next page, before its app starts.
        window.location.reload();
      }
    }

    // The registration is asked for each time: at the start it may not be known to `registerSW`
    // yet, and the check must not be lost.
    function check(): void {
      void navigator.serviceWorker
        .getRegistration()
        .then((registration) => registration?.update())
        .catch(() => undefined);
    }

    window.addEventListener("hashchange", () => {
      applyIfSafe();
      reloadOnNewVersion.routeChanged();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
    window.addEventListener("pageshow", check);
    check();
  });
}
