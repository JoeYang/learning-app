import type { ItemsIndex, Manifest } from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { ContentError, type EntryManifest } from "../content/source";
import {
  deckManifest,
  listenManifest,
  quizManifest,
  sessionState,
} from "../testing/fixtures";
import { doneN, eventN } from "../testing/idb";
import {
  blobOf,
  indexOf,
  memoryOutbox,
  memorySaved,
  progressOf,
  topicsOf,
} from "../testing/offline";
import type { OutboxSender, SendResult } from "./outbox-sender";
import type { PersistResult } from "./persist";
import { MIN_ROUND_GAP_MS, createSync, startSync } from "./sync";

const T0 = new Date("2026-12-05T08:12:00.000Z");

const deck = (id: string) => deckManifest({ id, title: `Deck ${id}` });
const manifests: Manifest[] = [
  deck("a"),
  deck("b"),
  listenManifest({ id: "c", title: "Listen c" }),
  deck("d"),
  quizManifest({ id: "q" }),
];
const manifestOf = (id: string): Manifest => {
  const found = manifests.find((m) => m.id === id);
  if (found === undefined) throw new Error(`no manifest ${id}`);
  return found;
};
/** The live items, in this order: decks a and b, listen c, deck d, quiz q. */
const index: ItemsIndex = indexOf(manifests);

function fakeSender() {
  const listeners = new Set<() => void>();
  const sender = {
    sent: 0,
    kicked: 0,
    send: vi.fn((): Promise<SendResult> => {
      sender.sent += 1;
      return Promise.resolve("empty");
    }),
    kick: vi.fn(() => {
      sender.kicked += 1;
    }),
    pause: vi.fn(),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    ended: () => {
      for (const l of listeners) l();
    },
  };
  return sender satisfies OutboxSender & Record<string, unknown>;
}

function setup(
  options: {
    online?: boolean;
    /** The downloads: null is no record. By default a, b and c were downloaded. */
    picks?: string[] | null;
    /** The page cannot keep the downloads (no localStorage). */
    picksNotKept?: boolean;
    /** The saved items of a phone from before were adopted already. By default they were. */
    adopted?: boolean;
    /** The page cannot keep that they were adopted. */
    adoptedNotKept?: boolean;
    current?: Manifest | null;
    /** What the network does for the entry file of an item. */
    entry?: (manifest: EntryManifest) => Promise<Blob>;
    full?: (id: string) => boolean;
    persistResult?: PersistResult;
    /** The items index the network answers with. */
    index?: ItemsIndex;
    /** The index can be had neither from the network nor from the copy. */
    itemsError?: Error;
    /** The same, but it can be turned off: see `flags.indexDown`. */
    indexDown?: boolean;
    /** The topics, or the progress, cannot be had: the route fails with this. */
    topicsError?: Error;
    progressError?: Error;
    /** The session in progress is finished: it is on its done screen. */
    finishedSession?: boolean;
    /** The session store does not open. */
    noSessionStore?: boolean;
  } = {},
) {
  const clock = { now: T0 };
  const saved = memorySaved(
    options.full === undefined ? {} : { full: options.full },
  );
  const outbox = memoryOutbox();
  const sender = fakeSender();
  const flags = {
    copy: options.online === false,
    indexDown: options.indexDown === true,
  };
  const network = {
    entry: vi.fn(
      options.entry ?? ((m: EntryManifest) => Promise.resolve(blobOf(m.id))),
    ),
  };
  const session = { current: options.current ?? null };
  // Each answer says for itself whether the copy gave it, as the saved source's do.
  const askIndex = vi.fn(() =>
    options.itemsError === undefined && !flags.indexDown
      ? Promise.resolve({
          value: options.index ?? index,
          fromCopy: flags.copy,
        })
      : Promise.reject(
          options.itemsError ?? new ContentError("offline", "no connection"),
        ),
  );
  // The topics and the progress are asked the same way, each with its own mark.
  const flagsFor = { topics: false, progress: false };
  const askTopics = vi.fn(() =>
    options.topicsError === undefined
      ? Promise.resolve({
          value: topicsOf([["t", ["a", "b"]]]),
          fromCopy: flags.copy || flagsFor.topics,
        })
      : Promise.reject(options.topicsError),
  );
  const askProgress = vi.fn(() =>
    options.progressError === undefined
      ? Promise.resolve({
          value: progressOf(["a"]),
          fromCopy: flags.copy || flagsFor.progress,
        })
      : Promise.reject(options.progressError),
  );
  const source = {
    answers: { items: askIndex, topics: askTopics, progress: askProgress },
  };
  const picks = {
    value: options.picks === undefined ? ["a", "b", "c"] : options.picks,
    writes: 0,
    notKept: options.picksNotKept === true,
  };
  const adoption = { done: options.adopted ?? true, writes: 0 };
  const persist = vi.fn(() =>
    Promise.resolve(options.persistResult ?? "granted"),
  );
  const sync = createSync({
    source,
    network,
    saved,
    outbox: outbox.store,
    sender,
    session: () =>
      options.noSessionStore === true
        ? Promise.reject(new Error("no store"))
        : Promise.resolve({
            peekCurrent: () =>
              Promise.resolve(
                session.current === null
                  ? null
                  : sessionState({
                      manifest: session.current,
                      finishedAt:
                        options.finishedSession === true
                          ? "2026-12-05T09:30:00.000Z"
                          : null,
                    }),
              ),
          }),
    settings: {
      picks: () => picks.value,
      setPicks: (next) => {
        picks.writes += 1;
        if (picks.notKept) return false;
        picks.value = next;
        return true;
      },
      adopted: () => adoption.done,
      setAdopted: () => {
        adoption.writes += 1;
        if (options.adoptedNotKept === true) return false;
        adoption.done = true;
        return true;
      },
    },
    persist,
    now: () => clock.now,
  });
  return {
    sync,
    saved,
    outbox,
    sender,
    network,
    persist,
    clock,
    flags,
    flagsFor,
    picks,
    adoption,
    session,
    askIndex,
    askTopics,
    askProgress,
  };
}

