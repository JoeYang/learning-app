import type { TopicsIndex, TopicsIndexEntry } from "@joes-learning-app/schema";
import type { StudyStore } from "./store";
import type { Answer } from "./types";
import { orUnavailable, type Log } from "./unavailable";

/** What GET /api/topics needs. */
export interface TopicsDeps {
  readonly store: StudyStore;
  readonly log: Log;
}

/** The earlier publication first, then the smaller id. Times are compared as moments, not as text. */
export function byPublishedThenId(
  a: TopicsIndexEntry,
  b: TopicsIndexEntry,
): number {
  const byTime = Date.parse(a.publishedAt) - Date.parse(b.publishedAt);
  if (byTime !== 0) {
    return byTime;
  }
  if (a.topic.id === b.topic.id) {
    return 0;
  }
  return a.topic.id < b.topic.id ? -1 : 1;
}

/**
 * GET /api/topics: every live topic, each whole with the time its live version was published,
 * the earliest first. A retired topic is left out. A fault of the store is a 503.
 */
export function getTopics({ store, log }: TopicsDeps): Promise<Answer> {
  return orUnavailable(async () => {
    const topics = await store.listTopics();
    const body: TopicsIndex = { topics: [...topics].sort(byPublishedThenId) };
    return { status: 200, body };
  }, log);
}
