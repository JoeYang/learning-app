import { createHash } from "node:crypto";
import { MAX_BATCH_EVENTS } from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { eventN } from "../testing/idb";
import { events, fakeTimers, memoryOutbox } from "../testing/offline";
import {
  BATCH_MAX_BYTES,
  KICK_DELAY_MS,
  batchOf,
  createOutboxSender,
  startSender,
  type Locks,
} from "./outbox-sender";
import type { OutboxStore, SyncState } from "./types";

const NOW = new Date("2026-12-05T08:12:30.000Z");

const bodyText = (init: RequestInit | undefined): string =>
  typeof init?.body === "string" ? init.body : "";

const answer = (stored: string[], refused: unknown[] = []) =>
  new Response(JSON.stringify({ stored, refused }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

/** A fetch that answers with the next of `answers`, and keeps what it was asked. */
function fakeFetch(...answers: (() => Response | Promise<Response>)[]) {
  const calls: { url: string; init: RequestInit; ids: string[] }[] = [];
  const fn = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    const body =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as { events: { id: string }[] })
        : { events: [] };
    calls.push({
      url: typeof url === "string" ? url : "",
      init: init ?? {},
      ids: body.events.map((e) => e.id),
    });
    const make = answers[Math.min(calls.length, answers.length) - 1];
    if (make === undefined) throw new Error("no answer was given");
    return Promise.resolve().then(make);
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

function setup(
  options: {
    initial?: number;
    fetchFn?: typeof fetch;
    visible?: boolean;
    locks?: Locks | null;
    store?: OutboxStore;
    timeoutMs?: number;
  } = {},
) {
  const outbox = memoryOutbox(events(options.initial ?? 3));
  const timers = fakeTimers();
  const sync: Partial<SyncState>[] = [];
  const visible = { value: options.visible ?? true };
  const sender = createOutboxSender({
    store: options.store ?? outbox.store,
    setSync: (change) => {
      sync.push(change);
      return Promise.resolve();
    },
    fetch: options.fetchFn ?? fakeFetch(() => answer([])).fn,
    now: () => NOW,
    timers,
    isVisible: () => visible.value,
    locks: options.locks ?? null,
    ...(options.timeoutMs === undefined
      ? {}
      : { timeoutMs: options.timeoutMs }),
  });
  return { sender, outbox, timers, sync, visible };
}

const ids = (n: number) => events(n).map((e) => e.id);

/** A fetch that answers every request by storing all the ids it was sent. */
function storing() {
  const calls: { init: RequestInit; ids: string[] }[] = [];
  const fn = vi.fn((_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(bodyText(init)) as { events: { id: string }[] };
    const sent = body.events.map((e) => e.id);
    calls.push({ init: init ?? {}, ids: sent });
    return Promise.resolve(answer(sent));
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe("the answers of the API", () => {
  it("sends nothing when the outbox is empty", async () => {
    const f = fakeFetch(() => answer([]));
    const { sender } = setup({ initial: 0, fetchFn: f.fn });
    expect(await sender.send()).toBe("empty");
    expect(f.calls).toHaveLength(0);
  });

  it("posts to /api/events as JSON, with the login cookies and the hash of the body", async () => {
    const f = storing();
    const { sender, outbox, sync } = setup({ fetchFn: f.fn });
    expect(await sender.send()).toBe("sent");
    expect(f.calls).toHaveLength(1);
    const init = f.calls[0]?.init;
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("same-origin");
    const headers = init?.headers as Record<string, string>;
    expect(headers["content-type"]).toBe("application/json");
    const body = bodyText(init);
    expect(headers["x-amz-content-sha256"]).toBe(
      createHash("sha256").update(body).digest("hex"),
    );
    expect(JSON.parse(body)).toEqual({ events: events(3) });
    expect(outbox.waiting).toHaveLength(0);
    expect(sync).toEqual([
      { lastSyncedAt: NOW.toISOString(), signedOut: false },
    ]);
  });

  it("deletes only the ids that the API says are stored", async () => {
    const f = fakeFetch(
      () => answer([ids(3)[0] ?? ""]),
      () => answer([]),
    );
    const { sender, outbox, timers } = setup({ fetchFn: f.fn });
    // The first answer stores one of three; the second stores none of the two left.
    expect(await sender.send()).toBe("retry");
    expect(outbox.waiting.map((e) => e.id)).toEqual(ids(3).slice(1));
    expect(timers.waits).toEqual([5_000]);
  });

  it("moves a refused event to the refused store, by id or by its index", async () => {
    const [a, b, c] = ids(3);
    const f = fakeFetch(() =>
      answer(
        [c ?? ""],
        [
          { index: 0, id: a ?? "", reason: "the item is unknown" },
          { index: 1, id: null, reason: "an id that is too long" },
        ],
      ),
    );
    const { sender, outbox } = setup({ fetchFn: f.fn });
    expect(await sender.send()).toBe("sent");
    expect(outbox.waiting).toEqual([]);
    expect([...outbox.refused]).toEqual([
      [a, "the item is unknown"],
      [b, "an id that is too long"],
    ]);
  });

  it("keeps an id that is in neither list, and retries", async () => {
    const f = fakeFetch(() => answer([]));
    const { sender, outbox, timers } = setup({ fetchFn: f.fn });
    expect(await sender.send()).toBe("retry");
    expect(outbox.waiting).toHaveLength(3);
    expect(f.calls).toHaveLength(1);
    expect(timers.waits).toEqual([5_000]);
  });

  it("ignores an id in the answer that was not in the batch", async () => {
    const f = fakeFetch(() => answer([eventN(99).id]));
    const { sender, outbox } = setup({ fetchFn: f.fn });
    expect(await sender.send()).toBe("retry");
    expect(outbox.waiting).toHaveLength(3);
  });

  it("sends a 400 batch again one event at a time, and refuses the event that is refused alone", async () => {
    const [a, b, c] = ids(3);
    const f = fakeFetch(
      () => new Response("no", { status: 400 }),
      () => answer([a ?? ""]),
      () => new Response("no", { status: 400 }),
      () => answer([c ?? ""]),
    );
    const { sender, outbox } = setup({ fetchFn: f.fn });
    expect(await sender.send()).toBe("sent");
    expect(f.calls.map((call) => call.ids)).toEqual([ids(3), [a], [b], [c]]);
    expect(outbox.waiting).toEqual([]);
    expect([...outbox.refused.keys()]).toEqual([b]);
  });

  it("stops the one-by-one send at a failure, and keeps the rest", async () => {
    const [a] = ids(3);
    const f = fakeFetch(
      () => new Response("no", { status: 400 }),
      () => answer([a ?? ""]),
      () => new Response("down", { status: 503 }),
    );
    const { sender, outbox, timers } = setup({ fetchFn: f.fn });
    expect(await sender.send()).toBe("retry");
    expect(outbox.waiting.map((e) => e.id)).toEqual(ids(3).slice(1));
    expect(timers.waits).toEqual([5_000]);
  });

  it("keeps the events and marks the phone signed out on a 403, with no retry", async () => {
    const f = fakeFetch(() => new Response("no", { status: 403 }));
    const { sender, outbox, timers, sync } = setup({ fetchFn: f.fn });
    expect(await sender.send()).toBe("signed-out");
    expect(outbox.waiting).toHaveLength(3);
    expect(timers.waits).toEqual([]);
    expect(sync).toEqual([{ signedOut: true }]);
  });

  it("takes a page of HTML in place of the answer for the login page", async () => {
    const f = fakeFetch(
      () =>
        new Response("<html>login</html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
    );
    const { sender, outbox, sync } = setup({ fetchFn: f.fn });
    expect(await sender.send()).toBe("signed-out");
    expect(outbox.waiting).toHaveLength(3);
    expect(sync).toEqual([{ signedOut: true }]);
  });

  it.each([
    ["a 503", () => new Response("down", { status: 503 })],
    ["a 500", () => new Response("broken", { status: 500 })],
    ["a 429", () => new Response("slow down", { status: 429 })],
    ["a body that is not JSON", () => new Response("not json")],
    ["a body that is not an answer", () => new Response("{}")],
  ])("keeps the events and retries after %s", async (_name, make) => {
    const f = fakeFetch(make);
    const { sender, outbox, timers, sync } = setup({ fetchFn: f.fn });
    expect(await sender.send()).toBe("retry");
    expect(outbox.waiting).toHaveLength(3);
    expect(timers.waits).toEqual([5_000]);
    expect(sync).toEqual([]);
  });

  it("keeps the events and retries when there is no network", async () => {
    const fn = vi.fn(() => Promise.reject(new TypeError("offline")));
    const { sender, outbox, timers } = setup({
      fetchFn: fn as unknown as typeof fetch,
    });
    expect(await sender.send()).toBe("retry");
    expect(outbox.waiting).toHaveLength(3);
    expect(timers.waits).toEqual([5_000]);
  });

  it("gives up on a send that takes too long, and retries", async () => {
    let signal: AbortSignal | undefined;
    const fn = vi.fn((_url: unknown, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>(() => undefined);
    });
    const { sender, outbox, timers } = setup({
      fetchFn: fn as unknown as typeof fetch,
    });
    const sending = sender.send();
    await vi.waitFor(() => {
      expect(timers.waits).toEqual([15_000]);
    });
    timers.fire();
    expect(await sending).toBe("retry");
    expect(signal?.aborted).toBe(true);
    expect(outbox.waiting).toHaveLength(3);
    expect(timers.waits).toEqual([5_000]);
  });

  it("keeps the events when the store fails to settle, and does not throw", async () => {
    const base = memoryOutbox(events(2));
    const store: OutboxStore = {
      ...base.store,
      settle: () => Promise.reject(new Error("the disk failed")),
    };
    const f = storing();
    const { sender, timers, sync } = setup({ fetchFn: f.fn, store });
    expect(await sender.send()).toBe("retry");
    expect(base.waiting).toHaveLength(2);
    expect(timers.waits).toEqual([5_000]);
    expect(sync).toEqual([]);
  });

  it("keeps the events when the store fails to read", async () => {
    const base = memoryOutbox(events(2));
    const store: OutboxStore = {
      ...base.store,
      oldest: () => Promise.reject(new Error("the disk failed")),
    };
    const f = storing();
    const { sender } = setup({ fetchFn: f.fn, store });
    expect(await sender.send()).toBe("retry");
    expect(f.calls).toHaveLength(0);
  });
});

describe("the retries", () => {
  it("wait 5 s, 15 s, 60 s, then every 2 minutes, and a success starts again", async () => {
    let up = false;
    const calls: number[] = [];
    const fn = vi.fn((_url: unknown, init?: RequestInit) => {
      calls.push(1);
      const body = JSON.parse(bodyText(init)) as {
        events: { id: string }[];
      };
      return Promise.resolve(
        up
          ? answer(body.events.map((e) => e.id))
          : new Response("down", { status: 503 }),
      );
    });
    const { sender, timers, outbox } = setup({
      fetchFn: fn as unknown as typeof fetch,
    });
    const waits: number[] = [];
    await sender.send();
    for (let i = 0; i < 5; i++) {
      waits.push(...timers.waits);
      timers.fire();
      await vi.waitFor(() => {
        expect(calls).toHaveLength(i + 2);
        expect(timers.waits).toHaveLength(1);
      });
    }
    expect(waits).toEqual([5_000, 15_000, 60_000, 120_000, 120_000]);
    up = true;
    timers.fire();
    await vi.waitFor(() => {
      expect(outbox.waiting).toHaveLength(0);
    });
    // A new failure starts again at 5 s.
    outbox.waiting.push(eventN(50));
    up = false;
    await sender.send();
    expect(timers.waits).toEqual([5_000]);
  });

  it("set no timer while the page is hidden, and the timer that is set goes when it hides", async () => {
    const f = fakeFetch(() => new Response("down", { status: 503 }));
    const { sender, timers, visible } = setup({ fetchFn: f.fn });
    visible.value = false;
    expect(await sender.send()).toBe("retry");
    expect(timers.waits).toEqual([]);
    sender.kick();
    expect(timers.waits).toEqual([]);
    visible.value = true;
    await sender.send();
    expect(timers.waits).toEqual([5_000]);
    sender.pause();
    expect(timers.waits).toEqual([]);
  });

  it("do not send when the timer fires on a hidden page", async () => {
    const f = fakeFetch(() => new Response("down", { status: 503 }));
    const { sender, timers, visible } = setup({ fetchFn: f.fn });
    await sender.send();
    visible.value = false;
    timers.fire();
    await Promise.resolve();
    expect(f.calls).toHaveLength(1);
  });
});

describe("the batches", () => {
  it("hold at most 100 events", async () => {
    const f = storing();
    const { sender, outbox } = setup({ initial: 250, fetchFn: f.fn });
    expect(await sender.send()).toBe("sent");
    expect(f.calls.map((c) => c.ids.length)).toEqual([100, 100, 50]);
    expect(MAX_BATCH_EVENTS).toBe(100);
    expect(outbox.waiting).toHaveLength(0);
    // Oldest first.
    expect(f.calls[0]?.ids[0]).toBe(eventN(1).id);
    expect(f.calls[1]?.ids[0]).toBe(eventN(101).id);
  });

  it("hold at most 48 KiB of JSON", () => {
    const big = (n: number) => ({
      ...eventN(n),
      data: { at: 1, of: 5, pad: "x".repeat(4000) },
    });
    const many = Array.from({ length: 30 }, (_, i) => big(i + 1));
    const batch = batchOf(many as never);
    const bytes = new TextEncoder().encode(
      JSON.stringify({ events: batch }),
    ).byteLength;
    expect(batch.length).toBeGreaterThan(5);
    expect(batch.length).toBeLessThan(30);
    expect(bytes).toBeLessThanOrEqual(BATCH_MAX_BYTES);
    expect(
      new TextEncoder().encode(
        JSON.stringify({ events: many.slice(0, batch.length + 1) }),
      ).byteLength,
    ).toBeGreaterThan(BATCH_MAX_BYTES);
  });

  it("always take the oldest event, even when it is bigger than the cap", () => {
    const huge = {
      ...eventN(1),
      data: { at: 1, of: 5, pad: "x".repeat(60_000) },
    };
    expect(batchOf([huge as never, eventN(2)])).toHaveLength(1);
  });
});

describe("one send at a time", () => {
  it("makes one request for concurrent sends", async () => {
    const f = storing();
    const { sender } = setup({ fetchFn: f.fn });
    const results = await Promise.all([
      sender.send(),
      sender.send(),
      sender.send(),
    ]);
    expect(results).toEqual(["sent", "sent", "sent"]);
    expect(f.calls).toHaveLength(1);
  });

  it("makes one request for kicks in a burst, a second after the last", async () => {
    const f = storing();
    const { sender, timers } = setup({ fetchFn: f.fn });
    sender.kick();
    sender.kick();
    sender.kick();
    expect(timers.waits).toEqual([KICK_DELAY_MS]);
    timers.fire();
    await vi.waitFor(() => {
      expect(f.calls).toHaveLength(1);
    });
  });

  it("sends an event that was queued during a send in the same run", async () => {
    const outbox = memoryOutbox(events(2));
    const sentBatches: string[][] = [];
    let queued = false;
    const fn = vi.fn((_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(bodyText(init)) as {
        events: { id: string }[];
      };
      const sent = body.events.map((e) => e.id);
      sentBatches.push(sent);
      if (!queued) {
        queued = true;
        outbox.waiting.push(eventN(3));
      }
      return Promise.resolve(answer(sent));
    });
    const sender = createOutboxSender({
      store: outbox.store,
      setSync: () => Promise.resolve(),
      fetch: fn,
      now: () => NOW,
      timers: fakeTimers(),
      isVisible: () => true,
    });
    expect(await sender.send()).toBe("sent");
    expect(sentBatches).toEqual([ids(2), [eventN(3).id]]);
    expect(outbox.waiting).toEqual([]);
  });

  it("does not send when another tab holds the lock", async () => {
    const locks: Locks = {
      request: (_name, _options, callback) => callback(null),
    };
    const f = storing();
    const { sender } = setup({ fetchFn: f.fn, locks });
    expect(await sender.send()).toBe("busy");
    expect(f.calls).toHaveLength(0);
  });

  it("sends under the lock when it is free", async () => {
    const asked: string[] = [];
    const locks: Locks = {
      request: (name, _options, callback) => {
        asked.push(name);
        return callback({});
      },
    };
    const f = storing();
    const { sender } = setup({ fetchFn: f.fn, locks });
    expect(await sender.send()).toBe("sent");
    expect(asked).toEqual(["study-outbox-send"]);
  });

  it("tells its listeners when a send ends", async () => {
    const f = storing();
    const { sender } = setup({ fetchFn: f.fn });
    const heard = vi.fn();
    const stop = sender.subscribe(heard);
    await sender.send();
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    await sender.send();
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe("the triggers", () => {
  function page() {
    const win = new EventTarget();
    const state: { visibilityState: DocumentVisibilityState } = {
      visibilityState: "visible",
    };
    const doc = Object.assign(new EventTarget(), state);
    return { win, doc };
  }

  async function started() {
    const f = storing();
    const ctx = setup({ fetchFn: f.fn });
    const { win, doc } = page();
    const stop = startSender(ctx.sender, {
      window: win,
      document: doc,
    });
    await vi.waitFor(() => {
      expect(f.calls).toHaveLength(1);
    });
    return { ...ctx, f, win, doc, stop };
  }

  it("send at the start, on online, on pageshow and when the page is visible again", async () => {
    const { f, win, doc, outbox } = await started();
    let seen = 1;
    const expectSend = async (fire: () => void) => {
      outbox.waiting.push(eventN(100 + seen));
      fire();
      seen += 1;
      await vi.waitFor(() => {
        expect(f.calls).toHaveLength(seen);
      });
    };
    await expectSend(() => win.dispatchEvent(new Event("online")));
    await expectSend(() => win.dispatchEvent(new Event("pageshow")));
    await expectSend(() => doc.dispatchEvent(new Event("visibilitychange")));
  });

  it("stop the timers when the page hides, and stop listening when stopped", async () => {
    const { f, win, doc, timers, stop, outbox } = await started();
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(timers.waits).toEqual([]);
    expect(f.calls).toHaveLength(1);
    stop();
    outbox.waiting.push(eventN(200));
    win.dispatchEvent(new Event("online"));
    await Promise.resolve();
    expect(f.calls).toHaveLength(1);
  });
});