const ids = (store: ReturnType<typeof memorySaved>) =>
  [...store.entries.keys()].sort();

describe("a round with signal", () => {
  it("sends the outbox, saves the downloads and asks the phone to keep the storage", async () => {
    const { sync, saved, sender, persist, network, askIndex } = setup();
    await sync.start();
    expect(sender.sent).toBe(1);
    expect(askIndex).toHaveBeenCalledTimes(1);
    // The downloads are a, b and c. The quiz and the fourth deck are not kept.
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
    expect(network.entry).toHaveBeenCalledTimes(3);
    expect(persist).toHaveBeenCalledTimes(1);
    const items = sync.snapshot().items;
    expect(items.a).toEqual({ state: "saved" });
    expect(items.c).toEqual({ state: "saved" });
    expect(items.d).toEqual({ state: "not-saved", reason: "manual" });
    expect(items.q).toEqual({ state: "not-saved", reason: "manual" });
    expect(sync.snapshot().running).toBe(false);
  });

  it("saves a downloaded quiz with no download of a file", async () => {
    const { sync, saved, network } = setup({
      picks: ["q", "a", "b"],
      index: indexOf(["q", "a", "b", "c"].map(manifestOf)),
    });
    await sync.start();
    expect(sync.snapshot().items.q).toEqual({ state: "saved" });
    expect(ids(saved)).toEqual(["a/1", "b/1"]);
    expect(network.entry).toHaveBeenCalledTimes(2);
    expect(sync.snapshot().items.c).toEqual({
      state: "not-saved",
      reason: "manual",
    });
  });

  it("publishes the time of the last sync and what waits", async () => {
    const { sync, saved, outbox } = setup();
    outbox.waiting.push(eventN(1), eventN(2));
    await saved.setSync({ lastSyncedAt: T0.toISOString() });
    await sync.start();
    expect(sync.snapshot()).toMatchObject({
      lastSyncedAt: T0.toISOString(),
      waiting: 2,
      refused: 0,
      signedOut: false,
    });
  });

  it("publishes a refused count and the signed-out flag", async () => {
    const { sync, saved, outbox } = setup();
    outbox.refused.set("x", "bad");
    await saved.setSync({ signedOut: true });
    await sync.start();
    expect(sync.snapshot()).toMatchObject({ refused: 1, signedOut: true });
  });

  it("says storage-full for the item that does not fit, and saves the others", async () => {
    const { sync, saved } = setup({ full: (id) => id === "b" });
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "c/1"]);
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "storage-full",
    });
  });

  it("deletes the saved items that are not downloads", async () => {
    const { sync, saved } = setup();
    await saved.putEntry("old", 1, blobOf("old"));
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
  });

  it("never deletes the item of the session in progress, which is no download", async () => {
    const { sync, saved } = setup({ current: manifestOf("d") });
    await saved.putEntry("d", 1, blobOf("d"));
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1", "d/1"]);
  });

  it("does not fail when the session store cannot be read", async () => {
    const { sync, saved } = setup({ noSessionStore: true });
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
  });

  it("does not fail when the persist call fails", async () => {
    const { sync, persist } = setup();
    persist.mockRejectedValueOnce(new Error("no"));
    await expect(sync.start()).resolves.toBeUndefined();
  });
});

