import type {
  Feed,
  ItemsIndex,
  ProgressIndex,
  StudyEventInput,
  TopicsIndex,
} from "@joes-learning-app/schema";

/**
 * The shapes of the offline layer (design 5.3). They are plain data and small interfaces, so
 * that the sender, the saver and the sync round can each be tested with a fake store.
 */

/** Thrown when the phone has no room for a saved item. It is its own kind, so that a card can say so. */
export class StorageFullError extends Error {
  constructor(message = "The phone has no room left.", cause?: unknown) {
    super(message, { cause });
    this.name = "StorageFullError";
  }
}

/** Which version of which item a saved entry file belongs to. */
export interface SavedKey {
  readonly id: string;
  readonly version: number;
}

/** What the app remembers about its last contact with the server. */
export interface SyncState {
  /** An ISO time: when the app last heard the server answer, or null when it never has. */
  readonly lastSyncedAt: string | null;
  /** The gate answered 403 at the last try: the login has run out. */
  readonly signedOut: boolean;
}

export const NEVER_SYNCED: SyncState = { lastSyncedAt: null, signedOut: false };

/**
 * What is kept on the phone so that the app opens with no network: a copy of the feed, of the
 * items index, of the topics and of the progress, and the entry file of each saved item (by id
 * and version). Every method
 * rejects with a `StoreError`, and `putEntry` with a `StorageFullError` when the phone is full.
 */
export interface SavedStore {
  getFeed(): Promise<Feed | null>;
  putFeed(feed: Feed): Promise<void>;
  getIndex(): Promise<ItemsIndex | null>;
  putIndex(index: ItemsIndex): Promise<void>;
  getTopics(): Promise<TopicsIndex | null>;
  putTopics(topics: TopicsIndex): Promise<void>;
  getProgress(): Promise<ProgressIndex | null>;
  putProgress(progress: ProgressIndex): Promise<void>;
  /** The saved file of that version of the item, or null. */
  getEntry(id: string, version: number): Promise<Blob | null>;
  /** Keeps the file. A saved file of the same item and version is replaced. */
  putEntry(id: string, version: number, blob: Blob): Promise<void>;
  /** The keys of every saved file, without the files. */
  listEntries(): Promise<readonly SavedKey[]>;
  deleteEntry(id: string, version: number): Promise<void>;
  getSync(): Promise<SyncState>;
  /** Changes the fields that are given, and keeps the others. */
  setSync(change: Partial<SyncState>): Promise<void>;
}

/** The items of the `done` events among `events`, each once. */
export function doneItems(events: readonly StudyEventInput[]): string[] {
  return [
    ...new Set(events.filter((e) => e.type === "done").map((e) => e.item)),
  ];
}

/** An event the server will never store, with its reason. */
export interface RefusedEntry {
  readonly id: string;
  readonly reason: string;
}

/** The events that wait to be sent, and the ones that were refused. */
export interface OutboxStore {
  /** Up to `limit` events, the oldest first (by their `at`). */
  oldest(limit: number): Promise<readonly StudyEventInput[]>;
  /** How many events wait. */
  count(): Promise<number>;
  /**
   * Takes the `stored` ids out of the outbox, and moves the `refused` ones into the refused
   * store with their reason, in one step: all of it is written, or none. An id that is not in
   * the outbox is ignored.
   */
  settle(
    stored: readonly string[],
    refused: readonly RefusedEntry[],
  ): Promise<void>;
  /** How many events were refused, and are kept. */
  refusedCount(): Promise<number>;
  /**
   * The items that have a `done` event waiting to be sent, each once, in no order. A `done` that
   * was stored or refused has left the outbox, so it is not here.
   */
  waitingDone(): Promise<readonly string[]>;
}

/** Why an item is not saved: the phone is full, the download failed, or the Save setting is on and it was not tapped. */
export type NotSavedReason = "storage-full" | "error" | "manual";

/** Whether an item can be played with no network. */
export type SaveStatus =
  | { readonly state: "saved" }
  | { readonly state: "saving" }
  | { readonly state: "not-saved"; readonly reason: NotSavedReason };

/** The settings of the offline layer. */
export interface Settings {
  /** Save the top 3 sessions at each open (true), or only the ones that the Save button was tapped for. */
  readonly autoSave: boolean;
}
