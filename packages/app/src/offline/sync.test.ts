import type { Feed, ItemsIndex, Manifest } from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import type { SavedContentSource } from "../content/saved-source";
import {
  ContentError,
  type CatalogSource,
  type EntryManifest,
} from "../content/source";
import type { SessionState } from "../session/types";
import {
  deckManifest,
  listenManifest,
  quizManifest,
  sessionState,
} from "../testing/fixtures";
import { eventN } from "../testing/idb";
import {
  blobOf,
  feedOf,
  indexOf,
  memoryOutbox,
  memorySaved,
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
const feed: Feed = feedOf(1, ["a", "b", "c", "d", "q"]);

/** The catalog's answers, which the sync round never asks for. */
const unusedAnswers: CatalogSource = {
  items: () => Promise.reject(new Error("unused")),
  topics: () => Promise.reject(new Error("unused")),
  progress: () => Promise.reject(new Error("unused")),
};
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
    autoSave?: boolean;
    picks?: string[];
    current?: Manifest | null;
    finished?: SessionState[];
    full?: (id: string) => boolean;
    persistResult?: PersistResult;
    feedError?: Error;
  } = {},
) {
  const clock = { now: T0 };
  const saved = memorySaved(
    options.full === undefined ? {} : { full: options.full },
  );
  const outbox = memoryOutbox();
  const sender = fakeSender();
  const flags = { copy: options.online === false };
  const network = {
    entry: vi.fn((m: EntryManifest) => Promise.resolve(blobOf(m.id))),
  };
  const source: SavedContentSource = {
    feed: () =>
      options.feedError === undefined
        ? Promise.resolve(feed)
        : Promise.reject(options.feedError),
    items: () => Promise.resolve(index),
    topics: () => Promise.reject(new Error("unused")),
    progress: () => Promise.reject(new Error("unused")),
    entry: () => Promise.reject(new Error("unused")),
    servedFromCopy: () => flags.copy,
    answers: unusedAnswers,
  };
  const picks = { value: options.picks ?? [] };
  const autoSave = { value: options.autoSave ?? true };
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
      Promise.resolve({
        listFinished: () => Promise.resolve(options.finished ?? []),
        peekCurrent: () =>
          Promise.resolve(
            options.current === undefined || options.current === null
              ? null
              : sessionState({ manifest: options.current }),
          ),
      }),
    settings: {
      autoSave: () => autoSave.value,
      picks: () => picks.value,
      setPicks: (next) => {
        picks.value = next;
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
    picks,
    autoSave,
  };
}

const ids = (store: ReturnType<typeof memorySaved>) =>
  [...store.entries.keys()].sort();

describe("a round with signal", () => {
  it("sends the outbox, saves the top 3 sessions and asks the phone to keep the storage", async () => {
    const { sync, saved, sender, persist, network } = setup();
    await sync.start();
    expect(sender.sent).toBe(1);
    // The top 3 are a, b and c. The quiz and the fourth deck are not kept.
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

  it("orders the cards with the finished sessions: a finished item gives up its place", async () => {
    const finished = [
      sessionState({
        manifest: manifestOf("a"),
        finishedAt: "2026-12-05T07:00:00.000Z",
        feedVersion: 1,
        step: "done",
        mainFinished: true,
      }),
    ];
    const { sync, saved } = setup({ finished });
    await sync.start();
    expect(ids(saved)).toEqual(["b/1", "c/1", "d/1"]);
  });

  it("saves a quiz that is in the top 3 with no download", async () => {
    const { saved, network } = setup({
      finished: [],
    });
    // Make the quiz first in the feed.
    const quizFirst = feedOf(1, ["q", "a", "b"]);
    const again = createSync({
      source: {
        feed: () => Promise.resolve(quizFirst),
        items: () => Promise.resolve(index),
        topics: () => Promise.reject(new Error("unused")),
        progress: () => Promise.reject(new Error("unused")),
        entry: () => Promise.reject(new Error("unused")),
        servedFromCopy: () => false,
        answers: unusedAnswers,
      },
      network,
      saved,
      outbox: memoryOutbox().store,
      sender: fakeSender(),
      session: () =>
        Promise.resolve({
          listFinished: () => Promise.resolve([]),
          peekCurrent: () => Promise.resolve(null),
        }),
      settings: {
        autoSave: () => true,
        picks: () => [],
        setPicks: () => undefined,
      },
      persist: () => Promise.resolve("granted"),
      now: () => T0,
    });
    await again.start();
    expect(again.snapshot().items.q).toEqual({ state: "saved" });
    expect(ids(saved)).toEqual(["a/1", "b/1"]);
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
      autoSave: true,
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

  it("deletes the saved items that left the top 3", async () => {
    const { sync, saved } = setup();
    await saved.putEntry("old", 1, blobOf("old"));
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
  });

  it("never deletes the item of the session in progress", async () => {
    const { sync, saved } = setup({ current: manifestOf("d") });
    await saved.putEntry("d", 1, blobOf("d"));
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1", "d/1"]);
  });

  it("does not fail when the session store cannot be read", async () => {
    const { saved } = setup();
    const broken = createSync({
      ...{
        source: {
          feed: () => Promise.resolve(feed),
          items: () => Promise.resolve(index),
          topics: () => Promise.reject(new Error("unused")),
          progress: () => Promise.reject(new Error("unused")),
          entry: () => Promise.reject(new Error("unused")),
          servedFromCopy: () => false,
          answers: unusedAnswers,
        },
        network: { entry: (m: EntryManifest) => Promise.resolve(blobOf(m.id)) },
        saved,
        outbox: memoryOutbox().store,
        sender: fakeSender(),
        settings: {
          autoSave: () => true,
          picks: () => [],
          setPicks: () => undefined,
        },
        persist: () => Promise.resolve("denied" as const),
        now: () => T0,
      },
      session: () => Promise.reject(new Error("no store")),
    });
    await broken.start();
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
  });

  it("does not fail when the persist call fails", async () => {
    const { sync, persist } = setup();
    persist.mockRejectedValueOnce(new Error("no"));
    await expect(sync.start()).resolves.toBeUndefined();
  });
});

describe("the Save-button setting", () => {
  it("saves nothing at open, and says each card is not saved", async () => {
    const { sync, saved, persist } = setup({ autoSave: false });
    await sync.start();
    expect(ids(saved)).toEqual([]);
    expect(sync.snapshot().autoSave).toBe(false);
    expect(sync.snapshot().items.a).toEqual({
      state: "not-saved",
      reason: "manual",
    });
    expect(persist).toHaveBeenCalled();
  });

  it("keeps the items that were saved by hand, and drops the others", async () => {
    const { sync, saved } = setup({ autoSave: false, picks: ["b"] });
    await saved.putEntry("a", 1, blobOf("a"));
    await saved.putEntry("b", 1, blobOf("b"));
    await sync.start();
    expect(ids(saved)).toEqual(["b/1"]);
  });

  it("downloads an item when Save is tapped, and keeps it", async () => {
    const { sync, saved, picks, clock } = setup({ autoSave: false });
    await sync.start();
    clock.now = new Date(T0.getTime() + 1000);
    await sync.saveItem(manifestOf("b"));
    expect(picks.value).toEqual(["b"]);
    expect(ids(saved)).toEqual(["b/1"]);
    expect(sync.snapshot().items.b).toEqual({ state: "saved" });
    expect(sync.snapshot().items.a).toEqual({
      state: "not-saved",
      reason: "manual",
    });
  });

  it("saves and deletes by the new setting when it changes", async () => {
    const { sync, saved, autoSave } = setup({ autoSave: false });
    await sync.start();
    expect(ids(saved)).toEqual([]);
    autoSave.value = true;
    await sync.settingsChanged();
    expect(ids(saved)).toEqual(["a/1", "b/1", "c/1"]);
    expect(sync.snapshot().autoSave).toBe(true);
  });
});

describe("a round with no network", () => {
  it("changes nothing that is saved, and works the statuses out from what is on the phone", async () => {
    const { sync, saved, flags, persist, network } = setup();
    await sync.start();
    const before = ids(saved);
    flags.copy = true;
    await sync.settingsChanged();
    expect(ids(saved)).toEqual(before);
    expect(network.entry).toHaveBeenCalledTimes(3);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(sync.snapshot().items.a).toEqual({ state: "saved" });
    expect(sync.snapshot().items.d).toEqual({
      state: "not-saved",
      reason: "manual",
    });
  });

  it("deletes nothing when it opens offline with an empty feed copy", async () => {
    const { sync, saved, flags } = setup({ online: false });
    await saved.putEntry("a", 1, blobOf("a"));
    await saved.putEntry("zzz", 1, blobOf("z"));
    expect(flags.copy).toBe(true);
    await sync.start();
    expect(ids(saved)).toEqual(["a/1", "zzz/1"]);
    expect(sync.snapshot().items.a).toEqual({ state: "saved" });
  });

  it("keeps the reason of an earlier failure for an item that is still not saved", async () => {
    const { sync, flags } = setup({ full: (id) => id === "b" });
    await sync.start();
    flags.copy = true;
    await sync.settingsChanged();
    expect(sync.snapshot().items.b).toEqual({
      state: "not-saved",
      reason: "storage-full",
    });
  });

  it("does nothing, and does not throw, when there is no copy and no network", async () => {
    const { sync, saved, persist } = setup({
      feedError: new ContentError("offline", "no connection"),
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
    await sync.settingsChanged();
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
