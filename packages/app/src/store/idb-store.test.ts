import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { sessionState } from "../testing/fixtures";
import { eventN, indexNames, rawAll } from "../testing/idb";
import { toSaved } from "../session/saved";
import { openIdbStore } from "./idb-store";

/** A store on a new fake IndexedDB, and the factory, so that a test can look inside. */
async function fresh() {
  const factory = new IDBFactory();
  return { factory, store: await openIdbStore(factory) };
}

describe("the layout of the database", () => {
  it("is `study` at version 1, with sessions, meta and outbox", async () => {
    const { factory } = await fresh();
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = factory.open("study");
      req.onsuccess = () => {
        resolve(req.result);
      };
      req.onerror = () => {
        reject(req.error ?? new Error("open failed"));
      };
    });
    expect(db.version).toBe(1);
    expect([...db.objectStoreNames].sort()).toEqual([
      "meta",
      "outbox",
      "sessions",
    ]);
    db.close();
  });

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
