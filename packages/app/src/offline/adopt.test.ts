import type { Manifest } from "@joes-learning-app/schema";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { ContentError, type EntryManifest } from "../content/source";
import { openIdbStore } from "../store/idb-store";
import {
  deckManifest,
  listenManifest,
  quizManifest,
  sessionState,
} from "../testing/fixtures";
import { eventN, rawAll, rawPut } from "../testing/idb";
import { blobOf, indexOf, progressOf, topicsOf } from "../testing/offline";
import { openIdbOffline } from "./idb-offline";
import type { OutboxSender, SendResult } from "./outbox-sender";
import { saveRound } from "./saver";
import {
  readAdopted,
  readPicks,
  writeAdopted,
  writePicks,
  type SettingsStorage,
} from "./settings";
import { MIN_ROUND_GAP_MS, createSync } from "./sync";

/**
 * Phones that ran the version before this one, with the database as that version wrote it: the
 * items that auto-save saved (the first 3 of the index), or the ones that the Save button was tapped
 * for, the record of those picks in `localStorage` or none, and a session, the outbox and the old
 * `feed` key. Whatever the first thing is that the new version does, no saved item is lost.
 */

const AT = new Date("2026-12-05T09:30:00.000Z");
const T0 = new Date("2026-12-10T08:12:00.000Z");

const deck = (id: string) => deckManifest({ id, title: `Deck ${id}` });
const manifests: Manifest[] = [
  deck("a"),
  deck("b"),
  listenManifest({ id: "c", title: "Listen c" }),
  deck("d"),
  deck("e"),
  quizManifest({ id: "q" }),
];
const index = indexOf(manifests);
const manifestOf = (id: string): Manifest => {
  const found = manifests.find((m) => m.id === id);
  if (found === undefined) throw new Error(`no manifest ${id}`);
  return found;
};

/** `localStorage` with a count of the writes. */
function storageOf(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  const storage = {
    writes: 0,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.writes += 1;
      data.set(key, value);
    },
  } satisfies SettingsStorage & { writes: number };
  return storage;
}

/** What the version before wrote, for each kind of phone. */
interface Before {
  readonly name: string;
  /** The items whose files it had saved. */
  readonly saved: readonly string[];
  /** Its `localStorage`. */
  readonly storage: Record<string, string>;
  /** The saved item that the test removes, and the one it downloads. */
  readonly victim: string;
  /** What the record of downloads names that is in the index, and has no file yet. */
  readonly recorded: readonly string[];
}

const phones: readonly Before[] = [
  {
    name: "no picks record, auto-save on (the default)",
    saved: ["a", "b", "c"],
    storage: {},
    victim: "a",
    recorded: [],
  },
  {
    name: "a picks record, auto-save on",
    saved: ["a", "b", "c"],
    storage: {
      "study.autoSave": "on",
      "study.savedPicks": JSON.stringify(["e"]),
    },
    victim: "a",
    recorded: ["e"],
  },
  {
    name: "auto-save off",
    saved: ["b", "e"],
    storage: {
      "study.autoSave": "off",
      "study.savedPicks": JSON.stringify(["b", "e"]),
    },
    victim: "b",
    recorded: ["b", "e"],
  },
];

