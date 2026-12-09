import { RESET_ITEMS_MAX } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { deckManifest, sessionState } from "../testing/fixtures";
import {
  halfFinished,
  itemsOf,
  readyCatalog,
  topicOf,
} from "../testing/topics";
import type { SendResult } from "../offline/outbox-sender";
import type { SessionState } from "../session/types";
import { createDiscarder, discardTopic, type DiscardDeps } from "./discard";
import type { ResetResult } from "./reset";
import type { CatalogTopic } from "./types";

const RESET_AT = "2026-12-10T09:00:00.000Z";

/** The topic `patterns` of items a and b, and the topic `other` of item c, from the model. */
function topicNamed(id: string, current: SessionState | null = null) {
  const data = readyCatalog(
    itemsOf("a", "b", "c"),
    [
      topicOf("patterns", [["One", ["a", "b"]]]),
      topicOf("other", [["One", ["c"]]]),
    ],
    { current },
  );
  if (data.status !== "ready") throw new Error("not ready");
  const topic = data.catalog.topics.find((t) => t.topic.id === id);
  if (topic === undefined) throw new Error(`no topic ${id}`);
  return topic;
}

/** A topic that lists `count` item ids. */
function topicOfSize(count: number): CatalogTopic {
  const ids = Array.from({ length: count }, (_, i) => `i-${String(i)}`);
  const data = readyCatalog(itemsOf(...ids), [topicOf("big", [["All", ids]])]);
  if (data.status !== "ready") throw new Error("not ready");
  const [topic] = data.catalog.topics;
  if (topic === undefined) throw new Error("no topic");
  return topic;
}

const resetOk = (id: string, items: string[]): ResetResult => ({
  ok: true,
  answer: { id, items, resetAt: RESET_AT },
});

/** A session store of one current session, which records each clear. */
function storeOf(
  current: SessionState | null,
  fails: "peek" | "clear" | null = null,
) {
  const store = {
    current,
    clears: 0,
    peekCurrent: () =>
      fails === "peek"
        ? Promise.reject(new Error("the store is down"))
        : Promise.resolve(store.current),
    clearCurrentIf: (id: string) => {
      if (fails === "clear") return Promise.reject(new Error("disk full"));
      if (store.current?.id !== id) return Promise.resolve(false);
      store.clears += 1;
      store.current = null;
      return Promise.resolve(true);
    },
  };
  return store;
}

/** A half-finished session of `item` with its own id: one started after another. */
const newerSession = (item: string) =>
  sessionState({
    id: "bbbbbbbb-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    manifest: deckManifest({ id: item }),
    finishedAt: null,
  });

/** The deps of a Discard, with a reset that answers `result` and records each call. */
function depsOf(
  result: ResetResult | (() => Promise<ResetResult>),
  store = storeOf(null),
  online = true,
  send: () => Promise<SendResult> = () => Promise.resolve("empty"),
) {
  const calls: string[] = [];
  const deps: DiscardDeps = {
    online: () => online,
    sendOutbox: () => {
      calls.push("send the outbox");
      return send();
    },
    reset: (id) => {
      calls.push(id);
      return typeof result === "function" ? result() : Promise.resolve(result);
    },
    store: Promise.resolve(store),
  };
  return { deps, calls, store };
}

