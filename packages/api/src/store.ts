import type {
  FeedEntry,
  ItemsIndexEntry,
  Manifest,
  ProgressEntry,
  StudyEvent,
  Topic,
  TopicsIndexEntry,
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

/**
 * What one try at resetting a topic came to. `reset`: the progress of every item of the
 * topic starts again (`items`, in the topic's order). `not-found`: there is no live topic of
 * that id (none, a retired one, or a damaged one). `too-many`: the topic has more items
 * (`items`) than one reset can hold (`RESET_ITEMS_MAX`). `stale`: the topics or a progress row
 * changed under the write. In every case but `reset`, nothing was written.
 */
export type ResetTopicResult =
  | { readonly result: "reset"; readonly items: readonly string[] }
  | { readonly result: "not-found" }
  | { readonly result: "too-many"; readonly items: number }
  | { readonly result: "stale" };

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
  /** Every published topic that is not retired, in no particular order. */
  listTopics(): Promise<TopicsIndexEntry[]>;
  /** The progress of every item that has a progress row, in no particular order. */
  listProgress(): Promise<ProgressEntry[]>;
  /**
   * One try at resetting the live topic `id` at the server time `at`: a stored `reset` event
   * for each of its items, and their progress rows starting again, all in one write. Events
   * already stored stay, as history.
   */
  resetTopic(id: string, at: string): Promise<ResetTopicResult>;
}

/** The feed with the time a phone last fetched it, or null when none has. */
export interface OwnerFeed extends FeedSnapshot {
  readonly lastFetchedAt: string | null;
}

/** One page of stored events, by the server's time, and the cursor of the next page or null. */
export interface EventsPage {
  readonly events: StudyEvent[];
  readonly next: string | null;
}

/**
 * What setting the feed came to. `set`: the feed is stored at `version`. `conflict`: the
 * stored feed is at `version`, which is not the one that the caller replaced.
 */
export type SetFeedResult =
  | { readonly result: "set"; readonly version: number }
  | { readonly result: "conflict"; readonly version: number };

/** One ITEM record, retired or not: the live version's manifest and its times. */
export interface ItemRecord {
  readonly manifest: Manifest;
  readonly publishedAt: string;
  /** When it was retired, or null while it is live. */
  readonly retiredAt: string | null;
}

/** One TOPIC record, retired or not: the live version of the topic and its times. */
export interface TopicRecord {
  readonly topic: Topic;
  readonly publishedAt: string;
  /** When it was retired, or null while it is live. */
  readonly retiredAt: string | null;
}

/**
 * What putting an item or a topic live came to. `live`: the record is stored. `conflict`:
 * a record of version `version` is there and it is not lower than the new one.
 */
export type PutLiveResult =
  | { readonly result: "live" }
  | { readonly result: "conflict"; readonly version: number };

/**
 * What putting a topic live came to: as for an item, or `stale` when the topics revision is
 * no longer the one the caller read, so that what it checked may have changed.
 */
export type PutTopicResult = PutLiveResult | { readonly result: "stale" };

/**
 * What retiring came to. `retired`: it is retired now, or already was. `not-found`: no
 * such item. `conflict`: the feed or the topics kept changing under the write, three times
 * in a row. `heldBy`: live topics list the item, so it is not retired.
 */
export type RetireResult =
  "retired" | "not-found" | "conflict" | { readonly heldBy: readonly string[] };

/**
 * What retiring a topic came to. `retired`: it is retired now, or already was. `not-found`:
 * no such topic. `conflict`: the topics kept changing under the write, three times in a row.
 */
export type RetireTopicResult = "retired" | "not-found" | "conflict";

/**
 * What the owner routes keep and read, apart from what a phone uses (`StudyStore`).
 * A fault of the store is a StoreError.
 */
export interface OwnerStore {
  /**
   * Up to `limit` events whose server time is `since` (a UTC time as `toISOString`
   * writes it) or later, oldest first. `after` is the cursor of the last event of the
   * previous page: this page starts after it. A page that is not the last has a `next`.
   */
  eventsSince(
    since: string,
    after: string | undefined,
    limit: number,
  ): Promise<EventsPage>;
  /** The feed, version 0 with no entries before one has been set, and when a phone last fetched it. */
  readFeed(): Promise<OwnerFeed>;
  /**
   * Stores `entries` as the feed at version `expected + 1`, but only if the stored
   * version is `expected` (0 when no feed has been stored). Two writers that read the
   * same version cannot both win. `at` is the time of the write.
   */
  setFeed(
    expected: number,
    entries: readonly FeedEntry[],
    at: string,
  ): Promise<SetFeedResult>;
  /** Every item, retired ones too, in no particular order. A damaged record is logged and left out. */
  listAllItems(): Promise<ItemRecord[]>;
  /** One item, retired or not, or undefined when there is none. */
  readItem(id: string): Promise<ItemRecord | undefined>;
  /**
   * Makes this manifest the live version of its item, at time `at`, but only if there
   * is no record of the item or its version is lower than this one. A retired item that
   * gets a higher version is live again.
   */
  putLiveItem(manifest: Manifest, at: string): Promise<PutLiveResult>;
  /**
   * Retires the item at time `at`, and when the feed names it (an entry of it, or a
   * warm-up question from it), writes the feed without them at the next version, in
   * the same transaction. Retiring a retired item changes nothing and is `retired`. An item
   * that a live topic lists is not retired (`heldBy`); the topics are checked at the topics
   * revision, which the write moves on.
   */
  retireItem(id: string, at: string): Promise<RetireResult>;
  /** Every topic, retired ones too, in no particular order. A damaged record is logged and left out. */
  listAllTopics(): Promise<TopicRecord[]>;
  /** One topic, retired or not, or undefined when there is none. */
  readTopic(id: string): Promise<TopicRecord | undefined>;
  /**
   * The topics revision: a number that every write of the topics, and every retire of an
   * item, moves on by one. 0 before the first. Read it before reading what a write checks.
   */
  topicsRevision(): Promise<number>;
  /**
   * Makes this topic the live version of its id, at time `at`, but only if there is no
   * record of it or its version is lower than this one (`conflict`), and only if the topics
   * revision is still `revision` (`stale`). The revision moves on in the same write. A
   * retired topic that gets a higher version is live again. It checks nothing about the
   * items the topic lists: the caller checks them at the revision it read.
   */
  putLiveTopic(
    topic: Topic,
    at: string,
    revision: number,
  ): Promise<PutTopicResult>;
  /**
   * Retires the topic at time `at`: it leaves the topics list, and its items are free to be
   * in another topic. The items themselves do not change. Retiring a retired topic changes
   * nothing and is `retired`; a topic that is not there is `not-found`. The write moves the
   * topics revision on; when the topics keep changing under it, it is a `conflict`.
   */
  retireTopic(id: string, at: string): Promise<RetireTopicResult>;
  /** One try at resetting a topic, as `StudyStore.resetTopic` does it: the owner may reset too. */
  resetTopic(id: string, at: string): Promise<ResetTopicResult>;
}
