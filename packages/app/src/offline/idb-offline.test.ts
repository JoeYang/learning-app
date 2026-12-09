import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StoreError } from "../store/types";
import { quizManifest } from "../testing/fixtures";
import { doneN, eventN, rawAll, rawPut } from "../testing/idb";
import {
  blobOf,
  events,
  feedOf,
  indexOf,
  progressOf,
  textOf,
  topicsOf,
} from "../testing/offline";
import { openIdbOffline } from "./idb-offline";
import { StorageFullError } from "./types";

afterEach(() => {
  vi.restoreAllMocks();
});

const AT = new Date("2026-12-05T09:30:00.000Z");

async function fresh() {
  const factory = new IDBFactory();
  const stores = await openIdbOffline(factory, () => AT);
  return { factory, ...stores };
}

/** Puts events into the outbox the way the session store does. */
async function fill(factory: IDBFactory, count: number) {
  for (const event of events(count)) {
    await rawPut(factory, "outbox", event);
  }
}

const quota = () => new DOMException("full", "QuotaExceededError");

describe("the saved store", () => {
  it("keeps the feed and the index, and reads them back", async () => {
    const { saved } = await fresh();
    expect(await saved.getFeed()).toBeNull();
    expect(await saved.getIndex()).toBeNull();
    const feed = feedOf(3, ["strategy-quiz"]);
    const index = indexOf([quizManifest()]);
    await saved.putFeed(feed);
    await saved.putIndex(index);
    expect(await saved.getFeed()).toEqual(feed);
    expect(await saved.getIndex()).toEqual(index);
  });

  it("gives null for a copy that no longer fits the schema", async () => {
    const { saved, factory } = await fresh();
    await rawPut(factory, "sync", { version: "x" }, "feed");
    expect(await saved.getFeed()).toBeNull();
  });

  it("keeps the topics and the progress, and reads them back", async () => {
    const { saved } = await fresh();
    expect(await saved.getTopics()).toBeNull();
    expect(await saved.getProgress()).toBeNull();
    const topics = topicsOf([["patterns", ["strategy-quiz"]]]);
    const progress = progressOf(["strategy-quiz"]);
    await saved.putTopics(topics);
    await saved.putProgress(progress);
    expect(await saved.getTopics()).toEqual(topics);
    expect(await saved.getProgress()).toEqual(progress);
  });

  it("gives null for a copy of the topics or the progress that no longer fits the schema", async () => {
    const { saved, factory } = await fresh();
    await rawPut(factory, "sync", { topics: "x" }, "topics");
    await rawPut(factory, "sync", { progress: [{ item: "a" }] }, "progress");
    expect(await saved.getTopics()).toBeNull();
    expect(await saved.getProgress()).toBeNull();
  });

  it("keeps an entry file by id and version, and lists and deletes it", async () => {
    const { saved } = await fresh();
    await saved.putEntry("observer-1", 1, blobOf("one"));
    await saved.putEntry("observer-1", 2, blobOf("two"));
    await saved.putEntry("other", 1, blobOf("other"));
    expect(await textOf(await saved.getEntry("observer-1", 2))).toBe("two");
    expect(await saved.getEntry("observer-1", 3)).toBeNull();
    expect(await saved.listEntries()).toEqual(
      expect.arrayContaining([
        { id: "observer-1", version: 1 },
        { id: "observer-1", version: 2 },
        { id: "other", version: 1 },
      ]),
    );
    expect(await saved.listEntries()).toHaveLength(3);
    await saved.deleteEntry("observer-1", 1);
    expect(await saved.getEntry("observer-1", 1)).toBeNull();
    expect(await saved.listEntries()).toHaveLength(2);
    // Deleting what is not there is no error.
    await saved.deleteEntry("observer-1", 1);
  });

  it("replaces the file of the same id and version", async () => {
    const { saved } = await fresh();
    await saved.putEntry("observer-1", 1, blobOf("old"));
    await saved.putEntry("observer-1", 1, blobOf("new"));
    expect(await textOf(await saved.getEntry("observer-1", 1))).toBe("new");
    expect(await saved.listEntries()).toHaveLength(1);
  });

  it("records when an entry was saved", async () => {
    const { saved, factory } = await fresh();
    await saved.putEntry("observer-1", 1, blobOf("x"));
    const { values } = await rawAll(factory, "saved");
    expect(values).toEqual([
      expect.objectContaining({
        id: "observer-1",
        version: 1,
        savedAt: AT.toISOString(),
      }),
    ]);
  });

  it("starts with no sync, and changes only the fields that are given", async () => {
    const { saved } = await fresh();
    expect(await saved.getSync()).toEqual({
      lastSyncedAt: null,
      signedOut: false,
    });
    await saved.setSync({ lastSyncedAt: "2026-12-05T08:12:00.000Z" });
    await saved.setSync({ signedOut: true });
    expect(await saved.getSync()).toEqual({
      lastSyncedAt: "2026-12-05T08:12:00.000Z",
      signedOut: true,
    });
    await saved.setSync({ signedOut: false });
    expect((await saved.getSync()).lastSyncedAt).toBe(
      "2026-12-05T08:12:00.000Z",
    );
  });

  it("reads a damaged sync state as never synced", async () => {
    const { saved, factory } = await fresh();
    await rawPut(factory, "sync", "damaged", "state");
    expect(await saved.getSync()).toEqual({
      lastSyncedAt: null,
      signedOut: false,
    });
  });
});