describe("discardTopic: the reset works", () => {
  it("sends the outbox first, then resets the topic on the server by its id, and says so", async () => {
    const { deps, calls } = depsOf(resetOk("patterns", ["a", "b"]));
    expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
      kind: "discarded",
      session: "none",
    });
    // A done that waits reaches the server before the reset, so it does not count after it.
    expect(calls).toEqual(["send the outbox", "patterns"]);
  });

  it("clears the local half-finished item when it is in that topic", async () => {
    const store = storeOf(halfFinished("b"));
    const { deps } = depsOf(resetOk("patterns", ["a", "b"]), store);
    const outcome = await discardTopic(
      deps,
      topicNamed("patterns", halfFinished("b")),
    );
    expect(outcome).toEqual({ kind: "discarded", session: "cleared" });
    expect(store.clears).toBe(1);
    expect(store.current).toBeNull();
  });

  it("keeps a half-finished item of another topic", async () => {
    const store = storeOf(halfFinished("c"));
    const { deps } = depsOf(resetOk("patterns", ["a", "b"]), store);
    expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
      kind: "discarded",
      session: "none",
    });
    expect(store.clears).toBe(0);
  });

  it("keeps a finished session of that topic: it is history, not half-finished", async () => {
    const finished = sessionState({
      manifest: deckManifest({ id: "a" }),
      finishedAt: "2026-12-09T10:00:00.000Z",
    });
    const store = storeOf(finished);
    const { deps } = depsOf(resetOk("patterns", ["a", "b"]), store);
    await discardTopic(deps, topicNamed("patterns"));
    expect(store.clears).toBe(0);
  });

  it("goes by the items the server reset, not by the topic as this phone last saw it", async () => {
    // The topic was published again with item c in it: the server reset c too.
    const store = storeOf(halfFinished("c"));
    const { deps } = depsOf(resetOk("patterns", ["a", "b", "c"]), store);
    expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
      kind: "discarded",
      session: "cleared",
    });
  });

  it("says the session was kept when the store fails to clear it, and the reset still counts", async () => {
    const store = storeOf(halfFinished("a"), "clear");
    const { deps } = depsOf(resetOk("patterns", ["a", "b"]), store);
    expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
      kind: "discarded",
      session: "kept",
    });
    expect(store.current).not.toBeNull();
  });

  it("says the session was kept when the store cannot be read", async () => {
    const { deps } = depsOf(
      resetOk("patterns", ["a", "b"]),
      storeOf(null, "peek"),
    );
    expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
      kind: "discarded",
      session: "kept",
    });
  });
});

describe("discardTopic: the outbox before the reset", () => {
  it.each<SendResult>(["empty", "sent"])(
    "says nothing more when the outbox is %s",
    async (sent) => {
      const { deps } = depsOf(
        resetOk("patterns", ["a"]),
        storeOf(null),
        true,
        () => Promise.resolve(sent),
      );
      expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
        kind: "discarded",
        session: "none",
      });
    },
  );

  it.each<SendResult>(["retry", "signed-out", "busy"])(
    "still resets when the outbox could not be sent (%s), and says that what waits counts later",
    async (sent) => {
      const { deps, calls } = depsOf(
        resetOk("patterns", ["a"]),
        storeOf(null),
        true,
        () => Promise.resolve(sent),
      );
      expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
        kind: "discarded",
        session: "none",
        unsent: true,
      });
      expect(calls).toEqual(["send the outbox", "patterns"]);
    },
  );

  it("still resets when sending throws", async () => {
    const { deps, calls } = depsOf(
      resetOk("patterns", ["a"]),
      storeOf(null),
      true,
      () => Promise.reject(new Error("the outbox store is down")),
    );
    expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
      kind: "discarded",
      session: "none",
      unsent: true,
    });
    expect(calls).toEqual(["send the outbox", "patterns"]);
  });

  it("sends nothing offline", async () => {
    const { deps, calls } = depsOf(
      resetOk("patterns", ["a"]),
      storeOf(null),
      false,
    );
    await discardTopic(deps, topicNamed("patterns"));
    expect(calls).toEqual([]);
  });

  it("says nothing of the outbox when the reset fails: nothing was changed", async () => {
    const { deps } = depsOf(
      { ok: false, kind: "unavailable", status: 503 },
      storeOf(null),
      true,
      () => Promise.resolve("retry"),
    );
    expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
      kind: "failed",
      reason: "unavailable",
      status: 503,
    });
  });
});

describe("discardTopic: a session started while the reset waits", () => {
  it("is kept, even of that topic: only the session at confirm is cleared", async () => {
    const store = storeOf(null);
    const { deps } = depsOf(() => {
      // The person starts an item of the topic while the reset waits.
      store.current = newerSession("a");
      return Promise.resolve(resetOk("patterns", ["a", "b"]));
    }, store);
    expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
      kind: "discarded",
      session: "none",
    });
    expect(store.clears).toBe(0);
    expect(store.current?.manifest.id).toBe("a");
  });

  it("is kept when it took the place of the session at confirm", async () => {
    const store = storeOf(halfFinished("a"));
    const { deps } = depsOf(() => {
      store.current = newerSession("b");
      return Promise.resolve(resetOk("patterns", ["a", "b"]));
    }, store);
    expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
      kind: "discarded",
      session: "none",
    });
    expect(store.clears).toBe(0);
    expect(store.current?.id).toBe("bbbbbbbb-4d5e-4f60-8a7b-9c0d1e2f3a4b");
  });
});

