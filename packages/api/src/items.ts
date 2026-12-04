import type { ItemsIndex, ItemsIndexEntry } from "@joes-learning-app/schema";
import type { StudyStore } from "./store";
import type { Answer } from "./types";
import { orUnavailable, type Log } from "./unavailable";

/** What GET /api/items needs. */
export interface ItemsDeps {
  readonly store: StudyStore;
  readonly log: Log;
}

/** The earlier publication first, then the smaller id. Times are compared as moments, not as text. */
function byPublishedThenId(a: ItemsIndexEntry, b: ItemsIndexEntry): number {
  const byTime = Date.parse(a.publishedAt) - Date.parse(b.publishedAt);
  if (byTime !== 0) {
    return byTime;
  }
  if (a.manifest.id === b.manifest.id) {
    return 0;
  }
  return a.manifest.id < b.manifest.id ? -1 : 1;
}

/**
 * GET /api/items: every published item that is not retired, each as its manifest and
 * the time it was published, the earliest first. A fault of the store is a 503.
 */
export function getItems({ store, log }: ItemsDeps): Promise<Answer> {
  return orUnavailable(async () => {
    const items = await store.listItems();
    const body: ItemsIndex = { items: [...items].sort(byPublishedThenId) };
    return { status: 200, body };
  }, log);
}
