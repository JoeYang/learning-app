import type { Feed } from "@joes-learning-app/schema";
import type { Answer } from "../types";
import { orUnavailable } from "../unavailable";
import type { OwnerDeps } from "./deps";

/**
 * GET /api/owner/feed: the feed as the phone gets it, with its version (0 and no
 * entries before one is set) and `lastFetchedAt`, when a phone last fetched it (null if
 * none has). It records no fetch: only the phone's own request does. A fault of the
 * store is a 503.
 */
export function getOwnerFeed({ store, log }: OwnerDeps): Promise<Answer> {
  return orUnavailable(async () => {
    const { version, entries, lastFetchedAt } = await store.readFeed();
    const body: Feed = { version, entries: [...entries], lastFetchedAt };
    return { status: 200, body };
  }, log);
}
