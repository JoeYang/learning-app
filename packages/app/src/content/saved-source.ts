import type {
  Feed,
  ItemsIndex,
  ProgressIndex,
  TopicsIndex,
} from "@joes-learning-app/schema";
import type { SavedStore } from "../offline/types";
import {
  ContentError,
  type ContentErrorKind,
  type ContentSource,
  type EntryManifest,
} from "./source";

/**
 * The kinds of failure after which the copy on the phone is used: no network, a stall, and a
 * login that has run out. A server that answers with a fault, a file that is not there, an
 * answer the schema refuses and a file that is too big are not about the network: they stay
 * errors, so that a fault of the server is shown and not hidden behind an old copy.
 */
const FALL_BACK: readonly ContentErrorKind[] = [
  "offline",
  "timeout",
  "signed-out",
];

/** A content source that can say whether its last answers came from the copy on the phone. */
export interface SavedContentSource extends ContentSource {
  /** True when the last answer to `feed` or to `items` was the copy, because the network failed. */
  servedFromCopy(): boolean;
  /**
   * True when the last answer to `items`, to `topics` or to `progress` was the copy, because the
   * network failed: what the catalog shows is then the last fetched copy, not the server's now.
   */
  catalogFromCopy(): boolean;
}

/**
 * Puts the phone's own copies in front of `network` (design 5.3).
 *
 * - `feed`, `items`, `topics` and `progress` ask the network first. A success is kept as the
 *   copy, and the time is recorded as the last sync. When the network fails (offline, a timeout,
 *   signed out) the copy answers, if there is one; signed out also sets the flag. With no copy,
 *   the first error is thrown again.
 * - `entry` uses the saved file of that id and version first, and the network when there is none.
 * - Two identical calls made at once share one request.
 *
 * A failure of the store never fails a call: the network's answer, or the copy that could be
 * read, is still given.
 */
export function withSaved(
  network: ContentSource,
  store: SavedStore,
  now: () => Date = () => new Date(),
): SavedContentSource {
  const fromCopy = {
    feed: false,
    items: false,
    topics: false,
    progress: false,
  };
  const inFlight = new Map<string, Promise<unknown>>();

  /** Runs `make` once for as long as another call with the same key is waiting. */
  function shared<T>(key: string, make: () => Promise<T>): Promise<T> {
    const running = inFlight.get(key);
    if (running !== undefined) return running as Promise<T>;
    const started = make().finally(() => {
      inFlight.delete(key);
    });
    inFlight.set(key, started);
    return started;
  }

  const synced = () =>
    store
      .setSync({ lastSyncedAt: now().toISOString(), signedOut: false })
      .catch(() => undefined);

  /** The network first, then the copy. */
  async function networkFirst<T>(
    which: keyof typeof fromCopy,
    fetchNetwork: () => Promise<T>,
    keep: (value: T) => Promise<void>,
    copy: () => Promise<T | null>,
  ): Promise<T> {
    let failure: unknown;
    try {
      const value = await fetchNetwork();
      await keep(value).catch(() => undefined);
      await synced();
      fromCopy[which] = false;
      return value;
    } catch (error) {
      failure = error;
    }
    if (failure instanceof ContentError && FALL_BACK.includes(failure.kind)) {
      if (failure.kind === "signed-out") {
        await store.setSync({ signedOut: true }).catch(() => undefined);
      }
      const saved = await copy().catch(() => null);
      if (saved !== null) {
        fromCopy[which] = true;
        return saved;
      }
    }
    throw failure;
  }

  return {
    servedFromCopy: () => fromCopy.feed || fromCopy.items,
    catalogFromCopy: () =>
      fromCopy.items || fromCopy.topics || fromCopy.progress,

    feed: (): Promise<Feed> =>
      shared("feed", () =>
        networkFirst(
          "feed",
          () => network.feed(),
          (feed) => store.putFeed(feed),
          () => store.getFeed(),
        ),
      ),

    items: (): Promise<ItemsIndex> =>
      shared("items", () =>
        networkFirst(
          "items",
          () => network.items(),
          (index) => store.putIndex(index),
          () => store.getIndex(),
        ),
      ),

    topics: (): Promise<TopicsIndex> =>
      shared("topics", () =>
        networkFirst(
          "topics",
          () => network.topics(),
          (topics) => store.putTopics(topics),
          () => store.getTopics(),
        ),
      ),

    progress: (): Promise<ProgressIndex> =>
      shared("progress", () =>
        networkFirst(
          "progress",
          () => network.progress(),
          (progress) => store.putProgress(progress),
          () => store.getProgress(),
        ),
      ),

    entry: (manifest: EntryManifest): Promise<Blob> =>
      shared(`entry/${manifest.id}/${String(manifest.version)}`, async () => {
        const saved = await store
          .getEntry(manifest.id, manifest.version)
          .catch(() => null);
        return saved ?? network.entry(manifest);
      }),
  };
}
