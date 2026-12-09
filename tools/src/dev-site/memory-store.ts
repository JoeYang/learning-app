import { isDeepStrictEqual } from "node:util";
import type {
  FeedSnapshot,
  PutEventResult,
  ResetTopicResult,
  StudyStore,
} from "@joes-learning-app/api";
import type {
  ItemsIndexEntry,
  ProgressEntry,
  StudyEvent,
  TopicsIndexEntry,
} from "@joes-learning-app/schema";

/** The event with no `received`: the same event sent twice has two times and one meaning. */
function withoutReceived(event: StudyEvent): unknown {
  return Object.fromEntries(
    Object.entries(event).filter(([name]) => name !== "received"),
  );
}

/**
 * The study store of the dev site (`npm run dev`): everything in memory, nothing on disk and
 * nothing on AWS. It is what `DynamoStore` is on the site, so that the study routes run as
 * they do there. Events stay until the server stops. The feed is never set (version 0, no
 * entries), so the app shows its own order. The items are whatever the seed last gave
 * (`setItems`).
 */
export class MemoryStore implements StudyStore {
  private readonly stored = new Map<string, StudyEvent>();
  private items: readonly ItemsIndexEntry[] = [];
  private topics: readonly TopicsIndexEntry[] = [];
  private fetchedAt: string | null = null;

  putEvent(event: StudyEvent): Promise<PutEventResult> {
    const held = this.stored.get(event.id);
    if (held === undefined) {
      this.stored.set(event.id, event);
      return Promise.resolve("stored");
    }
    return Promise.resolve(
      isDeepStrictEqual(withoutReceived(held), withoutReceived(event))
        ? "already"
        : "conflict",
    );
  }

  readFeed(): Promise<FeedSnapshot> {
    return Promise.resolve({ version: 0, entries: [] });
  }

  recordFetch(at: string): Promise<void> {
    this.fetchedAt = at;
    return Promise.resolve();
  }

  /** When the feed was last fetched, or null when it has not been. */
  lastFetchedAt(): string | null {
    return this.fetchedAt;
  }

  listItems(): Promise<ItemsIndexEntry[]> {
    return Promise.resolve([...this.items]);
  }

  listTopics(): Promise<TopicsIndexEntry[]> {
    return Promise.resolve([...this.topics]);
  }

  /**
   * The done events of each item that has one, as `GET /api/progress` gives them: the count,
   * and the server's time of the last. The dev site has no topic, so no item is ever reset.
   */
  listProgress(): Promise<ProgressEntry[]> {
    const progress = new Map<string, ProgressEntry>();
    for (const event of this.stored.values()) {
      if (event.type !== "done") {
        continue;
      }
      const had = progress.get(event.item);
      const last = had?.lastDoneAt ?? null;
      progress.set(event.item, {
        item: event.item,
        done: (had?.done ?? 0) + 1,
        lastDoneAt:
          last !== null && last > event.received ? last : event.received,
        resetAt: null,
      });
    }
    return Promise.resolve([...progress.values()]);
  }

  /** No topic is published on the dev site, so there is none to reset. */
  resetTopic(): Promise<ResetTopicResult> {
    return Promise.resolve({ result: "not-found" });
  }

  /** Replaces every item with `items`. */
  setItems(items: readonly ItemsIndexEntry[]): void {
    this.items = [...items];
  }

  /** Replaces every topic with `topics`: the live topics, as the seed read them from `content/topics/`. */
  setTopics(topics: readonly TopicsIndexEntry[]): void {
    this.topics = [...topics];
  }

  /** The events stored so far, in the order they were stored. */
  events(): StudyEvent[] {
    return [...this.stored.values()];
  }
}
