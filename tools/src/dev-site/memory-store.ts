import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type {
  FeedSnapshot,
  PutEventResult,
  ResetTopicResult,
  StudyStore,
} from "@joes-learning-app/api";
import {
  RESET_ITEMS_MAX,
  type ItemsIndexEntry,
  type ProgressEntry,
  type StudyEvent,
  type TopicsIndexEntry,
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
 * they do there. Events stay until the server stops, and the progress is counted from them.
 * The feed is never set (version 0, no entries), so the app shows its own order. The items and
 * the topics are whatever the seed last gave (`setItems`, `setTopics`).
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

  /** The server's time of each item's latest reset, by item. */
  private latestResets(): Map<string, string> {
    const resets = new Map<string, string>();
    for (const event of this.stored.values()) {
      const had = resets.get(event.item);
      if (
        event.type === "reset" &&
        (had === undefined || event.received > had)
      ) {
        resets.set(event.item, event.received);
      }
    }
    return resets;
  }

  /**
   * The progress of each item that has a done or a reset, as `GET /api/progress` gives it: the
   * done events the server got after the item's latest reset (one in the reset's own millisecond
   * is before it), the server's time of the last of them, and of the reset. As on the site, the
   * order is the server's `received`, never the phone's `at`.
   */
  listProgress(): Promise<ProgressEntry[]> {
    return Promise.resolve(this.progress());
  }

  /** The progress of each item, read in one step with nothing in between. */
  private progress(): ProgressEntry[] {
    const resets = this.latestResets();
    const progress = new Map<string, ProgressEntry>();
    for (const [item, resetAt] of resets) {
      progress.set(item, { item, done: 0, lastDoneAt: null, resetAt });
    }
    for (const event of this.stored.values()) {
      const resetAt = resets.get(event.item) ?? null;
      if (
        event.type !== "done" ||
        (resetAt !== null && event.received <= resetAt)
      ) {
        continue;
      }
      const had = progress.get(event.item);
      const last = had?.lastDoneAt ?? null;
      progress.set(event.item, {
        item: event.item,
        done: (had?.done ?? 0) + 1,
        lastDoneAt:
          last !== null && last > event.received ? last : event.received,
        resetAt,
      });
    }
    return [...progress.values()];
  }

  /**
   * One try at resetting the live topic `id` at the server time `at`, as `DynamoStore` does it:
   * a stored `reset` event for each of its items (a new id and session, `at` as both times),
   * all or nothing. A topic that is not live is `not-found`; one of more than `RESET_ITEMS_MAX`
   * items is `too-many`; and an item whose progress already holds a later server time (a done
   * or a reset) makes it `stale`, as the site's progress row refuses the write. Then the route
   * tries again at a fresh time. Nothing is written but on `reset`.
   */
  resetTopic(id: string, at: string): Promise<ResetTopicResult> {
    return Promise.resolve(this.reset(id, at));
  }

  /** The reset, read and written in one step, so that no event is stored between the check and the write. */
  private reset(id: string, at: string): ResetTopicResult {
    const live = this.topics.find((t) => t.topic.id === id);
    if (live === undefined) {
      return { result: "not-found" };
    }
    const items = live.topic.phases.flatMap((phase) => phase.items);
    if (items.length > RESET_ITEMS_MAX) {
      return { result: "too-many", items: items.length };
    }
    const later = (time: string | null) => time !== null && time > at;
    const held = new Set(
      this.progress()
        .filter((p) => later(p.resetAt) || later(p.lastDoneAt))
        .map((p) => p.item),
    );
    if (items.some((item) => held.has(item))) {
      return { result: "stale" };
    }
    for (const item of items) {
      const reset: StudyEvent = {
        id: randomUUID(),
        type: "reset",
        item,
        session: randomUUID(),
        at,
        data: {},
        received: at,
      };
      this.stored.set(reset.id, reset);
    }
    return { result: "reset", items };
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
