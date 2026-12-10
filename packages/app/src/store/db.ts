import { StoreError, type StoreErrorKind } from "./types";

/**
 * The `study` database, which the session store (`idb-store.ts`) and the offline stores
 * (`offline/idb-offline.ts`) share. Its layout, at version 2:
 *
 * - `sessions`: a saved session (`toSaved`), under the id of the session. Finished sessions stay.
 * - `meta`: the id of the current session, under the key `current`.
 * - `outbox`: every event that waits to be sent, under its own id, with an index on `at`, so
 *   that the oldest can be read first.
 * - `saved` (new in version 2): a saved entry file, keyed by `[id, version]`, with an index on `id`.
 * - `sync` (new in version 2): the copies of the items index (key `index`), the topics (key
 *   `topics`) and the progress (key `progress`), and the sync state (key `state`). On a phone
 *   that ran the app before #35, the key `feed` holds its last copy of the feed: nothing reads or
 *   writes it now, and it stays, so that no upgrade is needed.
 * - `refused` (new in version 2): an event the server will never store, under its own id,
 *   with the reason.
 *
 * An upgrade keeps every store that is there and adds the missing ones.
 */
export const DB_NAME = "study";
export const DB_VERSION = 2;
export const SESSIONS = "sessions";
export const META = "meta";
export const OUTBOX = "outbox";
export const SAVED = "saved";
export const SYNC = "sync";
export const REFUSED = "refused";

/** An IDBRequest as a promise. */
export function request<T>(req: IDBRequest<T>): Promise<T> {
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
export function committed(tx: IDBTransaction): Promise<void> {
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
export function storeError(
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

/**
 * Opens `study`, and makes its stores when it is new. The connection closes when another tab
 * wants a newer database, so that it never waits for this one.
 */
export function openStudyDb(factory: IDBFactory): Promise<IDBDatabase> {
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
      // Version 2.
      if (!db.objectStoreNames.contains(SAVED)) {
        db.createObjectStore(SAVED, { keyPath: ["id", "version"] }).createIndex(
          "id",
          "id",
        );
      }
      if (!db.objectStoreNames.contains(SYNC)) db.createObjectStore(SYNC);
      if (!db.objectStoreNames.contains(REFUSED)) {
        db.createObjectStore(REFUSED, { keyPath: "id" });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
      };
      resolve(db);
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
