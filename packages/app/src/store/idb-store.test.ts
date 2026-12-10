import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { sessionState } from "../testing/fixtures";
import {
  OLD_ID,
  savedFinished,
  savedInMain,
  savedInWarmup,
  savedWithFeedVersion,
} from "../testing/old-saved";
import { eventN, indexNames, rawAll, rawPut } from "../testing/idb";
import { toSaved } from "../session/saved";
import type { SessionState } from "../session/types";
import { openIdbStore } from "./idb-store";

const FINISH = "2026-12-05T09:13:00.000Z";
const finished = (over: Partial<SessionState> = {}) =>
  sessionState({
    step: "done",
    finishedAt: FINISH,
    mainFinished: true,
    ...over,
  });

/** A store on a new fake IndexedDB, and the factory, so that a test can look inside. */
async function fresh() {
  const factory = new IDBFactory();
  return { factory, store: await openIdbStore(factory) };
}

describe("the layout of the database", () => {
  it("has an index on `at` in the outbox, for T-13 to read the oldest first", async () => {
    const { factory } = await fresh();
    expect(await indexNames(factory, "outbox")).toEqual(["at"]);
  });

  it("opens again on the same database and finds what was saved", async () => {
    const { factory, store } = await fresh();
    await store.save(sessionState({ rev: 3 }), []);
    const again = await openIdbStore(factory);
    expect((await again.loadCurrent()).state?.rev).toBe(3);
  });

  it("says that it keeps the session", async () => {
    expect((await fresh()).store.persistent).toBe(true);
  });
});

describe("a session that is saved and loaded", () => {
  it("is nothing before any save", async () => {
    const { store } = await fresh();
    expect(await store.loadCurrent()).toEqual({ state: null, dropped: null });
  });

  it("round-trips the state", async () => {
    const { store } = await fresh();
    const state = sessionState({
      step: "main",
      progress: { at: 4, of: 12 },
      rev: 9,
      answers: [
        {
          step: "warmup",
          item: "strategy-1",
          q: "w-1",
          choice: 0,
          correct: true,
          firstTry: true,
          slide: null,
        },
      ],
    });
    await store.save(state, []);
    expect(await store.loadCurrent()).toEqual({ state, dropped: null });
  });

  it("keeps the record in the format of saved.ts, under the id of the session", async () => {
    const { factory, store } = await fresh();
    const state = sessionState();
    await store.save(state, []);
    const sessions = await rawAll(factory, "sessions");
    expect(sessions.keys).toEqual([state.id]);
    expect(sessions.values).toEqual([toSaved(state)]);
    expect((await rawAll(factory, "meta")).values).toEqual([state.id]);
  });

  it("keeps the last save of a session", async () => {
    const { store } = await fresh();
    await store.save(sessionState({ rev: 1 }), []);
    await store.save(sessionState({ rev: 2 }), []);
    expect((await store.loadCurrent()).state?.rev).toBe(2);
  });

  it("makes the session that was saved last the current one", async () => {
    const { store } = await fresh();
    await store.save(sessionState({ finishedAt: null }), []);
    const other = "7f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b";
    await store.save(sessionState({ id: other }), []);
    expect((await store.loadCurrent()).state?.id).toBe(other);
  });
});

describe("the outbox", () => {
  it("gets the events of a save in the same step as the state", async () => {
    const { factory, store } = await fresh();
    await store.save(sessionState({ rev: 1 }), [eventN(1), eventN(2)]);
    const outbox = await rawAll(factory, "outbox");
    expect(outbox.values).toEqual([eventN(1), eventN(2)]);
  });

  it("holds each event once, however often it is saved", async () => {
    const { factory, store } = await fresh();
    await store.save(sessionState({ rev: 1 }), [eventN(1)]);
    await store.save(sessionState({ rev: 2 }), [eventN(1), eventN(2)]);
    await store.save(sessionState({ rev: 3 }), [eventN(2)]);
    expect((await rawAll(factory, "outbox")).keys).toEqual([
      eventN(1).id,
      eventN(2).id,
    ]);
  });

  it("is not changed by a save with no events", async () => {
    const { factory, store } = await fresh();
    await store.save(sessionState({ rev: 1 }), [eventN(1)]);
    await store.save(sessionState({ rev: 2 }), []);
    expect((await rawAll(factory, "outbox")).values).toHaveLength(1);
  });

  it("keeps the events of a session that was cleared", async () => {
    const { factory, store } = await fresh();
    await store.save(sessionState({ rev: 1 }), [eventN(1)]);
    await store.clearCurrent();
    expect((await rawAll(factory, "outbox")).values).toHaveLength(1);
  });
});

