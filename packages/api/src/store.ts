import type {
  FeedEntry,
  ItemsIndexEntry,
  StudyEvent,
} from "@joes-learning-app/schema";

/**
 * The study store could not be read or written: the table is down, a call timed out,
 * or an answer made no sense. It is always a fault of the store, never of the caller's
 * input, and a caller that gets one may try again.
 */
export class StoreError extends Error {
  override name = "StoreError";
}

/**
 * What putting an event came to. `stored`: it is stored now. `already`: the same event
 * was stored before. `conflict`: the id belongs to a different event, which is kept.
 */
export type PutEventResult = "stored" | "already" | "conflict";

/** The feed as Claude last set it, without the time a phone last fetched it. */
export interface FeedSnapshot {
  readonly version: number;
  readonly entries: readonly FeedEntry[];
}

/** Everything the study routes keep and read. A fault of the store is a StoreError. */
export interface StudyStore {
  /**
   * Stores an event once, by its id. The same event again, whatever its `received`, is
   * `already`. A different event with a used id is a `conflict`, and the first is kept.
   */
  putEvent(event: StudyEvent): Promise<PutEventResult>;
  /** The feed, or version 0 with no entries before one has been set. */
  readFeed(): Promise<FeedSnapshot>;
  /** Records that a phone fetched the feed at `at` (a UTC timestamp). */
  recordFetch(at: string): Promise<void>;
  /** Every published item that is not retired, in no particular order. */
  listItems(): Promise<ItemsIndexEntry[]>;
}
