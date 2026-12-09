import type { StudyEventInput } from "@joes-learning-app/schema";
import { parseSaved, toSaved } from "../session/saved";
import type { SessionState } from "../session/types";
import {
  META,
  OUTBOX,
  SESSIONS,
  committed,
  openStudyDb,
  request,
  storeError,
} from "./db";
import type { LoadedSession, SessionStore } from "./types";

const CURRENT = "current";

/**
 * The session store on IndexedDB. A save writes the state and its events in one transaction,
 * so that the two never disagree, and every call waits for the one before it, so that the last
 * state saved is the one that is kept. A failed call changes nothing and does not stop the next.
 */
export async function openIdbStore(factory: IDBFactory): Promise<SessionStore> {
  const db = await openStudyDb(factory);
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const result = queue.then(job, job);
    queue = result.catch(() => undefined);
    return result;
  };

  /**
   * Forgets the current session, in one transaction, when `only` is null or is its id. A
   * finished session is history and stays; one that was not finished is discarded. True when
   * it cleared one.
   */
  async function clear(only: string | null): Promise<boolean> {
    try {
      const tx = db.transaction([SESSIONS, META], "readwrite");
      const done = committed(tx);
      done.catch(() => undefined);
      const sessions = tx.objectStore(SESSIONS);
      const meta = tx.objectStore(META);
      const id = await request<unknown>(meta.get(CURRENT));
      if (only !== null && id !== only) {
        await done;
        return false;
      }
      if (typeof id === "string") {
        const parsed = parseSaved(await request<unknown>(sessions.get(id)));
        // A finished session is history and stays. One that was not finished is discarded.
        if (!parsed.ok || parsed.state.finishedAt === null) sessions.delete(id);
      }
      meta.delete(CURRENT);
      await done;
      return typeof id === "string";
    } catch (error) {
      throw storeError("write", "The session could not be cleared", error);
    }
  }

  return {
    persistent: true,

    loadCurrent: () =>
      enqueue(async (): Promise<LoadedSession> => {
        try {
          const tx = db.transaction([SESSIONS, META], "readwrite");
          const done = committed(tx);
          done.catch(() => undefined);
          const sessions = tx.objectStore(SESSIONS);
          const meta = tx.objectStore(META);
          const id = await request<unknown>(meta.get(CURRENT));
          if (id === undefined) {
            await done;
            return { state: null, dropped: null };
          }
          const drop = async (
            reason: string | null,
          ): Promise<LoadedSession> => {
            if (typeof id === "string") sessions.delete(id);
            meta.delete(CURRENT);
            await done;
            return { state: null, dropped: reason };
          };
          if (typeof id !== "string") {
            return await drop("damaged: the pointer to the current session");
          }
          const raw = await request<unknown>(sessions.get(id));
          if (raw === undefined) return await drop(null);
          const parsed = parseSaved(raw);
          if (!parsed.ok) return await drop(parsed.reason);
          if (parsed.state.id !== id) {
            return await drop("damaged: the record is filed under another id");
          }
          await done;
          return { state: parsed.state, dropped: null };
        } catch (error) {
          throw storeError(
            "read",
            "The saved session could not be read",
            error,
          );
        }
      }),

    peekCurrent: () =>
      enqueue(async (): Promise<SessionState | null> => {
        try {
          const tx = db.transaction([SESSIONS, META], "readonly");
          const id = await request<unknown>(tx.objectStore(META).get(CURRENT));
          if (typeof id !== "string") return null;
          const parsed = parseSaved(
            await request<unknown>(tx.objectStore(SESSIONS).get(id)),
          );
          return parsed.ok && parsed.state.id === id ? parsed.state : null;
        } catch (error) {
          throw storeError(
            "read",
            "The saved session could not be read",
            error,
          );
        }
      }),

    save: (state: SessionState, events: readonly StudyEventInput[]) =>
      enqueue(async () => {
        const tx = db.transaction([SESSIONS, META, OUTBOX], "readwrite");
        const done = committed(tx);
        done.catch(() => undefined);
        try {
          tx.objectStore(SESSIONS).put(toSaved(state), state.id);
          tx.objectStore(META).put(state.id, CURRENT);
          const outbox = tx.objectStore(OUTBOX);
          for (const event of events) outbox.put(event);
        } catch (error) {
          // A put that throws must not leave the puts before it to be committed.
          try {
            tx.abort();
          } catch {
            // The transaction was over already.
          }
          throw storeError("write", "The session could not be saved", error);
        }
        try {
          await done;
        } catch (error) {
          throw storeError("write", "The session could not be saved", error);
        }
      }),

    clearCurrent: () => enqueue(() => clear(null).then(() => undefined)),

    clearCurrentIf: (id: string) => enqueue(() => clear(id)),

    listFinished: () =>
      enqueue(async (): Promise<readonly SessionState[]> => {
        try {
          const raw = await request<unknown[]>(
            db.transaction(SESSIONS).objectStore(SESSIONS).getAll(),
          );
          const finished: SessionState[] = [];
          for (const record of raw) {
            const parsed = parseSaved(record);
            if (parsed.ok && parsed.state.finishedAt !== null) {
              finished.push(parsed.state);
            }
          }
          return finished.sort((a, b) =>
            (b.finishedAt ?? "").localeCompare(a.finishedAt ?? ""),
          );
        } catch (error) {
          throw storeError(
            "read",
            "The finished sessions could not be read",
            error,
          );
        }
      }),
  };
}
