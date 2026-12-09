import {
  studyEventInputSchema,
  type StudyEventInput,
} from "@joes-learning-app/schema";
import type { Page } from "@playwright/test";

/**
 * Reads what the app has kept in IndexedDB (database `study`), from inside the page. Each
 * function opens its own connection and closes it, so that it never holds up the app.
 */

/** The saved record of the current session, or null. Its `state` is the session state. */
export async function readSession(
  page: Page,
): Promise<{ version: number; state: Record<string, unknown> } | null> {
  return page.evaluate(
    () =>
      new Promise<{ version: number; state: Record<string, unknown> } | null>(
        (resolve, reject) => {
          const open = indexedDB.open("study");
          open.onerror = () => {
            reject(open.error ?? new Error("open failed"));
          };
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction(["meta", "sessions"]);
            const current = tx.objectStore("meta").get("current");
            current.onsuccess = () => {
              const id = current.result as string | undefined;
              if (id === undefined) {
                db.close();
                resolve(null);
                return;
              }
              const record = tx.objectStore("sessions").get(id);
              record.onsuccess = () => {
                db.close();
                const saved = record.result as
                  | { version: number; state: Record<string, unknown> }
                  | undefined;
                resolve(saved ?? null);
              };
            };
          };
        },
      ),
  );
}

/** Every event in the outbox, oldest first (by the index on `at`), as they were stored. */
export async function readOutboxRaw(page: Page): Promise<unknown[]> {
  return page.evaluate(
    () =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open("study");
        open.onerror = () => {
          reject(open.error ?? new Error("open failed"));
        };
        open.onsuccess = () => {
          const db = open.result;
          const all = db
            .transaction("outbox")
            .objectStore("outbox")
            .index("at")
            .getAll();
          all.onsuccess = () => {
            db.close();
            resolve(all.result as unknown[]);
          };
        };
      }),
  );
}

/** The outbox, each event parsed with `studyEventInputSchema`: a bad event fails the test. */
export async function readOutbox(page: Page): Promise<StudyEventInput[]> {
  const raw = await readOutboxRaw(page);
  return raw.map((event) => studyEventInputSchema.parse(event));
}

/** The ids of the items saved for offline use (the `saved` store), sorted. */
export async function readSavedIds(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open("study");
        open.onerror = () => {
          reject(open.error ?? new Error("open failed"));
        };
        open.onsuccess = () => {
          const db = open.result;
          const keys = db
            .transaction("saved")
            .objectStore("saved")
            .getAllKeys();
          keys.onsuccess = () => {
            db.close();
            // Each key is [id, version].
            const ids = keys.result.map((key) => String((key as unknown[])[0]));
            resolve(ids.sort());
          };
        };
      }),
  );
}
