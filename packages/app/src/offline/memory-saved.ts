import type {
  Feed,
  ItemsIndex,
  ProgressIndex,
  TopicsIndex,
} from "@joes-learning-app/schema";
import { NEVER_SYNCED, type SavedStore, type SyncState } from "./types";

/**
 * The saved store for a phone that cannot open IndexedDB: the copies live as long as the page.
 * The app still runs and still sends its answers, but nothing is there for the next open.
 */
export function createMemorySaved(): SavedStore {
  let feed: Feed | null = null;
  let index: ItemsIndex | null = null;
  let topics: TopicsIndex | null = null;
  let progress: ProgressIndex | null = null;
  let sync: SyncState = NEVER_SYNCED;
  const entries = new Map<
    string,
    { id: string; version: number; blob: Blob }
  >();
  const key = (id: string, version: number) => `${id}/${String(version)}`;
  return {
    getFeed: () => Promise.resolve(feed),
    putFeed: (next) => {
      feed = next;
      return Promise.resolve();
    },
    getIndex: () => Promise.resolve(index),
    putIndex: (next) => {
      index = next;
      return Promise.resolve();
    },
    getTopics: () => Promise.resolve(topics),
    putTopics: (next) => {
      topics = next;
      return Promise.resolve();
    },
    getProgress: () => Promise.resolve(progress),
    putProgress: (next) => {
      progress = next;
      return Promise.resolve();
    },
    getEntry: (id, version) =>
      Promise.resolve(entries.get(key(id, version))?.blob ?? null),
    putEntry: (id, version, blob) => {
      entries.set(key(id, version), { id, version, blob });
      return Promise.resolve();
    },
    listEntries: () =>
      Promise.resolve(
        [...entries.values()].map(({ id, version }) => ({ id, version })),
      ),
    deleteEntry: (id, version) => {
      entries.delete(key(id, version));
      return Promise.resolve();
    },
    getSync: () => Promise.resolve(sync),
    setSync: (change) => {
      sync = { ...sync, ...change };
      return Promise.resolve();
    },
  };
}
