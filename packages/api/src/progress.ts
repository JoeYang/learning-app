import type { ProgressIndex } from "@joes-learning-app/schema";
import type { StudyStore } from "./store";
import type { Answer } from "./types";
import { orUnavailable, type Log } from "./unavailable";

/** What GET /api/progress needs. */
export interface ProgressDeps {
  readonly store: StudyStore;
  readonly log: Log;
}

/**
 * GET /api/progress: the progress of every item that has a progress row, by item id, so that
 * every device shows the same done count. An item with no done and no reset is not listed. A
 * fault of the store is a 503.
 */
export function getProgress({ store, log }: ProgressDeps): Promise<Answer> {
  return orUnavailable(async () => {
    const progress = await store.listProgress();
    const body: ProgressIndex = {
      progress: [...progress].sort((a, b) =>
        a.item < b.item ? -1 : a.item > b.item ? 1 : 0,
      ),
    };
    return { status: 200, body };
  }, log);
}