describe("the copies of the topics and the progress", () => {
  it("are asked for in a round that reached the network, so that the three copies age together", async () => {
    const { sync, askIndex, askTopics, askProgress } = setup();
    await sync.start();
    expect(askIndex).toHaveBeenCalledTimes(1);
    expect(askTopics).toHaveBeenCalledTimes(1);
    expect(askProgress).toHaveBeenCalledTimes(1);
  });

  it("are not asked for when the index came from the copy: there is no network", async () => {
    const { sync, askTopics, askProgress } = setup({ online: false });
    await sync.start();
    expect(askTopics).not.toHaveBeenCalled();
    expect(askProgress).not.toHaveBeenCalled();
  });

  it("ask for the progress only after the outbox was sent, so that a done that waits is in it", async () => {
    const { sync, sender, askProgress, askTopics } = setup();
    let release: (result: SendResult) => void = () => undefined;
    sender.send.mockImplementationOnce(
      () =>
        new Promise<SendResult>((resolve) => {
          release = resolve;
        }),
    );
    const round = sync.start();
    await vi.waitFor(() => {
      expect(askTopics).toHaveBeenCalled();
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(askProgress).not.toHaveBeenCalled();
    release("sent");
    await round;
    expect(askProgress).toHaveBeenCalledTimes(1);
  });

  it("do not stop the saving when a route fails, and the next trigger is not skipped", async () => {
    const { sync, saved, sender, clock } = setup({
      topicsError: new ContentError("status", "the site is down", {
        status: 503,
      }),
    });
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
    expect(sync.snapshot().running).toBe(false);
    clock.now = new Date(T0.getTime() + 1000);
    await sync.returned();
    expect(sender.sent).toBe(2);
  });

  it("do not stop the round when the progress fails", async () => {
    const { sync, saved, sender, clock } = setup({
      progressError: new ContentError("signed-out", "sign in again"),
    });
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
    clock.now = new Date(T0.getTime() + 1000);
    await sync.returned();
    expect(sender.sent).toBe(2);
  });

  it("make a round that did not refresh them one that did not reach the network: it is not counted for the 2 minute gap", async () => {
    const { sync, sender, clock, flagsFor } = setup();
    flagsFor.topics = true;
    await sync.start();
    clock.now = new Date(T0.getTime() + 1000);
    await sync.returned();
    expect(sender.sent).toBe(2);
    flagsFor.topics = false;
    flagsFor.progress = true;
    clock.now = new Date(T0.getTime() + 2000);
    await sync.returned();
    expect(sender.sent).toBe(3);
    flagsFor.progress = false;
    clock.now = new Date(T0.getTime() + 3000);
    await sync.returned();
    expect(sender.sent).toBe(4);
    clock.now = new Date(T0.getTime() + 4000);
    await sync.returned();
    expect(sender.sent).toBe(4);
  });
});

describe("what a round keeps", () => {
  it("saves nothing by itself: with no download there is only the session in progress", async () => {
    const { sync, saved, persist, network } = setup({ picks: [] });
    await sync.start();
    expect(ids(saved)).toEqual([]);
    expect(network.entry).not.toHaveBeenCalled();
    expect(sync.snapshot().downloaded).toEqual([]);
    expect(sync.snapshot().items.a).toEqual({
      state: "not-saved",
      reason: "manual",
    });
    expect(persist).toHaveBeenCalled();
  });

  it("publishes which items of the index were downloaded, in the order of the index", async () => {
    const { sync } = setup({ picks: ["d", "gone", "a"] });
    await sync.start();
    expect(sync.snapshot().downloaded).toEqual(["a", "d"]);
  });
});

describe("download", () => {
  it("downloads an item when Download is tapped, and keeps it", async () => {
    const { sync, saved, picks } = setup({ picks: [] });
    await sync.start();
    await sync.download(manifestOf("b"));
    expect(picks.value).toEqual(["b"]);
    expect(ids(saved)).toEqual(["b/1"]);
    expect(sync.snapshot().items.b).toEqual({ state: "saved" });
    expect(sync.snapshot().downloaded).toEqual(["b"]);
    expect(sync.snapshot().items.a).toEqual({
      state: "not-saved",
      reason: "manual",
    });
  });

  it("downloads at once, even less than 2 minutes after a round", async () => {
    const { sync, saved, clock } = setup({ picks: [] });
    await sync.start();
    clock.now = new Date(T0.getTime() + 1000);
    await sync.download(manifestOf("a"));
    expect(ids(saved)).toEqual(["a/1"]);
  });

  it("survives the next round: it is not dropped, and not downloaded again", async () => {
    const { sync, saved, clock, network } = setup({ picks: [] });
    await sync.start();
    await sync.download(manifestOf("b"));
    await sync.download(manifestOf("q"));
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(ids(saved)).toEqual(["b/1"]);
    expect(network.entry).toHaveBeenCalledTimes(1);
    expect(sync.snapshot().items.b).toEqual({ state: "saved" });
    expect(sync.snapshot().items.q).toEqual({ state: "saved" });
    expect(sync.snapshot().downloaded).toEqual(["b", "q"]);
  });

  it("keeps the downloads that came before", async () => {
    const { sync, saved, picks } = setup({ picks: ["a"] });
    await sync.start();
    await sync.download(manifestOf("b"));
    expect(picks.value).toEqual(["a", "b"]);
    expect(ids(saved)).toEqual(["a/1", "b/1"]);
  });

  it("is the same when tapped twice", async () => {
    const { sync, saved, picks, network } = setup({ picks: [] });
    await sync.start();
    await Promise.all([
      sync.download(manifestOf("b")),
      sync.download(manifestOf("b")),
    ]);
    expect(picks.value).toEqual(["b"]);
    expect(ids(saved)).toEqual(["b/1"]);
    expect(network.entry).toHaveBeenCalledTimes(1);
  });

  it("says that the phone is full, and leaves no half-saved item", async () => {
    const { sync, saved } = setup({ picks: [], full: (id) => id === "b" });
    await sync.start();
    await sync.download(manifestOf("b"));
    expect(ids(saved)).toEqual([]);
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "storage-full",
    });
  });

  it("says that the download failed when it stops halfway, and leaves no half-saved item", async () => {
    const { sync, saved } = setup({
      picks: [],
      entry: () => Promise.reject(new TypeError("the connection dropped")),
    });
    await sync.start();
    await sync.download(manifestOf("b"));
    expect(ids(saved)).toEqual([]);
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "error",
    });
    expect(sync.snapshot().running).toBe(false);
  });

  it("tries again at the next round when it failed, and saves the item once the network works", async () => {
    let works = false;
    const { sync, saved, clock } = setup({
      picks: [],
      entry: (m) =>
        works ? Promise.resolve(blobOf(m.id)) : Promise.reject(new Error("no")),
    });
    await sync.start();
    await sync.download(manifestOf("b"));
    expect(ids(saved)).toEqual([]);
    works = true;
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(ids(saved)).toEqual(["b/1"]);
    expect(sync.snapshot().items.b).toEqual({ state: "saved" });
  });

  it("is kept for the next round when there is no signal, and downloaded then", async () => {
    const { sync, saved, flags, picks, clock, network } = setup({
      online: false,
      picks: [],
    });
    await sync.start();
    await sync.download(manifestOf("b"));
    expect(picks.value).toEqual(["b"]);
    expect(ids(saved)).toEqual([]);
    expect(network.entry).not.toHaveBeenCalled();
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "manual",
    });
    flags.copy = false;
    clock.now = new Date(T0.getTime() + 1000);
    await sync.returned();
    expect(ids(saved)).toEqual(["b/1"]);
  });

  it("says that the download failed when the phone cannot remember it, and downloads nothing", async () => {
    const { sync, saved, network } = setup({ picks: [], picksNotKept: true });
    await sync.start();
    await sync.download(manifestOf("b"));
    expect(ids(saved)).toEqual([]);
    expect(network.entry).not.toHaveBeenCalled();
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "error",
    });
    expect(sync.snapshot().downloaded).toEqual([]);
  });

  it("waits for the round that runs, and then runs its own", async () => {
    const { sync, saved, sender } = setup({ picks: [] });
    const first = sync.start();
    const second = sync.download(manifestOf("b"));
    await Promise.all([first, second]);
    expect(sender.sent).toBe(2);
    expect(ids(saved)).toEqual(["b/1"]);
  });
});

