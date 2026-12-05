import type { StudyEventInput } from "@joes-learning-app/schema";
import { parseSaved, toSaved } from "../session/saved";
import type { SessionState } from "../session/types";
import {
  StoreError,
  type LoadedSession,
  type SessionStore,
  type StoreErrorKind,
} from "./types";

/**
 * The layout of the database, which T-12 and T-13 build on:
 *
 * - `sessions`: a saved session (`toSaved`), under the id of the session. Finished sessions stay.
 * - `meta`: the id of the current session, under the key `current`.
 * - `outbox`: every event that waits to be sent, under its own id, with an index on `at`, so
 *   that the oldest can be read first.
 */
export const DB_NAME = "study";
export const DB_VERSION = 1;
const SESSIONS = "sessions";
const META = "meta";
const OUTBOX = "outbox";
const CURRENT = "current";

/** An IDBRequest as a promise. */
function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(req.error ?? new Error("the request failed"));
    };
  });
}

/** Resolves when the transaction has committed, rejects when it is aborted or fails. */
function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => {
      resolve();
    };
    tx.onerror = () => {
      reject(tx.error ?? new Error("the transaction failed"));
    };
    tx.onabort = () => {
      reject(tx.error ?? new DOMException("aborted", "AbortError"));
    };
  });
}

/** A StoreError from whatever IndexedDB threw: a full disk is its own kind. */
function storeError(
  kind: StoreErrorKind,
  what: string,
  cause: unknown,
): StoreError {
  if (cause instanceof StoreError) return cause;
  if (cause instanceof DOMException && cause.name === "QuotaExceededError") {
    return new StoreError(
      "quota",
      `${what}: the phone has no room left.`,
      cause,
    );
  }
  return new StoreError(kind, `${what}: the browser's storage failed.`, cause);
}

/** Opens `study`, and makes its stores when it is new. */
function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = factory.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(
        storeError("open", "The saved sessions could not be opened", error),
      );
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SESSIONS))
        db.createObjectStore(SESSIONS);
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
      if (!db.objectStoreNames.contains(OUTBOX)) {
        db.createObjectStore(OUTBOX, { keyPath: "id" }).createIndex("at", "at");
      }
    };
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(
        storeError("open", "The saved sessions could not be opened", req.error),
      );
    };
    req.onblocked = () => {
      reject(
        new StoreError(
          "open",
          "The saved sessions could not be opened: another tab holds them.",
        ),
      );
    };
  });
}

/**
 * The session store on IndexedDB. A save writes the state and its events in one transaction,
 * so that the two never disagree, and every call waits for the one before it, so that the last
 * state saved is the one that is kept. A failed call changes nothing and does not stop the next.
 */
export async function openIdbStore(factory: IDBFactory): Promise<SessionStore> {
  const db = await openDatabase(factory);
  // Another tab that wants a newer database must not wait for this one.
  db.onversionchange = () => {
    db.close();
  };
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const result = queue.then(job, job);
    queue = result.catch(() => undefined);
    return result;
  };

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

    clearCurrent: () =>
      enqueue(async () => {
        try {
          const tx = db.transaction([SESSIONS, META], "readwrite");
          const done = committed(tx);
          done.catch(() => undefined);
          const sessions = tx.objectStore(SESSIONS);
          const meta = tx.objectStore(META);
          const id = await request<unknown>(meta.get(CURRENT));
          if (typeof id === "string") {
            const parsed = parseSaved(await request<unknown>(sessions.get(id)));
            // A finished session is history and stays. One that was not finished is discarded.
            if (!parsed.ok || parsed.state.finishedAt === null)
              sessions.delete(id);
          }
          meta.delete(CURRENT);
          await done;
        } catch (error) {
          throw storeError("write", "The session could not be cleared", error);
        }
      }),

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
