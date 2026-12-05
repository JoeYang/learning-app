import { openIdbStore } from "./idb-store";
import { MemoryStore } from "./memory-store";
import type { SessionStore } from "./types";

/** The IndexedDB of this page, or null when the browser has none or will not name it. */
function pageFactory(): IDBFactory | null {
  try {
    return typeof indexedDB === "undefined" ? null : indexedDB;
  } catch {
    return null;
  }
}

/**
 * The store for this page: on IndexedDB when it opens, else in memory, so that a session can
 * always be run. `store.persistent` tells the screens whether to say that it is not saved.
 * `factory` is null for a browser that has no IndexedDB.
 */
export async function openStore(
  factory: IDBFactory | null = pageFactory(),
): Promise<SessionStore> {
  if (factory === null) return new MemoryStore();
  try {
    return await openIdbStore(factory);
  } catch {
    return new MemoryStore();
  }
}