describe("the saved items of a phone from before", () => {
  // Only the downloads are kept, so that a file that was not adopted is deleted.
  const phone = (options: Parameters<typeof setup>[0] = {}) =>
    setup({ adopted: false, picks: null, ...options });
  const savedBefore = async (store: ReturnType<typeof memorySaved>) => {
    for (const id of ["a", "b", "c"]) await store.putEntry(id, 1, blobOf(id));
  };

  it("are adopted as downloads at the first round with signal: nothing saved is deleted", async () => {
    const { sync, saved, picks, adoption, network } = phone();
    await savedBefore(saved);
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
    expect(picks.value).toEqual(["a", "b", "c"]);
    expect(adoption.done).toBe(true);
    expect(network.entry).not.toHaveBeenCalled();
  });

  it("are adopted next to a record of downloads that is there already", async () => {
    const { sync, saved, picks } = phone({ picks: ["d", "a"] });
    await savedBefore(saved);
    await sync.start();
    expect(picks.value).toEqual(["d", "a", "b", "c"]);
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1", "d/1"]);
  });

  it("adopt only the items that the index has", async () => {
    const { sync, saved, picks } = phone();
    await savedBefore(saved);
    await saved.putEntry("retired", 1, blobOf("retired"));
    await sync.start();
    expect(picks.value).toEqual(["a", "b", "c"]);
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
  });

  it("are adopted once: a later round adopts nothing, and deletes a file that nothing downloaded", async () => {
    const { sync, saved, picks, adoption, clock } = phone();
    await savedBefore(saved);
    await sync.start();
    expect(picks.writes).toBe(1);
    expect(adoption.writes).toBe(1);
    await saved.putEntry("d", 1, blobOf("d"));
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(picks.writes).toBe(1);
    expect(adoption.writes).toBe(1);
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
  });

  it("are not adopted again when the record says they were: only the downloads are kept", async () => {
    const { sync, saved, picks, adoption } = phone({
      adopted: true,
      picks: ["b"],
    });
    await savedBefore(saved);
    await sync.start();
    expect(picks.writes).toBe(0);
    expect(adoption.writes).toBe(0);
    expect(ids(saved)).toEqual(["b/1"]);
  });

  it("are adopted at a round that the copy of the index answers: no signal, and nothing is deleted", async () => {
    const { sync, saved, picks, adoption } = phone({ online: false });
    await savedBefore(saved);
    await sync.start();
    expect(picks.value).toEqual(["a", "b", "c"]);
    expect(adoption.done).toBe(true);
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
    expect(sync.snapshot().items.a).toEqual({ state: "saved" });
  });

  it("leave no record of downloads, and set the flag, when nothing is saved", async () => {
    const { sync, picks, adoption } = phone();
    await sync.start();
    expect(picks.value).toBeNull();
    expect(adoption.done).toBe(true);
  });

  it("are adopted before Download adds an item: the first round had no signal, and Download loses nothing", async () => {
    const { sync, saved, picks, flags } = phone({ online: false });
    await savedBefore(saved);
    await sync.start();
    flags.copy = false;
    await sync.download(manifestOf("d"));
    expect(picks.value).toEqual(["a", "b", "c", "d"]);
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1", "d/1"]);
  });

  it("are adopted at the next round when Download came before any index was known: nothing is deleted before", async () => {
    const { sync, saved, picks, flags, clock } = phone({ indexDown: true });
    await savedBefore(saved);
    await sync.start();
    await sync.download(manifestOf("d"));
    // No index: no round could say what to keep, so nothing was deleted, and only d is recorded.
    expect(picks.value).toEqual(["d"]);
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
    flags.indexDown = false;
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(picks.value).toEqual(["d", "a", "b", "c"]);
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1", "d/1"]);
  });

  it("are adopted again by the next change when the page could not keep that they were", async () => {
    const { sync, saved, picks, adoption } = phone({ adoptedNotKept: true });
    await savedBefore(saved);
    await sync.start();
    expect(adoption.done).toBe(false);
    await sync.download(manifestOf("d"));
    // The download tried once before it, and once more in its own round.
    expect(adoption.writes).toBe(3);
    expect(picks.value).toEqual(["a", "b", "c", "d"]);
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1", "d/1"]);
  });

  it("are still kept for the round when the page cannot keep the downloads, and the flag is not set", async () => {
    const { sync, saved, adoption } = phone({ picksNotKept: true });
    await savedBefore(saved);
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
    expect(adoption.done).toBe(false);
  });

  it("stop the round, delete nothing and set no flag when the saved list cannot be read", async () => {
    const { sync, saved, picks, adoption } = phone();
    await savedBefore(saved);
    saved.broken.add("listEntries");
    await sync.start();
    saved.broken.delete("listEntries");
    expect(picks.value).toBeNull();
    expect(adoption.done).toBe(false);
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
    expect(sync.snapshot().running).toBe(false);
  });
});

