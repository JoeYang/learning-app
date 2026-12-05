import { useEffect } from "react";

/** The part of the Screen Wake Lock API that is used. */
export interface WakeLockApi {
  request(type: "screen"): Promise<WakeLockHandle>;
}

export interface WakeLockHandle {
  release(): Promise<void>;
  addEventListener(type: "release", listener: () => void): void;
}

export interface WakeLockHost {
  /** `navigator.wakeLock`, or undefined in a browser that has none. */
  readonly wakeLock: WakeLockApi | undefined;
  /** Hears when the page goes to the back or comes to the front. */
  onVisibility(listener: () => void): () => void;
  isVisible(): boolean;
  /** Says why no lock is held (a console note, not an error). */
  note(message: string): void;
}

/**
 * Keeps the screen on while `hold()` is on (design 5.3: a deck is read with no touch for
 * minutes). The browser lets the lock go when the page goes to the back, so it is taken again
 * when the page comes back to the front. A browser with no wake lock, and a refusal (low
 * battery, a policy), are not errors: the screen simply follows the phone's own timeout.
 * Answers a function that lets the lock go and stops listening.
 */
export function holdScreenOn(host: WakeLockHost): () => void {
  const api = host.wakeLock;
  if (api === undefined) {
    host.note(
      "Screen wake lock: not supported here, the screen follows the phone's timeout.",
    );
    return () => undefined;
  }
  let handle: WakeLockHandle | null = null;
  let asking = false;
  let stopped = false;

  const take = (): void => {
    if (stopped || asking || handle !== null || !host.isVisible()) return;
    asking = true;
    api.request("screen").then(
      (taken) => {
        asking = false;
        if (stopped) {
          void taken.release().catch(() => undefined);
          return;
        }
        handle = taken;
        taken.addEventListener("release", () => {
          if (handle === taken) handle = null;
        });
      },
      (error: unknown) => {
        asking = false;
        const name = error instanceof Error ? error.name : "an error";
        host.note(
          `Screen wake lock: refused (${name}), the screen follows the phone's timeout.`,
        );
      },
    );
  };

  const stopListening = host.onVisibility(take);
  take();
  return () => {
    stopped = true;
    stopListening();
    const held = handle;
    handle = null;
    if (held !== null) void held.release().catch(() => undefined);
  };
}

const pageHost = (): WakeLockHost => ({
  wakeLock: "wakeLock" in navigator ? navigator.wakeLock : undefined,
  onVisibility(listener) {
    document.addEventListener("visibilitychange", listener);
    return () => {
      document.removeEventListener("visibilitychange", listener);
    };
  },
  isVisible: () => document.visibilityState === "visible",
  note: (message) => {
    console.info(message);
  },
});

/** Keeps the screen on while `active` is true and the component is mounted. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    return holdScreenOn(pageHost());
  }, [active]);
}
