import type {
  Feed,
  ItemsIndex,
  Manifest,
  ProgressIndex,
  StudyEventInput,
  TopicsIndex,
} from "@joes-learning-app/schema";
import {
  NEVER_SYNCED,
  StorageFullError,
  doneItems,
  type OutboxStore,
  type SavedStore,
  type SyncState,
} from "../offline/types";
import { eventN } from "./idb";

/** What the offline tests share: a feed, an index and events, built from plain lists. */

/** A feed of the given version, with one entry for each item, ranked in the order given. */
export function feedOf(version: number, items: readonly string[]): Feed {
  return {
    version,
    entries: items.map((item, place) => ({
      item,
      rank: place + 1,
      why: `Why ${item}.`,
      warmup: [],
    })),
    lastFetchedAt: null,
  };
}

/** An index of the manifests, each published one hour after the one before. */
export function indexOf(manifests: readonly Manifest[]): ItemsIndex {
  return {
    items: manifests.map((manifest, place) => ({
      manifest,
      publishedAt: new Date(
        Date.UTC(2026, 11, 4, 9 + place, 0, 0),
      ).toISOString(),
    })),
  };
}

/** Phone topics of one phase each, `[id, items]`, published at one time. */
export function topicsOf(
  topics: readonly (readonly [string, readonly string[]])[],
): TopicsIndex {
  return {
    topics: topics.map(([id, items]) => ({
      topic: {
        id,
        version: 1,
        title: `Topic ${id}`,
        summary: `About ${id}.`,
        screen: "phone",
        phases: [{ title: "First", items: [...items] }],
      },
      publishedAt: "2026-12-04T09:00:00.000Z",
    })),
  };
}

/** The server's progress: one done of each item, and no reset. */
export function progressOf(items: readonly string[]): ProgressIndex {
  return {
    progress: items.map((item) => ({
      item,
      done: 1,
      lastDoneAt: "2026-12-05T09:00:00.000Z",
      resetAt: null,
    })),
  };
}

/** The events 1 to `count`, in the order of their time. */
export function events(count: number): StudyEventInput[] {
  return Array.from({ length: count }, (_, i) => eventN(i + 1));
}

/** A file of `text`, as the entry of an item. */
export const blobOf = (text: string): Blob =>
  new Blob([text], { type: "text/html" });

/** The text of a blob. */
export const textOf = (blob: Blob | null): Promise<string | null> =>
  blob === null ? Promise.resolve(null) : blob.text();

/** An outbox in memory. `waiting` is the live list, oldest first. */
export function memoryOutbox(initial: readonly StudyEventInput[] = []) {
  const waiting: StudyEventInput[] = [...initial];
  const refused = new Map<string, string>();
  const store = {
    settleCalls: 0,
    oldest: (limit: number) => Promise.resolve(waiting.slice(0, limit)),
    count: () => Promise.resolve(waiting.length),
    settle(
      stored: readonly string[],
      move: readonly { id: string; reason: string }[],
    ) {
      store.settleCalls += 1;
      const drop = (id: string) => {
        const at = waiting.findIndex((e) => e.id === id);
        if (at >= 0) waiting.splice(at, 1);
        return at >= 0;
      };
      for (const id of stored) drop(id);
      for (const { id, reason } of move) if (drop(id)) refused.set(id, reason);
      return Promise.resolve();
    },
    refusedCount: () => Promise.resolve(refused.size),
    waitingDone: () => Promise.resolve(doneItems(waiting)),
  } satisfies OutboxStore & { settleCalls: number };
  return { store: store as OutboxStore & typeof store, waiting, refused };
}

/**
 * A saved store in memory. `full` makes `putEntry` reject with a StorageFullError, and `broken` names
 * the methods that reject (with an Error), so that a test can break one part.
 */