describe("remove", () => {
  /** A phone with b and c downloaded and saved, and the first round done. */
  async function downloaded(options: Parameters<typeof setup>[0] = {}) {
    const made = setup({ picks: ["b", "c"], ...options });
    await made.sync.start();
    return made;
  }

  it("takes a downloaded item off the phone: its file, its place among the downloads, its status", async () => {
    const { sync, saved, picks } = await downloaded();
    expect(ids(saved)).toEqual(["b/1", "c/1"]);
    await expect(sync.remove(manifestOf("b"))).resolves.toBe(true);
    expect(ids(saved)).toEqual(["c/1"]);
    expect(picks.value).toEqual(["c"]);
    expect(sync.snapshot().downloaded).toEqual(["c"]);
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "manual",
    });
    expect(sync.snapshot().items.c).toEqual({ state: "saved" });
  });

  it("is not downloaded again by the next round", async () => {
    const { sync, saved, clock, network } = await downloaded();
    await sync.remove(manifestOf("b"));
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(ids(saved)).toEqual(["c/1"]);
    expect(network.entry).toHaveBeenCalledTimes(2);
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "manual",
    });
  });

  it("can be undone by downloading the item again", async () => {
    const { sync, saved } = await downloaded();
    await sync.remove(manifestOf("b"));
    await sync.download(manifestOf("b"));
    expect(ids(saved)).toEqual(["b/1", "c/1"]);
    expect(sync.snapshot().downloaded).toEqual(["b", "c"]);
  });

  it("takes a downloaded quiz off the downloads: it has no file", async () => {
    const { sync, picks } = await downloaded({ picks: ["q"] });
    expect(sync.snapshot().items.q).toEqual({ state: "saved" });
    await sync.remove(manifestOf("q"));
    expect(picks.value).toEqual([]);
    expect(sync.snapshot().items.q).toEqual({
      state: "not-saved",
      reason: "manual",
    });
  });

  it("forgets why an earlier download failed", async () => {
    const { sync } = await downloaded({
      picks: ["b"],
      full: (id) => id === "b",
    });
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "storage-full",
    });
    await sync.remove(manifestOf("b"));
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "manual",
    });
  });

  it("never touches the outbox: its events stay, and nothing is sent or settled", async () => {
    const { sync, outbox, sender } = await downloaded();
    outbox.waiting.push(eventN(1), doneN(2, "b"));
    outbox.refused.set("x", "bad");
    const sent = sender.sent;
    await sync.remove(manifestOf("b"));
    await sync.removeAll();
    expect(outbox.waiting.map((e) => e.id)).toEqual([
      eventN(1).id,
      doneN(2, "b").id,
    ]);
    expect(outbox.refused.size).toBe(1);
    expect(outbox.store.settleCalls).toBe(0);
    expect(sender.sent).toBe(sent);
  });

  it("keeps the files of the item of the session in progress, and drops it from the downloads", async () => {
    const { sync, saved, picks } = await downloaded({
      current: manifestOf("b"),
    });
    await expect(sync.remove(manifestOf("b"))).resolves.toBe(true);
    expect(ids(saved)).toEqual(["b/1", "c/1"]);
    expect(picks.value).toEqual(["c"]);
    expect(sync.snapshot().downloaded).toEqual(["c"]);
    // Still on the phone, kept for the session: it is saved, and not a download.
    expect(sync.snapshot().items.b).toEqual({ state: "saved" });
  });

  it("publishes the item of the session in progress, so that its mark can say it is kept", async () => {
    const { sync, session } = await downloaded({ current: manifestOf("b") });
    expect(sync.snapshot().session).toBe("b");
    await sync.remove(manifestOf("b"));
    expect(sync.snapshot().session).toBe("b");
    session.current = null;
    await sync.remove(manifestOf("c"));
    expect(sync.snapshot().session).toBeNull();
  });

  it("publishes no session when none is in progress", async () => {
    const { sync } = await downloaded();
    expect(sync.snapshot().session).toBeNull();
  });

  it("keeps the files of a finished session left on its done screen too", async () => {
    const { sync, saved } = await downloaded({
      current: manifestOf("b"),
      finishedSession: true,
    });
    await sync.remove(manifestOf("b"));
    expect(ids(saved)).toEqual(["b/1", "c/1"]);
  });

  it("lets the files go once another session starts", async () => {
    const { sync, saved, session, clock } = await downloaded({
      current: manifestOf("b"),
    });
    await sync.remove(manifestOf("b"));
    expect(ids(saved)).toEqual(["b/1", "c/1"]);
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    // The same session: the files stay.
    expect(ids(saved)).toEqual(["b/1", "c/1"]);
    session.current = manifestOf("d");
    clock.now = new Date(T0.getTime() + 2 * MIN_ROUND_GAP_MS);
    await sync.returned();
    // b/1 goes. d/1 is downloaded: it is the item of the session in progress now.
    expect(ids(saved)).toEqual(["c/1", "d/1"]);
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "manual",
    });
  });

  it("keeps the version that the session in progress began with, and removes the newer one", async () => {
    const newer = deckManifest({ id: "b", title: "Deck b", version: 2 });
    const { sync, saved } = setup({
      picks: ["b"],
      index: indexOf([manifestOf("a"), newer]),
      current: manifestOf("b"),
    });
    await sync.start();
    expect(ids(saved)).toEqual(["b/1", "b/2"]);
    await sync.remove(newer);
    expect(ids(saved)).toEqual(["b/1"]);
  });

  it("waits for a download that is running, and removes the item after it was saved: nothing is half-saved", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { sync, saved, picks, network, clock } = setup({
      picks: [],
      entry: async (m) => {
        await gate;
        return blobOf(m.id);
      },
    });
    await sync.start();
    const downloading = sync.download(manifestOf("b"));
    await vi.waitFor(() => {
      expect(sync.snapshot().items.b).toEqual({ state: "saving" });
    });
    const removing = sync.remove(manifestOf("b"));
    await Promise.resolve();
    expect(ids(saved)).toEqual([]);
    release();
    await Promise.all([downloading, removing]);
    expect(ids(saved)).toEqual([]);
    expect(picks.value).toEqual([]);
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "manual",
    });
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(ids(saved)).toEqual([]);
    expect(network.entry).toHaveBeenCalledTimes(1);
  });

  it("says that it could not remove when the phone will not delete the file, and leaves the item downloaded", async () => {
    const { sync, saved, picks } = await downloaded();
    saved.broken.add("deleteEntry");
    await expect(sync.remove(manifestOf("b"))).resolves.toBe(false);
    saved.broken.delete("deleteEntry");
    expect(sync.snapshot().items.b).toEqual({ state: "remove-failed" });
    expect(ids(saved)).toEqual(["b/1", "c/1"]);
    expect(picks.value).toEqual(["b", "c"]);
    expect(sync.snapshot().downloaded).toEqual(["b", "c"]);
  });

  it("is whole again at the next round after an error in the middle of a remove: no half-removed item", async () => {
    const newer = deckManifest({ id: "b", title: "Deck b", version: 2 });
    const { sync, saved, picks, clock } = setup({
      picks: ["b"],
      index: indexOf([manifestOf("a"), newer]),
    });
    await sync.start();
    // An older version that an earlier failed download left, next to the saved newer one.
    await saved.putEntry("b", 1, blobOf("old"));
    const real = saved.deleteEntry.bind(saved);
    saved.deleteEntry = (id, version) =>
      version === 1
        ? Promise.reject(new Error("the disk failed"))
        : real(id, version);
    await expect(sync.remove(newer)).resolves.toBe(false);
    saved.deleteEntry = real;
    expect(sync.snapshot().items.b).toEqual({ state: "remove-failed" });
    // The item is still a download: it is not left as neither removed nor downloaded.
    expect(picks.value).toEqual(["b"]);
    expect(sync.snapshot().downloaded).toEqual(["b"]);
    // The next round saves its current version again, and drops the old one.
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(ids(saved)).toEqual(["b/2"]);
    expect(sync.snapshot().items.b).toEqual({ state: "saved" });
  });

  it("says that it could not remove when the page cannot keep the downloads, and the next round saves the item again", async () => {
    const { sync, saved, picks, clock, network } = await downloaded();
    picks.notKept = true;
    await expect(sync.remove(manifestOf("b"))).resolves.toBe(false);
    expect(sync.snapshot().items.b).toEqual({ state: "remove-failed" });
    expect(picks.value).toEqual(["b", "c"]);
    picks.notKept = false;
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(ids(saved)).toEqual(["b/1", "c/1"]);
    expect(network.entry).toHaveBeenCalledTimes(3);
    expect(sync.snapshot().items.b).toEqual({ state: "saved" });
  });

  it("does not fail when nothing is saved for the item", async () => {
    const { sync } = await downloaded();
    await expect(sync.remove(manifestOf("a"))).resolves.toBe(true);
  });

  it("works before the first round has run: no item to look at, nothing thrown", async () => {
    const { sync } = setup({ picks: ["b"] });
    await expect(sync.remove(manifestOf("b"))).resolves.toBe(true);
    expect(sync.snapshot().running).toBe(false);
  });

  it("does not stop the adoption when it comes before any round: the record it writes is no flag, and the other saved items stay", async () => {
    const { sync, saved, picks, adoption } = setup({
      picks: null,
      adopted: false,
    });
    for (const id of ["a", "b", "c"]) await saved.putEntry(id, 1, blobOf(id));
    await expect(sync.remove(manifestOf("a"))).resolves.toBe(true);
    expect(picks.value).toEqual([]);
    expect(adoption.done).toBe(false);
    expect(ids(saved)).toEqual(["b/1", "c/1"]);
    await sync.start();
    expect(picks.value).toEqual(["b", "c"]);
    expect(adoption.done).toBe(true);
    expect(ids(saved)).toEqual(["b/1", "c/1"]);
  });

  it("adopts the saved items first when an index is known and the flag is not set", async () => {
    const { sync, saved, picks, adoption } = setup({
      picks: ["x"],
      adopted: false,
      adoptedNotKept: true,
    });
    await sync.start();
    for (const id of ["a", "b"]) await saved.putEntry(id, 1, blobOf(id));
    expect(adoption.done).toBe(false);
    await expect(sync.remove(manifestOf("a"))).resolves.toBe(true);
    expect(picks.value).toEqual(["x", "b"]);
    expect(ids(saved)).toEqual(["b/1"]);
  });
});