describe("peekCurrent", () => {
  it("gives the current session, and changes nothing", async () => {
    const { factory, store } = await fresh();
    expect(await store.peekCurrent()).toBeNull();
    const state = sessionState();
    await store.save(state, []);
    expect(await store.peekCurrent()).toEqual(state);
    expect((await rawAll(factory, "sessions")).keys).toEqual([state.id]);
  });

  it("gives null for a record that cannot be read, and leaves it for loadCurrent to drop", async () => {
    const { factory, store } = await fresh();
    const state = sessionState();
    await store.save(state, []);
    await rawPut(factory, "sessions", "garbage", state.id);
    expect(await store.peekCurrent()).toBeNull();
    expect((await rawAll(factory, "sessions")).keys).toEqual([state.id]);
    const loaded = await store.loadCurrent();
    expect(loaded.dropped).toMatch(/^damaged: /);
  });
});

describe("the writes are in order", () => {
  it("stores the last of 50 quick saves, and every event once", async () => {
    const { factory, store } = await fresh();
    const saves: Promise<void>[] = [];
    for (let n = 1; n <= 50; n += 1) {
      saves.push(store.save(sessionState({ rev: n }), [eventN(n)]));
    }
    await Promise.all(saves);
    expect((await store.loadCurrent()).state?.rev).toBe(50);
    const outbox = await rawAll(factory, "outbox");
    expect(outbox.values).toHaveLength(50);
    expect(new Set(outbox.keys).size).toBe(50);
  });

  it("does a load that follows a save after it, though the save was not awaited", async () => {
    const { store } = await fresh();
    void store.save(sessionState({ rev: 5 }), []);
    expect((await store.loadCurrent()).state?.rev).toBe(5);
  });
});

describe("the finished sessions", () => {
  it("are kept when the current session is cleared, and listed", async () => {
    const { store } = await fresh();
    const state = finished({ rev: 20 });
    await store.save(state, []);
    await store.clearCurrent();
    expect(await store.loadCurrent()).toEqual({ state: null, dropped: null });
    expect(await store.listFinished()).toEqual([state]);
  });

  it("are listed newest first, and an unfinished session is not listed", async () => {
    const { store } = await fresh();
    const a = finished({
      id: "aaaaaaaa-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      finishedAt: "2026-12-05T09:10:00.000Z",
    });
    const b = finished({
      id: "bbbbbbbb-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      finishedAt: "2026-12-05T10:10:00.000Z",
    });
    const c = sessionState({ id: "cccccccc-4d5e-4f60-8a7b-9c0d1e2f3a4b" });
    await store.save(a, []);
    await store.save(c, []);
    await store.save(b, []);
    expect((await store.listFinished()).map((s) => s.id)).toEqual([b.id, a.id]);
  });

  it("are still the current session until it is cleared: a reload shows the done screen", async () => {
    const { store } = await fresh();
    await store.save(finished(), []);
    expect((await store.loadCurrent()).state?.step).toBe("done");
  });

  it("are listed as an empty list when there are none", async () => {
    expect(await (await fresh()).store.listFinished()).toEqual([]);
  });

  it("are not made of an unfinished session that was cleared: it is discarded", async () => {
    const { factory, store } = await fresh();
    await store.save(sessionState(), []);
    await store.clearCurrent();
    expect((await rawAll(factory, "sessions")).values).toEqual([]);
    expect((await rawAll(factory, "meta")).values).toEqual([]);
    expect(await store.listFinished()).toEqual([]);
  });

  it("do not stop a clear when there is no current session", async () => {
    const { store } = await fresh();
    await expect(store.clearCurrent()).resolves.toBeUndefined();
  });
});

