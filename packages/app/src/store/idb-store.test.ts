import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { sessionState } from "../testing/fixtures";
import { indexNames } from "../testing/idb";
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