export function memorySaved(
  options: { full?: (id: string) => boolean } = {},
): SavedStore & {
  readonly entries: Map<string, Blob>;
  readonly state: {
    feed: Feed | null;
    index: ItemsIndex | null;
    topics: TopicsIndex | null;
    progress: ProgressIndex | null;
    sync: SyncState;
  };
  readonly broken: Set<string>;
} {
  const entries = new Map<string, Blob>();
  const state: {
    feed: Feed | null;
    index: ItemsIndex | null;
    topics: TopicsIndex | null;
    progress: ProgressIndex | null;
    sync: SyncState;
  } = {
    feed: null,
    index: null,
    topics: null,
    progress: null,
    sync: { ...NEVER_SYNCED },
  };
  const broken = new Set<string>();
  const failed = (method: string) =>
    Promise.reject(new Error(`${method} is broken`));
  const key = (id: string, version: number) => `${id}/${String(version)}`;
  return {
    entries,
    state,
    broken,
    getFeed: () => {
      if (broken.has("getFeed")) return failed("getFeed");
      return Promise.resolve(state.feed);
    },
    putFeed: (feed) => {
      if (broken.has("putFeed")) return failed("putFeed");
      state.feed = feed;
      return Promise.resolve();
    },
    getIndex: () => {
      if (broken.has("getIndex")) return failed("getIndex");
      return Promise.resolve(state.index);
    },
    putIndex: (index) => {
      if (broken.has("putIndex")) return failed("putIndex");
      state.index = index;
      return Promise.resolve();
    },
    getTopics: () => {
      if (broken.has("getTopics")) return failed("getTopics");
      return Promise.resolve(state.topics);
    },
    putTopics: (topics) => {
      if (broken.has("putTopics")) return failed("putTopics");
      state.topics = topics;
      return Promise.resolve();
    },
    getProgress: () => {
      if (broken.has("getProgress")) return failed("getProgress");
      return Promise.resolve(state.progress);
    },
    putProgress: (progress) => {
      if (broken.has("putProgress")) return failed("putProgress");
      state.progress = progress;
      return Promise.resolve();
    },
    getEntry: (id, version) => {
      if (broken.has("getEntry")) return failed("getEntry");
      return Promise.resolve(entries.get(key(id, version)) ?? null);
    },
    putEntry: (id, version, blob) => {
      if (broken.has("putEntry")) return failed("putEntry");
      if (options.full?.(id) === true) {
        return Promise.reject(new StorageFullError());
      }
      entries.set(key(id, version), blob);
      return Promise.resolve();
    },
    listEntries: () => {
      if (broken.has("listEntries")) return failed("listEntries");
      return Promise.resolve(
        [...entries.keys()].map((k) => {
          const at = k.lastIndexOf("/");
          return { id: k.slice(0, at), version: Number(k.slice(at + 1)) };
        }),
      );
    },
    deleteEntry: (id, version) => {
      if (broken.has("deleteEntry")) return failed("deleteEntry");
      entries.delete(key(id, version));
      return Promise.resolve();
    },
    getSync: () => {
      if (broken.has("getSync")) return failed("getSync");
      return Promise.resolve(state.sync);
    },
    setSync: (change) => {
      if (broken.has("setSync")) return failed("setSync");
      state.sync = { ...state.sync, ...change };
      return Promise.resolve();
    },
  };
}

/** Timers that a test fires by hand. */
export function fakeTimers() {
  let next = 1;
  const pending = new Map<number, { callback: () => void; ms: number }>();
  return {
    setTimeout(callback: () => void, ms: number): number {
      const id = next++;
      pending.set(id, { callback, ms });
      return id;
    },
    clearTimeout(id: unknown): void {
      pending.delete(id as number);
    },
    /** The waits of the timers that are set, oldest first. */
    get waits(): number[] {
      return [...pending.values()].map((t) => t.ms);
    },
    /** Fires the oldest timer, and returns its wait. */
    fire(): number {
      const first = pending.entries().next();
      if (first.done) throw new Error("no timer is set");
      const [id, timer] = first.value;
      pending.delete(id);
      timer.callback();
      return timer.ms;
    },
  };
}
