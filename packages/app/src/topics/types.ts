import type {
  ItemsIndex,
  Manifest,
  ProgressIndex,
  Topic,
  TopicsIndex,
} from "@joes-learning-app/schema";
import type { SessionState } from "../session/types";

/**
 * The shapes of the topic model (`model.ts`): the topics with their phases and items, what is
 * done, and the items in no topic. Library, Progress and Home build on them. They are plain data,
 * made by pure functions, so that every rule can be tested without a page.
 */

/** What the model is made from: the three answers of the server, and this phone's own sessions. */
export interface CatalogInput {
  /** The live items (`GET /api/items`). An id that is not here (retired, or unknown) is left out. */
  readonly items: ItemsIndex;
  /** The live topics (`GET /api/topics`), in the server's order. */
  readonly topics: TopicsIndex;
  /** Each item's progress since its latest reset (`GET /api/progress`). An item with none has no entry. */
  readonly progress: ProgressIndex;
  /** The sessions finished on this phone, in any order. */
  readonly finished: readonly SessionState[];
  /** The current session on this phone, or null. It is half-finished while `finishedAt` is null. */
  readonly current: SessionState | null;
}

/** One live item, as the model shows it. */
export interface CatalogItem {
  readonly manifest: Manifest;
  readonly publishedAt: string;
  /**
   * The done rule: the server counts a done of it since its latest reset, or a session of it
   * finished on this phone after that reset (any finished session, when it was never reset).
   */
  readonly done: boolean;
  /** The current session on this phone is of this item, and is not finished. */
  readonly halfFinished: boolean;
}

/** One phase of a topic, with its live items in the topic's order. It is never empty. */
export interface CatalogPhase {
  readonly title: string;
  readonly items: readonly CatalogItem[];
}

/** Where a topic is: nothing started, started and not finished, or every item done. */
export type TopicState = "new" | "in-progress" | "finished";

/** One live topic, as the model shows it. */
export interface CatalogTopic {
  /** The topic as the server has it: its id, version, title, summary, screen and phases of ids. */
  readonly topic: Topic;
  readonly publishedAt: string;
  /** The phases that have a live item, in order. */
  readonly phases: readonly CatalogPhase[];
  /** The ids the topic lists that are not live items (retired, or not in the index), in order. */
  readonly missing: readonly string[];
  /** How many of its live items are done, and how many it has. */
  readonly done: number;
  readonly total: number;
  readonly state: TopicState;
}

/** Every live item, grouped: the topics in the server's order, and the items in no topic. */
export interface Catalog {
  readonly topics: readonly CatalogTopic[];
  /** The live items in no topic, in the order of the index: they show under "Other". */
  readonly other: readonly CatalogItem[];
}