/** The phone before the update, then the new version's sync on its database. */
async function phone(before: Before, options: { current?: string } = {}) {
  const factory = new IDBFactory();
  const session = await openIdbStore(factory);
  const { saved, outbox } = await openIdbOffline(factory, () => AT);
  const network = {
    entry: vi.fn((m: EntryManifest) => Promise.resolve(blobOf(m.id))),
  };
  // What the version before saved, by the same round.
  await saveRound({
    source: network,
    store: saved,
    keep: before.saved.map(manifestOf),
  });
  network.entry.mockClear();
  await saved.putIndex(index);
  await rawPut(factory, "sync", { items: [] }, "feed");
  if (options.current !== undefined) {
    await session.save(
      sessionState({ manifest: manifestOf(options.current) }),
      [eventN(1), eventN(2)],
    );
  }

  const clock = { now: T0 };
  const storage = storageOf(before.storage);
  const flags = { copy: false, indexDown: false };
  const sender = {
    send: vi.fn((): Promise<SendResult> => Promise.resolve("empty")),
    kick: vi.fn(),
    pause: vi.fn(),
    subscribe: () => () => undefined,
  } satisfies OutboxSender;
  const answer = <T>(value: T) =>
    flags.indexDown
      ? Promise.reject(new ContentError("offline", "no connection"))
      : Promise.resolve({ value, fromCopy: flags.copy });
  const sync = createSync({
    source: {
      answers: {
        items: () => answer(index),
        topics: () => answer(topicsOf([["t", ["a"]]])),
        progress: () => answer(progressOf(["a"])),
      },
    },
    network,
    saved,
    outbox,
    sender,
    session: () => Promise.resolve(session),
    settings: {
      picks: () => readPicks(storage),
      setPicks: (picks) => writePicks(picks, storage),
      adopted: () => readAdopted(storage),
      setAdopted: () => writeAdopted(storage),
    },
    persist: () => Promise.resolve("granted"),
    now: () => clock.now,
  });
  /** The next open, with signal: a round after the gap. */
  const nextOpen = async () => {
    flags.copy = false;
    flags.indexDown = false;
    clock.now = new Date(clock.now.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
  };
  return { factory, saved, outbox, storage, sync, flags, nextOpen, network };
}

/** The ids of the saved files, sorted. */
const files = async (factory: IDBFactory) =>
  (await rawAll(factory, "saved")).keys
    .map((key) => String((key as unknown[])[0]))
    .sort();

/** What is saved at the end: what was there, what the record names, and what the first step adds. */
const finalFiles = (
  before: Before,
  add: readonly string[],
  remove: readonly string[],
) =>
  [...new Set([...before.saved, ...before.recorded, ...add])]
    .filter((id) => !remove.includes(id))
    .sort();

describe.each(phones)("a database written with $name", (before) => {
  it("loses nothing at the first round with signal", async () => {
    const { factory, sync, storage } = await phone(before);
    await sync.start();
    expect(await files(factory)).toEqual(finalFiles(before, [], []));
    expect(readAdopted(storage)).toBe(true);
  });

  it("loses nothing at the first round when the copy of the index answers, and nor at the open after it", async () => {
    const { factory, sync, flags, nextOpen } = await phone(before);
    flags.copy = true;
    await sync.start();
    expect(await files(factory)).toEqual([...before.saved].sort());
    await nextOpen();
    expect(await files(factory)).toEqual(finalFiles(before, [], []));
  });

  it("loses nothing when Download is tapped for another item first, after a round that had the copy", async () => {
    const { factory, sync, flags, nextOpen } = await phone(before);
    flags.copy = true;
    await sync.start();
    flags.copy = false;
    await sync.download(manifestOf("d"));
    expect(await files(factory)).toEqual(finalFiles(before, ["d"], []));
    await nextOpen();
    expect(await files(factory)).toEqual(finalFiles(before, ["d"], []));
  });

  it("loses nothing when Download is tapped before any index was known, and the next open keeps it all", async () => {
    const { factory, sync, flags, nextOpen } = await phone(before);
    flags.indexDown = true;
    await sync.start();
    await sync.download(manifestOf("d"));
    // No index: nothing could say what to keep, so nothing was deleted.
    expect(await files(factory)).toEqual([...before.saved].sort());
    await nextOpen();
    expect(await files(factory)).toEqual(finalFiles(before, ["d"], []));
  });

  it("removes only the item that Remove is tapped for, even as the first thing", async () => {
    const { factory, sync, nextOpen } = await phone(before);
    await sync.remove(manifestOf(before.victim));
    await nextOpen();
    expect(await files(factory)).toEqual(
      finalFiles(before, [], [before.victim]),
    );
  });

  it("removes only the item that Remove is tapped for, after a round", async () => {
    const { factory, sync, nextOpen } = await phone(before);
    await sync.start();
    await sync.remove(manifestOf(before.victim));
    await nextOpen();
    expect(await files(factory)).toEqual(
      finalFiles(before, [], [before.victim]),
    );
  });

  it("removes everything at Remove all saved items, as the first thing, and nothing comes back at the next open", async () => {
    const { factory, sync, nextOpen } = await phone(before);
    await expect(sync.removeAll()).resolves.toEqual({
      worked: true,
      keptForSession: false,
    });
    expect(await files(factory)).toEqual([]);
    await nextOpen();
    expect(await files(factory)).toEqual([]);
  });

  it("adopts once: the flag is written once, and a file that appears later is a stray that the next round deletes", async () => {
    const { factory, saved, sync, storage, nextOpen } = await phone(before);
    await sync.start();
    const writes = storage.writes;
    await saved.putEntry("d", 1, blobOf("d"));
    await nextOpen();
    expect(storage.writes).toBe(writes);
    expect(await files(factory)).toEqual(finalFiles(before, [], []));
  });
});

describe("a database written with a session in progress and answers that wait", () => {
  it("keeps the session, the outbox, the old feed key and the saved items, whatever Remove all does to the downloads", async () => {
    const before = phones[0];
    if (before === undefined) throw new Error("no phone");
    const { factory, outbox, sync } = await phone(before, { current: "d" });
    const sessions = await rawAll(factory, "sessions");
    const waiting = await outbox.oldest(10);
    expect(waiting).toHaveLength(2);

    await sync.start();
    expect(await rawAll(factory, "sessions")).toEqual(sessions);
    expect(await outbox.oldest(10)).toEqual(waiting);
    expect((await rawAll(factory, "sync")).keys).toContain("feed");
    // The session's file is downloaded by the round, and the saved items stay.
    expect(await files(factory)).toEqual(["a", "b", "c", "d"]);

    await expect(sync.removeAll()).resolves.toEqual({
      worked: true,
      keptForSession: true,
    });
    expect(await files(factory)).toEqual(["d"]);
    expect(await rawAll(factory, "sessions")).toEqual(sessions);
    expect(await outbox.oldest(10)).toEqual(waiting);
    expect((await rawAll(factory, "sync")).keys).toContain("feed");
  });
});