describe("remove all", () => {
  async function downloaded(options: Parameters<typeof setup>[0] = {}) {
    const made = setup({ picks: ["a", "b", "q"], ...options });
    await made.sync.start();
    return made;
  }

  it("takes every saved item off the phone, and the downloads with them", async () => {
    const { sync, saved, picks } = await downloaded();
    expect(ids(saved)).toEqual(["a/1", "b/1"]);
    await expect(sync.removeAll()).resolves.toEqual({
      worked: true,
      keptForSession: false,
    });
    expect(ids(saved)).toEqual([]);
    expect(picks.value).toEqual([]);
    expect(sync.snapshot().downloaded).toEqual([]);
    expect(sync.snapshot().items.a).toEqual({
      state: "not-saved",
      reason: "manual",
    });
    expect(sync.snapshot().items.q).toEqual({
      state: "not-saved",
      reason: "manual",
    });
  });

  it("keeps the outbox: the answers that wait are still there", async () => {
    const { sync, outbox, sender } = await downloaded();
    outbox.waiting.push(eventN(1), doneN(2, "b"));
    const sent = sender.sent;
    await sync.removeAll();
    expect(outbox.waiting).toHaveLength(2);
    expect(outbox.store.settleCalls).toBe(0);
    expect(sender.sent).toBe(sent);
    expect(await outbox.store.waitingDone()).toEqual(["b"]);
  });

  it("keeps the files of the item of the session in progress", async () => {
    const { sync, saved } = await downloaded({ current: manifestOf("b") });
    await expect(sync.removeAll()).resolves.toEqual({
      worked: true,
      keptForSession: true,
    });
    expect(ids(saved)).toEqual(["b/1"]);
    expect(sync.snapshot().downloaded).toEqual([]);
    expect(sync.snapshot().items.b).toEqual({ state: "saved" });
  });

  it("does not download anything again at the next round", async () => {
    const { sync, saved, clock, network } = await downloaded();
    await sync.removeAll();
    const count = network.entry.mock.calls.length;
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(ids(saved)).toEqual([]);
    expect(network.entry).toHaveBeenCalledTimes(count);
  });

  it("removes what it can when one file will not go, and says which item stayed", async () => {
    const { sync, saved, picks } = await downloaded();
    const real = saved.deleteEntry.bind(saved);
    saved.deleteEntry = (id, version) =>
      id === "a"
        ? Promise.reject(new Error("the disk failed"))
        : real(id, version);
    await expect(sync.removeAll()).resolves.toMatchObject({ worked: false });
    expect(ids(saved)).toEqual(["a/1"]);
    // The item that stayed is still a download, so it is whole; the others are gone.
    expect(picks.value).toEqual(["a"]);
    expect(sync.snapshot().downloaded).toEqual(["a"]);
    expect(sync.snapshot().items.a).toEqual({ state: "remove-failed" });
    expect(sync.snapshot().items.q).toEqual({
      state: "not-saved",
      reason: "manual",
    });
  });

  it("changes nothing when the saved list cannot be read", async () => {
    const { sync, saved, picks } = await downloaded();
    saved.broken.add("listEntries");
    await expect(sync.removeAll()).resolves.toMatchObject({ worked: false });
    saved.broken.delete("listEntries");
    expect(ids(saved)).toEqual(["a/1", "b/1"]);
    expect(picks.value).toEqual(["a", "b", "q"]);
  });

  it("says that no file was kept for a session when the item of the session has none", async () => {
    const { sync } = await downloaded({ current: manifestOf("q") });
    await expect(sync.removeAll()).resolves.toEqual({
      worked: true,
      keptForSession: false,
    });
  });

  it("leaves nothing to a later adoption: a phone from before has every saved item removed, and no stray comes back", async () => {
    const { sync, saved, picks, clock } = setup({
      picks: null,
      adopted: false,
    });
    for (const id of ["a", "b", "c"]) await saved.putEntry(id, 1, blobOf(id));
    await expect(sync.removeAll()).resolves.toEqual({
      worked: true,
      keptForSession: false,
    });
    expect(ids(saved)).toEqual([]);
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.start();
    expect(ids(saved)).toEqual([]);
    expect(picks.value).toEqual([]);
  });

  it("waits for the round that runs", async () => {
    const { sync, saved } = setup({ picks: ["a", "b"] });
    const round = sync.start();
    const removing = sync.removeAll();
    await Promise.all([round, removing]);
    expect(ids(saved)).toEqual([]);
  });
});