describe("discardTopic: offline and failures change nothing", () => {
  it("needs signal: offline, it calls nothing and clears nothing", async () => {
    const store = storeOf(halfFinished("a"));
    const { deps, calls } = depsOf(
      resetOk("patterns", ["a", "b"]),
      store,
      false,
    );
    expect(await discardTopic(deps, topicNamed("patterns"))).toEqual({
      kind: "needs-signal",
    });
    expect(calls).toEqual([]);
    expect(store.clears).toBe(0);
  });

  it.each([
    [{ ok: false, kind: "not-found", status: 404 }],
    [{ ok: false, kind: "unavailable", status: 503 }],
    [{ ok: false, kind: "offline" }],
    [{ ok: false, kind: "timeout" }],
    [{ ok: false, kind: "signed-out", status: 403 }],
    [{ ok: false, kind: "status", status: 400 }],
    [{ ok: false, kind: "invalid" }],
  ] as [ResetResult][])(
    "a reset that fails (%o) clears nothing",
    async (result) => {
      const store = storeOf(halfFinished("a"));
      const { deps } = depsOf(result, store);
      const outcome = await discardTopic(deps, topicNamed("patterns"));
      expect(outcome).toEqual({
        kind: "failed",
        reason: result.ok ? null : result.kind,
        ...(!result.ok && result.status !== undefined
          ? { status: result.status }
          : {}),
      });
      expect(store.clears).toBe(0);
      expect(store.current).not.toBeNull();
    },
  );

  it("a 409 for a topic of more items than one reset holds is too many, with the count", async () => {
    const { deps } = depsOf({ ok: false, kind: "conflict", status: 409 });
    expect(await discardTopic(deps, topicOfSize(RESET_ITEMS_MAX + 1))).toEqual({
      kind: "too-many",
      count: RESET_ITEMS_MAX + 1,
    });
  });

  it("a 409 for a topic within the limit is a topic that kept changing", async () => {
    const { deps } = depsOf({ ok: false, kind: "conflict", status: 409 });
    expect(await discardTopic(deps, topicOfSize(RESET_ITEMS_MAX))).toEqual({
      kind: "failed",
      reason: "conflict",
      status: 409,
    });
  });
});

describe("createDiscarder: one Discard at a time", () => {
  it("a Discard tapped twice sends one reset; the second tap is ignored", async () => {
    let answer!: (result: ResetResult) => void;
    const { deps, calls } = depsOf(
      () =>
        new Promise<ResetResult>((resolve) => {
          answer = resolve;
        }),
    );
    const discarder = createDiscarder(deps);
    const first = discarder.discard(topicNamed("patterns"));
    const second = discarder.discard(topicNamed("patterns"));
    expect(await second).toBeNull();
    // The reset is asked for once the session at confirm is read.
    await expect.poll(() => calls.includes("patterns")).toBe(true);
    answer(resetOk("patterns", ["a", "b"]));
    expect(await first).toEqual({ kind: "discarded", session: "none" });
    expect(calls).toEqual(["send the outbox", "patterns"]);
  });

  it("takes a new Discard once the last one has its answer, a failed one too", async () => {
    const { deps, calls } = depsOf({
      ok: false,
      kind: "unavailable",
      status: 503,
    });
    const discarder = createDiscarder(deps);
    await discarder.discard(topicNamed("patterns"));
    await discarder.discard(topicNamed("patterns"));
    expect(calls.filter((c) => c === "patterns")).toHaveLength(2);
  });

  it("an offline Discard holds nothing up", async () => {
    const { deps } = depsOf(resetOk("patterns", ["a"]), storeOf(null), false);
    const discarder = createDiscarder(deps);
    expect(await discarder.discard(topicNamed("patterns"))).toEqual({
      kind: "needs-signal",
    });
    expect(await discarder.discard(topicNamed("patterns"))).toEqual({
      kind: "needs-signal",
    });
  });
});
