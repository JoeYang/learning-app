import type {
  FeedEntry,
  Manifest,
  StudyEvent,
} from "@joes-learning-app/schema";

/** What the fake site keeps, in memory: the table of the real one. */

export interface StoredItem {
  manifest: Manifest;
  publishedAt: string;
  retiredAt: string | null;
}

/** A version that was published and waits for its confirm. */
export interface PendingVersion {
  readonly manifest: Manifest;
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