describe("a round with no network", () => {
  it("changes nothing that is saved, and works the statuses out from what is on the phone", async () => {
    const { sync, saved, flags, persist, network, clock } = setup();
    await sync.start();
    const before = ids(saved);
    flags.copy = true;
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(ids(saved)).toEqual(before);
    expect(network.entry).toHaveBeenCalledTimes(3);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(sync.snapshot().items.a).toEqual({ state: "saved" });
    expect(sync.snapshot().items.d).toEqual({
      state: "not-saved",
      reason: "manual",
    });
  });

  it("deletes nothing when it opens offline and the copy of the index answers", async () => {
    const { sync, saved, flags } = setup({ online: false });
    await saved.putEntry("a", 1, blobOf("a"));
    await saved.putEntry("zzz", 1, blobOf("z"));
    expect(flags.copy).toBe(true);
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "zzz/1"]);
    expect(sync.snapshot().items.a).toEqual({ state: "saved" });
  });

  it("keeps the reason of an earlier failure for an item that is still not saved", async () => {
    const { sync, flags, clock } = setup({ full: (id) => id === "b" });
    await sync.start();
    flags.copy = true;
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "storage-full",
    });
  });

  it("does nothing, and does not throw, when there is no copy and no network", async () => {
    const { sync, saved, persist } = setup({
      itemsError: new ContentError("offline", "no connection"),
    });
    await expect(sync.start()).resolves.toBeUndefined();
    expect(ids(saved)).toEqual([]);
    expect(persist).not.toHaveBeenCalled();
    expect(sync.snapshot().running).toBe(false);
  });
});

