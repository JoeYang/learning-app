import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { openIdbOffline } from "../offline/idb-offline";
import { deckManifest } from "../testing/fixtures";
import { doneN, eventN, rawAll, rawPut } from "../testing/idb";
import { indexOf, progressOf, textOf, topicsOf } from "../testing/offline";
import { OLD_ID, savedWithFeedVersion } from "../testing/old-saved";
import { DB_NAME, DB_VERSION, openStudyDb } from "./db";
import { openIdbStore } from "./idb-store";

/**
 * The `study` database of a phone that ran the app before the feed was taken out (#35), as that
 * version wrote it, value by value: its copy of the feed under the key `feed` of `sync`, beside a
 * session in progress (with its feed version), events that wait, one that was refused, a saved
 * file and the other copies. The app opens it as it is: no upgrade, nothing lost.
 */

/** The copy of the feed that the app kept before #35, written out by hand. */
const OLD_FEED = {
  version: 2,
  entries: [
    { item: "observer-1", rank: 1, why: "Builds on Strategy.", warmup: [] },
  ],
  lastFetchedAt: "2026-12-10T07:59:00.000Z",
};
const INDEX = indexOf([deckManifest()]);
const TOPICS = topicsOf([["patterns", ["observer-1"]]]);
const PROGRESS = progressOf(["observer-1"]);
const SYNCED = { lastSyncedAt: "2026-12-10T07:59:00.000Z", signedOut: false };
const SAVED_AT = "2026-12-10T07:59:30.000Z";

/** A database at version 2 with what a phone had in it on 10 Dec 2026. */
async function phoneWithFeed(): Promise<IDBFactory> {
  const factory = new IDBFactory();
  // The layout is version 2's, which #35 does not change.
  (await openStudyDb(factory)).close();
  await rawPut(factory, "sessions", savedWithFeedVersion(), OLD_ID);
  await rawPut(factory, "meta", OLD_ID, "current");
  await rawPut(factory, "outbox", eventN(1));
  await rawPut(factory, "outbox", doneN(2, "observer-1"));
  await rawPut(factory, "refused", {
    id: eventN(3).id,
    event: eventN(3),
    reason: "a bad event",
    at: SAVED_AT,
  });
  await rawPut(factory, "saved", {
    id: "observer-1",
    version: 1,
    bytes: new TextEncoder().encode("<p>the deck</p>").buffer,
    type: "text/html",
    savedAt: SAVED_AT,
  });
  await rawPut(factory, "sync", OLD_FEED, "feed");
  await rawPut(factory, "sync", INDEX, "index");
  await rawPut(factory, "sync", TOPICS, "topics");
  await rawPut(factory, "sync", PROGRESS, "progress");
  await rawPut(factory, "sync", SYNCED, "state");
  return factory;
}

describe("a database made before the feed was taken out", () => {
  it("opens at version 2, with no upgrade", async () => {
    const factory = await phoneWithFeed();
    const db = await openStudyDb(factory);
    expect(DB_VERSION).toBe(2);
    expect(db.version).toBe(2);
    expect(db.name).toBe(DB_NAME);
    db.close();
  });

  it("keeps the session in progress: it loads where it stopped and resumes", async () => {
    const factory = await phoneWithFeed();
    const store = await openIdbStore(factory);
    const loaded = await store.loadCurrent();
    expect(loaded.dropped).toBeNull();
    expect(loaded.state).toMatchObject({
      id: OLD_ID,
      step: "main",
      progress: { at: 4, of: 12 },
      rev: 5,
    });
    if (loaded.state === null) throw new Error("the session did not load");
    await store.save({ ...loaded.state, rev: 6 }, [eventN(4)]);
    expect((await store.peekCurrent())?.rev).toBe(6);
  });

  it("keeps the outbox and the refused events", async () => {
    const factory = await phoneWithFeed();
    const { outbox } = await openIdbOffline(factory);
    expect(await outbox.count()).toBe(2);
    expect((await outbox.oldest(10)).map((e) => e.id)).toEqual([
      eventN(1).id,
      doneN(2, "observer-1").id,
    ]);
    expect(await outbox.waitingDone()).toEqual(["observer-1"]);
    expect(await outbox.refusedCount()).toBe(1);
  });

  it("keeps the saved file and the copies of the index, the topics and the progress", async () => {
    const factory = await phoneWithFeed();
    const { saved } = await openIdbOffline(factory);
    expect(await saved.listEntries()).toEqual([
      { id: "observer-1", version: 1 },
    ]);
    expect(await textOf(await saved.getEntry("observer-1", 1))).toBe(
      "<p>the deck</p>",
    );
    expect(await saved.getIndex()).toEqual(INDEX);
    expect(await saved.getTopics()).toEqual(TOPICS);
    expect(await saved.getProgress()).toEqual(PROGRESS);
    expect(await saved.getSync()).toEqual(SYNCED);
  });

  it("leaves the old copy of the feed where it is, and writes over nothing else", async () => {
    const factory = await phoneWithFeed();
    const { saved } = await openIdbOffline(factory);
    await saved.putIndex(indexOf([deckManifest({ version: 2 })]));
    await saved.setSync({ lastSyncedAt: SAVED_AT });
    const sync = await rawAll(factory, "sync");
    expect(sync.keys).toEqual(["feed", "index", "progress", "state", "topics"]);
    expect(sync.values[0]).toEqual(OLD_FEED);
  });
});
