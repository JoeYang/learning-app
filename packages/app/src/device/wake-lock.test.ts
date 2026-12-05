import { describe, expect, it } from "vitest";
import {
  holdScreenOn,
  type WakeLockApi,
  type WakeLockHandle,
  type WakeLockHost,
} from "./wake-lock";

class Lock extends EventTarget implements WakeLockHandle {
  released = false;
  release(): Promise<void> {
    if (!this.released) {
      this.released = true;
      this.dispatchEvent(new Event("release"));
    }
    return Promise.resolve();
  }
}

function setup(over: { refuse?: boolean; api?: boolean } = {}) {
  const locks: Lock[] = [];
  const notes: string[] = [];
  let visible = true;
  const listeners = new Set<() => void>();
  const api: WakeLockApi = {
    request: () => {
      if (over.refuse) {
        return Promise.reject(new DOMException("no", "NotAllowedError"));
      }
      const lock = new Lock();
      locks.push(lock);
      return Promise.resolve(lock);
    },
  };
  const host: WakeLockHost = {
    wakeLock: over.api === false ? undefined : api,
    onVisibility(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isVisible: () => visible,
    note: (message) => {
      notes.push(message);
    },
  };
  return {
    host,
    locks,
    notes,
    listeners,
    setVisible(next: boolean) {
      visible = next;
      for (const listener of [...listeners]) listener();
    },
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("holdScreenOn", () => {
  it("takes one lock, and lets it go when stopped", async () => {
    const t = setup();
    const stop = holdScreenOn(t.host);
    await settle();
    expect(t.locks).toHaveLength(1);
    expect(t.locks[0]?.released).toBe(false);
    stop();
    expect(t.locks[0]?.released).toBe(true);
    expect(t.listeners.size).toBe(0);
  });

  it("takes the lock again when the page comes back to the front after the browser let it go", async () => {
    const t = setup();
    holdScreenOn(t.host);
    await settle();
    t.setVisible(false);
    await t.locks[0]?.release();
    t.setVisible(true);
    await settle();
    expect(t.locks).toHaveLength(2);
    expect(t.locks[1]?.released).toBe(false);
  });

  it("does not ask twice while it holds one, and not while the page is at the back", async () => {
    const t = setup();
    holdScreenOn(t.host);
    await settle();
    t.setVisible(true);
    t.setVisible(true);
    await settle();
    expect(t.locks).toHaveLength(1);
    const hidden = setup();
    hidden.setVisible(false);
    holdScreenOn(hidden.host);
    await settle();
    expect(hidden.locks).toHaveLength(0);
  });

  it("lets go a lock that arrives after it was stopped", async () => {
    const t = setup();
    const stop = holdScreenOn(t.host);
    stop();
    await settle();
    expect(t.locks).toHaveLength(1);
    expect(t.locks[0]?.released).toBe(true);
  });

  it("is quiet for a refusal and for a browser with no wake lock", async () => {
    const refused = setup({ refuse: true });
    const stop = holdScreenOn(refused.host);
    await settle();
    expect(refused.locks).toHaveLength(0);
    expect(refused.notes).toHaveLength(1);
    expect(refused.notes[0]).toContain("NotAllowedError");
    expect(() => {
      stop();
    }).not.toThrow();
    const none = setup({ api: false });
    expect(() => {
      holdScreenOn(none.host)();
    }).not.toThrow();
    expect(none.notes).toHaveLength(1);
  });
});