describe("a file that does not fit", () => {
  it("is a StorageFullError when the put throws QuotaExceededError", async () => {
    const { saved } = await fresh();
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw quota();
    });
    await expect(saved.putEntry("a", 1, blobOf("x"))).rejects.toBeInstanceOf(
      StorageFullError,
    );
  });

  it("is a StorageFullError when the transaction aborts with QuotaExceededError", async () => {
    const { saved } = await fresh();
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const original = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      ...args: Parameters<typeof original>
    ) {
      const req = original.apply(this, args);
      const tx = this.transaction;
      Object.defineProperty(tx, "error", { get: quota });
      tx.abort();
      return req;
    });
    await expect(saved.putEntry("a", 1, blobOf("x"))).rejects.toBeInstanceOf(
      StorageFullError,
    );
    vi.restoreAllMocks();
    expect(await saved.getEntry("a", 1)).toBeNull();
  });

  it("is a StoreError, not a StorageFullError, for any other fault", async () => {
    const { saved } = await fresh();
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("broken", "DataError");
    });
    const error = await saved
      .putEntry("a", 1, blobOf("x"))
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(StoreError);
    expect(error).not.toBeInstanceOf(StorageFullError);
    expect((error as StoreError).kind).toBe("write");
  });

  it("leaves the saved files as they were", async () => {
    const { saved } = await fresh();
    await saved.putEntry("a", 1, blobOf("kept"));
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw quota();
    });
    await saved.putEntry("b", 1, blobOf("x")).catch(() => undefined);
    vi.restoreAllMocks();
    expect(await saved.listEntries()).toEqual([{ id: "a", version: 1 }]);
  });
});

