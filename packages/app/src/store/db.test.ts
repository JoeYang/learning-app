import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { toSaved } from "../session/saved";
import { sessionState } from "../testing/fixtures";
import { eventN, indexNames, rawAll } from "../testing/idb";
import { DB_NAME, DB_VERSION, openStudyDb } from "./db";
import { StoreError } from "./types";

/** An IDBRequest as a promise. */
function wait<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(req.error ?? new Error("request failed"));
    };
  });
}

/** A database as version 1 of the app made it: sessions, meta and outbox, with a session and two events. */
async function version1(factory: IDBFactory): Promise<void> {
  const req = factory.open(DB_NAME, 1);
  req.onupgradeneeded = () => {
    const db = req.result;
    db.createObjectStore("sessions");
    db.createObjectStore("meta");
    db.createObjectStore("outbox", { keyPath: "id" }).createIndex("at", "at");
  };
  const db = await wait(req);
  const state = sessionState();
  const tx = db.transaction(["sessions", "meta", "outbox"], "readwrite");
  const done = new Promise<void>((resolve) => {
    tx.oncomplete = () => {
      resolve();
    };
  });
  tx.objectStore("sessions").put(toSaved(state), state.id);
  tx.objectStore("meta").put(state.id, "current");
  tx.objectStore("outbox").put(eventN(1));
  tx.objectStore("outbox").put(eventN(2));
  await done;
  db.close();
}

describe("the layout of the database", () => {
  it("is `study` at version 2", () => {
    expect(DB_NAME).toBe("study");
    expect(DB_VERSION).toBe(2);
  });

  it("makes all six stores when it is new", async () => {
    const factory = new IDBFactory();
    const db = await openStudyDb(factory);
    expect(db.version).toBe(2);
    expect([...db.objectStoreNames].sort()).toEqual([
      "meta",
      "outbox",
      "refused",
      "saved",
      "sessions",
      "sync",
    ]);
    db.close();
    expect(await indexNames(factory, "saved")).toEqual(["id"]);
    expect(await indexNames(factory, "outbox")).toEqual(["at"]);
  });

  it("keys a saved entry by its id and version", async () => {
    const factory = new IDBFactory();
    const db = await openStudyDb(factory);
    const store = db.transaction("saved").objectStore("saved");
    expect(store.keyPath).toEqual(["id", "version"]);
    expect(db.transaction("refused").objectStore("refused").keyPath).toBe("id");
    expect(db.transaction("sync").objectStore("sync").keyPath).toBeNull();
    db.close();
  });
});

describe("an upgrade from version 1", () => {
  it("keeps the sessions and the outbox events, and adds the new stores", async () => {
    const factory = new IDBFactory();
    await version1(factory);
    const db = await openStudyDb(factory);
    expect(db.version).toBe(2);
    expect([...db.objectStoreNames]).toHaveLength(6);
    db.close();
    const sessions = await rawAll(factory, "sessions");
    expect(sessions.keys).toEqual([sessionState().id]);
    expect((await rawAll(factory, "meta")).values).toEqual([sessionState().id]);
    const outbox = await rawAll(factory, "outbox");
    expect(outbox.keys).toEqual([eventN(1).id, eventN(2).id]);
    expect(outbox.values).toEqual([eventN(1), eventN(2)]);
    expect(await indexNames(factory, "outbox")).toEqual(["at"]);
  });
});

describe("a connection and a newer database", () => {
  it("closes on versionchange, so that the other tab can upgrade", async () => {
    const factory = new IDBFactory();
    const old = await openStudyDb(factory);
    const next = await wait(factory.open(DB_NAME, 3));
    expect(next.version).toBe(3);
    expect(() => old.transaction("outbox")).toThrow(
      expect.objectContaining({ name: "InvalidStateError" }),
    );
    next.close();
  });

  it("gives a StoreError when its own upgrade is blocked by a tab that does not close", async () => {
    const factory = new IDBFactory();
    await version1(factory);
    // A tab on version 1 that ignores versionchange, so that it stays open.
    const stubborn = await wait(factory.open(DB_NAME, 1));
    await expect(openStudyDb(factory)).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof StoreError &&
        error.kind === "open" &&
        error.message.includes("another tab"),
    );
    stubborn.close();
  });
});
