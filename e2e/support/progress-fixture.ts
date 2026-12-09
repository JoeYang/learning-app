import {
  progressIndexSchema,
  topicsIndexSchema,
  type ProgressEntry,
} from "@joes-learning-app/schema";
import type { Page } from "@playwright/test";
import type { ApiControl } from "./api";

/** What the Progress specs share: a topic and the server's progress for the mocked site. */

/** A reset long before any test runs: every session of the test is after it. */
export const RESET_LONG_AGO = "2020-01-01T00:00:00.000Z";
/** A reset after any test runs: every session of the test is before it. */
export const RESET_LATER = "2099-01-01T00:00:00.000Z";
/** The server's time of a done that came after both resets above. */
const DONE_AT = "2100-01-01T00:00:00.000Z";

/**
 * The server's progress of an item: done once after the reset at `resetAt` (or never reset), or
 * reset and not done again.
 */
export function served(
  item: string,
  done: boolean,
  resetAt: string | null = null,
): ProgressEntry {
  return {
    item,
    done: done ? 1 : 0,
    lastDoneAt: done ? DONE_AT : null,
    resetAt,
  };
}

/**
 * Gives the mocked site one topic, "Design patterns", of the strategy quiz and then the observer
 * deck, and the server's progress. The median voter and the hostile page are in no topic: they
 * are "Other".
 */
export function serveTopics(api: ApiControl, progress: ProgressEntry[]): void {
  api.catalog.topics = topicsIndexSchema.parse({
    topics: [
      {
        topic: {
          id: "design-patterns",
          version: 1,
          title: "Design patterns",
          summary: "Strategy, then Observer.",
          screen: "phone",
          phases: [
            { title: "Basics", items: ["strategy-quiz", "observer-deck"] },
          ],
        },
        publishedAt: "2026-12-04T08:00:00.000Z",
      },
    ],
  });
  api.catalog.progress = progressIndexSchema.parse({ progress });
}

/**
 * Empties the outbox, as if the sender had sent every event: a session that was played here has
 * a `done` waiting there, which counts as done until the server has it.
 */
export async function clearOutbox(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("study");
        open.onerror = () => {
          reject(open.error ?? new Error("open failed"));
        };
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction("outbox", "readwrite");
          tx.objectStore("outbox").clear();
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      }),
  );
}
