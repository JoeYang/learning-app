import type { Feed } from "@joes-learning-app/schema";
import type { StudyStore } from "./store";
import type { Answer } from "./types";
import { orUnavailable, type Log } from "./unavailable";

/** What GET /api/feed needs. */
export interface FeedDeps {
  readonly store: StudyStore;
  /** The time, read once for each request, as a function so that a test can set it. */
  readonly now: () => Date;
  readonly log: Log;
}

/**
 * GET /api/feed: the feed with its version, which is 0 with no entries before Claude has
 * set one. The time of this fetch is recorded first, so that Claude can tell when a
 * phone last had the feed, and the answer says it as `lastFetchedAt`. A fault of the
 * store is a 503.
 */
export function getFeed({ store, now, log }: FeedDeps): Promise<Answer> {
  return orUnavailable(async () => {
    const at = now().toISOString();
    await store.recordFetch(at);
    const { version, entries } = await store.readFeed();
    const body: Feed = { version, entries: [...entries], lastFetchedAt: at };
    return { status: 200, body };
  }, log);
}