describe("when a round runs", () => {
  it("skips a round that begins less than 2 minutes after the last one", async () => {
    const { sync, sender, clock } = setup();
    await sync.start();
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS - 1);
    await sync.returned();
    expect(sender.sent).toBe(1);
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    await sync.returned();
    expect(sender.sent).toBe(2);
  });

  it("runs one round at a time", async () => {
    const { sync, sender } = setup();
    await Promise.all([sync.start(), sync.returned(), sync.start()]);
    expect(sender.sent).toBe(1);
  });

  it("runs again at once after a round that found no network", async () => {
    const { sync, sender, flags } = setup({ online: false });
    await sync.start();
    flags.copy = false;
    await sync.returned();
    expect(sender.sent).toBe(2);
  });

  it("counts what waits when events are queued, and asks the sender to send", async () => {
    const { sync, sender, outbox } = setup();
    await sync.start();
    outbox.waiting.push(eventN(1));
    sync.queued();
    expect(sender.kicked).toBe(1);
    await vi.waitFor(() => {
      expect(sync.snapshot().waiting).toBe(1);
    });
  });

  it("counts again when a send ends", async () => {
    const { sync, sender, outbox } = setup();
    await sync.start();
    outbox.waiting.push(eventN(1), eventN(2));
    sender.ended();
    await vi.waitFor(() => {
      expect(sync.snapshot().waiting).toBe(2);
    });
  });

  it("tells its subscribers about each change", async () => {
    const { sync } = setup();
    const heard = vi.fn();
    const stop = sync.subscribe(heard);
    await sync.start();
    expect(heard).toHaveBeenCalled();
    const count = heard.mock.calls.length;
    stop();
    await sync.download(manifestOf("d"));
    expect(heard.mock.calls.length).toBe(count);
  });
});

describe("startSync", () => {
  it("runs a round at the start, and one when the page comes back to the front", async () => {
    const { sync, sender, clock } = setup();
    const state: { visibilityState: DocumentVisibilityState } = {
      visibilityState: "visible",
    };
    const doc = Object.assign(new EventTarget(), state);
    const stop = startSync(sync, { document: doc });
    await vi.waitFor(() => {
      expect(sender.sent).toBe(1);
      expect(sync.snapshot().running).toBe(false);
    });
    clock.now = new Date(T0.getTime() + MIN_ROUND_GAP_MS);
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    await Promise.resolve();
    expect(sender.sent).toBe(1);
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => {
      expect(sender.sent).toBe(2);
    });
    stop();
    clock.now = new Date(T0.getTime() + 2 * MIN_ROUND_GAP_MS);
    doc.dispatchEvent(new Event("visibilitychange"));
    await Promise.resolve();
    expect(sender.sent).toBe(2);
  });
});
