import type {
  FeedEntry,
  Manifest,
  OwnerItem,
  StudyEvent,
  Topic,
} from "@joes-learning-app/schema";

/** What the fake site keeps, in memory: the table of the real one. */

export interface StoredItem {
  manifest: Manifest;
  publishedAt: string;
  retiredAt: string | null;
}

/** A topic: its live version, when that went live, and when it was retired, or null. */
export interface StoredTopic {
  topic: Topic;
  publishedAt: string;
  retiredAt: string | null;
}

/** A version that was published and waits for its confirm. */
export interface PendingVersion {
  readonly manifest: Manifest;
  /** The fields of the upload form that the publish gave, or null for a quiz, which has none. */
  readonly fields: Readonly<Record<string, string>> | null;
  /** The bytes of the entry file that were uploaded, or null when none were. */
  uploadedBytes: number | null;
}

export class FakeStore {
  /** The stored events, in any order: a read sorts them. */
  readonly events: StudyEvent[] = [];
  feed: { version: number; entries: FeedEntry[] } = {
    version: 0,
    entries: [],
  };
  /** When a phone last fetched the feed. */
  fetchedAt: string | null = null;
  readonly items = new Map<string, StoredItem>();
  readonly topics = new Map<string, StoredTopic>();
  /** Published and not yet confirmed, by `<id>/<version>`. */
  readonly pending = new Map<string, PendingVersion>();
}

/** The sort key of an event: its time, a `#` and its id. It is also the cursor of a page. */
export const eventKey = (event: StudyEvent): string =>
  `${event.received}#${event.id}`;

export function sortedEvents(store: FakeStore): StudyEvent[] {
  return [...store.events].sort((a, b) => {
    const [x, y] = [eventKey(a), eventKey(b)];
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

/**
 * An item as `GET /api/owner/items` shows it: the record, and the scores of its events since
 * its latest reset (an event in the reset's own millisecond is before it), as the API counts.
 */
export function ownerItem(store: FakeStore, item: StoredItem): OwnerItem {
  const id = item.manifest.id;
  const all = sortedEvents(store).filter((event) => event.item === id);
  // A reset is the server's, not studying: it is counted apart, and has no studied time.
  const resets = all.filter((event) => event.type === "reset");
  const events = all.filter((event) => event.type !== "reset");
  const resetAt = resets.at(-1)?.received ?? null;
  const counted = events.filter(
    (event) => resetAt === null || event.received > resetAt,
  );
  const answers = counted.filter((event) => event.type === "answer");
  const ratings = counted.filter((event) => event.type === "rating");
  const times = events.map((event) => event.received);
  return {
    id,
    version: item.manifest.version,
    title: item.manifest.title,
    track: item.manifest.track,
    kind: item.manifest.kind,
    retired: item.retiredAt !== null,
    publishedAt: item.publishedAt,
    retiredAt: item.retiredAt,
    firstStudiedAt: times[0] ?? null,
    lastStudiedAt: times.at(-1) ?? null,
    resetAt,
    scores: {
      answers: answers.length,
      correct: answers.filter((event) => event.data.correct).length,
      firstTryCorrect: answers.filter(
        (event) => event.data.correct && event.data.firstTry,
      ).length,
      sessions: new Set(counted.map((event) => event.session)).size,
      done: counted.filter((event) => event.type === "done").length,
      lastRating: ratings.at(-1)?.data.rating ?? null,
      resets: resets.length,
    },
  };
}
