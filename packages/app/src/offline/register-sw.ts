import { parseHash } from "../route";
import { mayApplyUpdate } from "./sw-update";

/**
 * Registers the service worker of the app shell (design 5.3), in a production build only: the
 * dev server has no worker, so that its tests and its hot reload are not changed by one.
 *
 * - It asks the browser to look for a new version at the start and each time the page comes back
 *   to the front. A check that fails (no network, a server fault) is ignored: the version that
 *   works keeps working.
 * - A new version waits. It is applied (the page reloads on the new files) only when the person
 *   is on Home (`mayApplyUpdate`), so a session is never reloaded under them. The check is made
 *   again whenever the address changes.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  void import("virtual:pwa-register").then(({ registerSW }) => {
    let waiting = false;
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        waiting = true;
        applyIfSafe();
      },
      onRegisterError() {
        // No worker: the app still runs from the network.
      },
    });

    function applyIfSafe(): void {
      if (waiting && mayApplyUpdate(parseHash(window.location.hash))) {
        waiting = false;
        // The page reloads when the new worker has taken over. The reload is made here and
        // not by `updateSW(true)`, so that it does not depend on how the update was found.
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => {
            window.location.reload();
          },
          { once: true },
        );
        void updateSW(false);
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

    window.addEventListener("hashchange", applyIfSafe);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
    window.addEventListener("pageshow", check);
    check();
  });
}