describe("a record that cannot be read", () => {
  it("is dropped with its reason when the format version is unknown, and is gone after", async () => {
    const { factory, store } = await fresh();
    const state = sessionState();
    await store.save(state, []);
    await rawPut(
      factory,
      "sessions",
      { ...toSaved(state), version: 99 },
      state.id,
    );
    const first = await store.loadCurrent();
    expect(first.state).toBeNull();
    expect(first.dropped).toBe(
      "unknown format version 99 (this app reads version 1)",
    );
    expect((await rawAll(factory, "sessions")).values).toEqual([]);
    expect((await rawAll(factory, "meta")).values).toEqual([]);
    expect(await store.loadCurrent()).toEqual({ state: null, dropped: null });
  });

  it.each([
    ["not an object", "garbage"],
    ["a state with no manifest", { version: 1, state: { id: "x" } }],
    ["a null", null],
  ])(
    "is dropped with its reason when it is damaged: %s",
    async (_name, junk) => {
      const { factory, store } = await fresh();
      const state = sessionState();
      await store.save(state, []);
      await rawPut(factory, "sessions", junk, state.id);
      const loaded = await store.loadCurrent();
      expect(loaded.state).toBeNull();
      expect(loaded.dropped).toMatch(/^damaged: /);
      expect((await rawAll(factory, "sessions")).values).toEqual([]);
    },
  );

  it("is dropped when it is filed under another id than its own", async () => {
    const { factory, store } = await fresh();
    const state = sessionState();
    await store.save(state, []);
    await rawPut(
      factory,
      "meta",
      "7f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      "current",
    );
    await rawPut(
      factory,
      "sessions",
      toSaved(state),
      "7f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    );
    const loaded = await store.loadCurrent();
    expect(loaded.state).toBeNull();
    expect(loaded.dropped).toMatch(/^damaged: /);
  });

  it("leaves the outbox alone when a session is dropped", async () => {
    const { factory, store } = await fresh();
    const state = sessionState();
    await store.save(state, [eventN(1)]);
    await rawPut(factory, "sessions", "garbage", state.id);
    await store.loadCurrent();
    expect((await rawAll(factory, "outbox")).values).toHaveLength(1);
  });

  it("is no session, and no note, when the current id points at nothing", async () => {
    const { factory, store } = await fresh();
    await rawPut(
      factory,
      "meta",
      "7f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      "current",
    );
    expect(await store.loadCurrent()).toEqual({ state: null, dropped: null });
    expect((await rawAll(factory, "meta")).values).toEqual([]);
  });

  it("is dropped when the current id is not an id", async () => {
    const { factory, store } = await fresh();
    await rawPut(factory, "meta", { no: "id" }, "current");
    const loaded = await store.loadCurrent();
    expect(loaded.state).toBeNull();
    expect(loaded.dropped).toMatch(/^damaged: /);
  });

  it("is left out of the finished list, and the others are still listed", async () => {
    const { factory, store } = await fresh();
    const good = finished({ id: "aaaaaaaa-4d5e-4f60-8a7b-9c0d1e2f3a4b" });
    await store.save(good, []);
    await rawPut(factory, "sessions", { version: 99 }, "bad");
    await rawPut(factory, "sessions", "junk", "worse");
    expect(await store.listFinished()).toEqual([good]);
  });
});

describe("sessions saved before warm-ups were taken out", () => {
  it("are listed with the finished sessions, beside a new one, newest first", async () => {
    const { factory, store } = await fresh();
    await rawPut(factory, "sessions", savedFinished(), OLD_ID);
    const newer = finished({
      id: "aaaaaaaa-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      finishedAt: "2026-12-07T09:00:00.000Z",
    });
    await store.save(newer, []);
    const listed = await store.listFinished();
    expect(listed.map((s) => s.id)).toEqual([newer.id, OLD_ID]);
    expect(listed[1]?.answers.map((a) => a.step)).toEqual([
      "warmup",
      "main",
      "main",
    ]);
  });

  it("is not listed when it was not finished", async () => {
    const { factory, store } = await fresh();
    await rawPut(factory, "sessions", savedInMain(), OLD_ID);
    expect(await store.listFinished()).toEqual([]);
  });

  it("is left out of the list when it is damaged, and the others are still listed", async () => {
    const { factory, store } = await fresh();
    const record = savedFinished();
    await rawPut(
      factory,
      "sessions",
      { ...record, state: { ...record.state, warmup: "w-1" } },
      OLD_ID,
    );
    const good = finished({ id: "bbbbbbbb-4d5e-4f60-8a7b-9c0d1e2f3a4b" });
    await store.save(good, []);
    expect(await store.listFinished()).toEqual([good]);
  });

  it("can be the current session, and loads", async () => {
    const { factory, store } = await fresh();
    await rawPut(factory, "sessions", savedInMain(), OLD_ID);
    await rawPut(factory, "meta", OLD_ID, "current");
    const loaded = await store.loadCurrent();
    expect(loaded.dropped).toBeNull();
    expect(loaded.state).toMatchObject({ id: OLD_ID, step: "main", rev: 6 });
  });

  it("is kept as history when it was finished and is cleared as the current session", async () => {
    const { factory, store } = await fresh();
    await rawPut(factory, "sessions", savedFinished(), OLD_ID);
    await rawPut(factory, "meta", OLD_ID, "current");
    await store.clearCurrent();
    expect((await store.listFinished()).map((s) => s.id)).toEqual([OLD_ID]);
  });

  it("is dropped with its reason when it stopped in a warm-up that does not add up", async () => {
    const { factory, store } = await fresh();
    const record = savedInWarmup();
    await rawPut(
      factory,
      "sessions",
      { ...record, state: { ...record.state, index: 5 } },
      OLD_ID,
    );
    await rawPut(factory, "meta", OLD_ID, "current");
    const loaded = await store.loadCurrent();
    expect(loaded.state).toBeNull();
    expect(loaded.dropped).toMatch(/^damaged: state\.index/);
  });
});

describe("a session saved before the feed was taken out", () => {
  it("is still the current session: it loads where it stopped, and is not dropped", async () => {
    const { factory, store } = await fresh();
    await rawPut(factory, "sessions", savedWithFeedVersion(), OLD_ID);
    await rawPut(factory, "meta", OLD_ID, "current");
    expect(await store.peekCurrent()).toMatchObject({ id: OLD_ID });
    const loaded = await store.loadCurrent();
    expect(loaded.dropped).toBeNull();
    expect(loaded.state).toMatchObject({
      id: OLD_ID,
      step: "main",
      progress: { at: 4, of: 12 },
      finishedAt: null,
      rev: 5,
    });
  });

  it("resumes: its next step is saved over it, with no feed version, and it stays current", async () => {
    const { factory, store } = await fresh();
    await rawPut(factory, "sessions", savedWithFeedVersion(), OLD_ID);
    await rawPut(factory, "meta", OLD_ID, "current");
    const { state } = await store.loadCurrent();
    if (state === null) throw new Error("the session did not load");
    await store.save({ ...state, progress: { at: 5, of: 12 }, rev: 6 }, []);
    const again = await openIdbStore(factory);
    expect((await again.loadCurrent()).state).toMatchObject({
      id: OLD_ID,
      progress: { at: 5, of: 12 },
      rev: 6,
    });
    const raw = await rawAll(factory, "sessions");
    expect(raw.keys).toEqual([OLD_ID]);
    const record = raw.values[0] as { state: object };
    expect("feedVersion" in record.state).toBe(false);
  });
});
