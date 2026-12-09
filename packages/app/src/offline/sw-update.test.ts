import { describe, expect, it } from "vitest";
import type { Route } from "../route";
import {
  applyWaitingAtStart,
  mayApplyUpdate,
  type StartUpdateDeps,
} from "./sw-update";

describe("mayApplyUpdate", () => {
  it("allows the update on Home", () => {
    expect(mayApplyUpdate({ kind: "home" })).toBe(true);
  });

  it.each<Route>([
    { kind: "session" },
    { kind: "start", item: "observer-deck" },
    { kind: "look", item: "observer-deck", slide: 2 },
    { kind: "library" },
    { kind: "progress" },
  ])("holds the update on the route %j", (route) => {
    expect(mayApplyUpdate(route)).toBe(false);
  });
});

/** A page with a worker in control, and `waiting` as the registration's waiting worker. */
function pageWith(options: {
  waiting: boolean;
  controlled?: boolean;
  takesOver?: boolean;
  noRegistration?: boolean;
}) {
  const posted: unknown[] = [];
  const listeners: (() => void)[] = [];
  const timers: (() => void)[] = [];
  let reloads = 0;
  const waiting = options.waiting
    ? {
        postMessage: (message: unknown) => {
          posted.push(message);
          // The worker takes over at once, as the browser says with `controllerchange`.
          if (options.takesOver !== false) {
            for (const listener of listeners) listener();
          }
        },
      }
    : null;
  const deps: StartUpdateDeps = {
    route: { kind: "home" },
    container: {
      controller: options.controlled === false ? null : {},
      getRegistration: () =>
        options.noRegistration === true
          ? Promise.reject(new Error("no worker"))
          : Promise.resolve({ waiting }),
      addEventListener: (_type, listener) => {
        listeners.push(listener);
      },
    },
    setTimeout: (callback) => {
      timers.push(callback);
    },
    reload: () => {
      reloads += 1;
    },
  };
  return {
    deps,
    posted,
    reloads: () => reloads,
    fireTimers: () => {
      for (const timer of timers) timer();
    },
  };
}

describe("applyWaitingAtStart", () => {
  it("on Home, tells a waiting version to take over before the app starts, and reloads on it", async () => {
    const page = pageWith({ waiting: true });
    expect(await applyWaitingAtStart(page.deps)).toBe("reloading");
    expect(page.posted).toEqual([{ type: "SKIP_WAITING" }]);
    expect(page.reloads()).toBe(1);
  });

  it("does nothing with no waiting version, and the app starts", async () => {
    const page = pageWith({ waiting: false });
    expect(await applyWaitingAtStart(page.deps)).toBe("none");
    expect(page.posted).toEqual([]);
    expect(page.reloads()).toBe(0);
  });

  it.each<Route>([
    { kind: "session" },
    { kind: "start", item: "observer-deck" },
    { kind: "look", item: "observer-deck", slide: 2 },
    { kind: "settings" },
  ])(
    "holds a waiting version on the route %j: a session is never reloaded",
    async (route) => {
      const page = pageWith({ waiting: true });
      expect(await applyWaitingAtStart({ ...page.deps, route })).toBe("none");
      expect(page.posted).toEqual([]);
    },
  );

  it("does nothing on a page that no worker controls yet", async () => {
    const page = pageWith({ waiting: true, controlled: false });
    expect(await applyWaitingAtStart(page.deps)).toBe("none");
    expect(page.posted).toEqual([]);
  });

  it("starts the app on the old version when the new one does not take over in time", async () => {
    const page = pageWith({ waiting: true, takesOver: false });
    const result = applyWaitingAtStart(page.deps);
    await Promise.resolve();
    await Promise.resolve();
    page.fireTimers();
    expect(await result).toBe("timed-out");
    expect(page.reloads()).toBe(0);
  });

  it("starts the app when the registration cannot be read", async () => {
    const page = pageWith({ waiting: true, noRegistration: true });
    expect(await applyWaitingAtStart(page.deps)).toBe("none");
  });
});