describe("the outbox", () => {
  it("reads the oldest events first, up to the limit", async () => {
    const { factory, outbox } = await fresh();
    await fill(factory, 5);
    expect((await outbox.oldest(3)).map((e) => e.id)).toEqual(
      events(3).map((e) => e.id),
    );
    expect(await outbox.oldest(100)).toHaveLength(5);
    expect(await outbox.oldest(0)).toEqual([]);
    expect(await outbox.count()).toBe(5);
  });

  it("is empty at first", async () => {
    const { outbox } = await fresh();
    expect(await outbox.count()).toBe(0);
    expect(await outbox.oldest(10)).toEqual([]);
    expect(await outbox.refusedCount()).toBe(0);
    expect(await outbox.waitingDone()).toEqual([]);
  });

  it("names each item that has a done waiting, once, and not one whose done was sent or refused", async () => {
    const { factory, outbox } = await fresh();
    for (const event of [
      doneN(1, "a"),
      eventN(2),
      doneN(3, "a"),
      doneN(4, "b"),
      doneN(5, "c"),
    ]) {
      await rawPut(factory, "outbox", event);
    }
    expect([...(await outbox.waitingDone())].sort()).toEqual(["a", "b", "c"]);
    await outbox.settle(
      [doneN(4, "b").id],
      [{ id: doneN(5, "c").id, reason: "refused" }],
    );
    expect(await outbox.waitingDone()).toEqual(["a"]);
  });

  it("is a StoreError when the waiting dones cannot be read", async () => {
    const { outbox } = await fresh();
    vi.spyOn(IDBObjectStore.prototype, "getAll").mockImplementation(() => {
      throw new Error("gone");
    });
    await expect(outbox.waitingDone()).rejects.toBeInstanceOf(StoreError);
  });

  it("settles a mix: stored ids go, refused ones move with their reason", async () => {
    const { factory, outbox } = await fresh();
    await fill(factory, 4);
    const [a, b, c, d] = events(4);
    if (
      a === undefined ||
      b === undefined ||
      c === undefined ||
      d === undefined
    )
      throw new Error("events");
    await outbox.settle(
      [a.id, c.id],
      [{ id: b.id, reason: "the item is unknown" }],
    );
    expect((await outbox.oldest(10)).map((e) => e.id)).toEqual([d.id]);
    expect(await outbox.count()).toBe(1);
    expect(await outbox.refusedCount()).toBe(1);
    const { keys, values } = await rawAll(factory, "refused");
    expect(keys).toEqual([b.id]);
    expect(values).toEqual([
      {
        id: b.id,
        event: b,
        reason: "the item is unknown",
        at: AT.toISOString(),
      },
    ]);
  });

  it("ignores ids that are not in the outbox", async () => {
    const { factory, outbox } = await fresh();
    await fill(factory, 2);
    await outbox.settle(
      ["00000000-0000-4000-8000-0000000000ff"],
      [{ id: "00000000-0000-4000-8000-0000000000fe", reason: "gone" }],
    );
    expect(await outbox.count()).toBe(2);
    expect(await outbox.refusedCount()).toBe(0);
  });

  it("leaves the outbox as it was when the settle fails", async () => {
    const { factory, outbox } = await fresh();
    await fill(factory, 3);
    const [a, b] = events(2);
    if (a === undefined || b === undefined) throw new Error("events");
    let calls = 0;
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const original = IDBObjectStore.prototype.delete;
    vi.spyOn(IDBObjectStore.prototype, "delete").mockImplementation(function (
      this: IDBObjectStore,
      ...args: Parameters<typeof original>
    ) {
      calls += 1;
      if (calls === 2) throw new DOMException("broken", "DataError");
      return original.apply(this, args);
    });
    await expect(
      outbox.settle([a.id, b.id], [{ id: b.id, reason: "x" }]),
    ).rejects.toBeInstanceOf(StoreError);
    vi.restoreAllMocks();
    expect(await outbox.count()).toBe(3);
    expect(await outbox.refusedCount()).toBe(0);
  });

  it("leaves the outbox as it was when the transaction aborts", async () => {
    const { factory, outbox } = await fresh();
    await fill(factory, 2);
    const [a] = events(1);
    if (a === undefined) throw new Error("events");
    vi.spyOn(IDBObjectStore.prototype, "delete").mockImplementation(function (
      this: IDBObjectStore,
    ) {
      this.transaction.abort();
      throw new DOMException("aborted", "TransactionInactiveError");
    });
    await expect(outbox.settle([a.id], [])).rejects.toBeInstanceOf(StoreError);
    vi.restoreAllMocks();
    expect(await outbox.count()).toBe(2);
  });
});
