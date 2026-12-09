import {
  feedSchema,
  itemsIndexSchema,
  progressIndexSchema,
  topicsIndexSchema,
  type Feed,
  type ItemsIndex,
  type ProgressIndex,
  type StudyEventInput,
  type TopicsIndex,
} from "@joes-learning-app/schema";
import {
  OUTBOX,
  REFUSED,
  SAVED,
  SYNC,
  committed,
  openStudyDb,
  request,
  storeError,
} from "../store/db";
import { StoreError } from "../store/types";
import {
  NEVER_SYNCED,
  StorageFullError,
  type OutboxStore,
  type RefusedEntry,
  type SavedKey,
  type SavedStore,
  type SyncState,
  doneItems,
} from "./types";

/** The keys of the `sync` store. */
const FEED = "feed";
const INDEX = "index";
const TOPICS = "topics";
const PROGRESS = "progress";
const STATE = "state";

/** A saved entry file, as it is kept in `saved`. */
interface SavedRecord {
  readonly id: string;
  readonly version: number;
  /** The bytes and the type, not a Blob: WebKit cannot always store a Blob. */
  readonly bytes: ArrayBuffer;
  readonly type: string;
  readonly savedAt: string;
}

const isQuota = (cause: unknown): boolean =>
  (cause instanceof DOMException && cause.name === "QuotaExceededError") ||
  (cause instanceof StoreError && cause.kind === "quota");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * Runs `work` in one transaction over `stores`, and resolves when it has committed. A put that
 * throws, or any other throw in `work`, aborts the transaction, so that nothing it did is kept.
 * `fail` turns the fault into the error to throw.
 */
async function inTransaction<T>(
  db: IDBDatabase,
  stores: string[],
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => Promise<T>,
  fail: (cause: unknown) => Error,
): Promise<T> {
  let tx: IDBTransaction;
  try {
    tx = db.transaction(stores, mode);
  } catch (error) {
    throw fail(error);
  }
  const done = committed(tx);
  done.catch(() => undefined);
  let result: T;
  try {
    result = await work(tx);
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // The transaction was over already.
    }
    // The abort of a transaction that ran out of room has the real fault.
    const aborted = await done.then(
      () => null,
      (cause: unknown) => cause,
    );
    throw fail(!isQuota(error) && isQuota(aborted) ? aborted : error);
  }
  try {
    await done;
  } catch (error) {
    throw fail(error);
  }
  return result;
}

/**
 * The saved items and the outbox on IndexedDB. Both use one connection to `study`. `now` is the
 * clock, for the time a file was saved and the time an event was refused.
 */
export async function openIdbOffline(
  factory: IDBFactory,
  now: () => Date = () => new Date(),
): Promise<{ readonly saved: SavedStore; readonly outbox: OutboxStore }> {
  const db = await openStudyDb(factory);

  const read = (what: string) => (cause: unknown) =>
    storeError("read", what, cause);
  const write = (what: string) => (cause: unknown) =>
    storeError("write", what, cause);

  /** One value of the `sync` store, or undefined. */
  const syncGet = (key: string): Promise<unknown> =>
    inTransaction(
      db,
      [SYNC],
      "readonly",
      (tx) => request<unknown>(tx.objectStore(SYNC).get(key)),
      read("The saved copy could not be read"),
    );

  const syncPut = (key: string, value: unknown): Promise<void> =>
    inTransaction(
      db,
      [SYNC],
      "readwrite",
      async (tx) => {
        await request(tx.objectStore(SYNC).put(value, key));
      },
      write("The saved copy could not be kept"),
    );

  const parseState = (raw: unknown): SyncState => {
    if (!isRecord(raw)) return NEVER_SYNCED;
    const at = raw.lastSyncedAt;
    return {
      lastSyncedAt: typeof at === "string" ? at : null,
      signedOut: raw.signedOut === true,
    };
  };

  const saved: SavedStore = {
    async getFeed(): Promise<Feed | null> {
      const parsed = feedSchema.safeParse(await syncGet(FEED));
      return parsed.success ? parsed.data : null;
    },
    putFeed: (feed) => syncPut(FEED, feed),
    async getIndex(): Promise<ItemsIndex | null> {
      const parsed = itemsIndexSchema.safeParse(await syncGet(INDEX));
      return parsed.success ? parsed.data : null;
    },
    putIndex: (index) => syncPut(INDEX, index),
    async getTopics(): Promise<TopicsIndex | null> {
      const parsed = topicsIndexSchema.safeParse(await syncGet(TOPICS));
      return parsed.success ? parsed.data : null;
    },
    putTopics: (topics) => syncPut(TOPICS, topics),
    async getProgress(): Promise<ProgressIndex | null> {
      const parsed = progressIndexSchema.safeParse(await syncGet(PROGRESS));
      return parsed.success ? parsed.data : null;
    },
    putProgress: (progress) => syncPut(PROGRESS, progress),

    async getEntry(id, version) {
      const record = await inTransaction(
        db,
        [SAVED],
        "readonly",
        (tx) => request<unknown>(tx.objectStore(SAVED).get([id, version])),
        read("The saved file could not be read"),
      );
      return isRecord(record) && record.bytes instanceof ArrayBuffer
        ? new Blob([record.bytes], {
            type: typeof record.type === "string" ? record.type : "",
          })
        : null;
    },

    async putEntry(id, version, blob) {
      // WebKit refuses a Blob in some storage ("Error preparing Blob/File data to be stored"),
      // so the bytes and the type are kept, and the Blob is made again when it is read.
      let bytes: ArrayBuffer;
      try {
        bytes = await blob.arrayBuffer();
      } catch (cause) {
        throw storeError("write", "The file could not be saved", cause);
      }
      const record: SavedRecord = {
        id,
        version,
        bytes,
        type: blob.type,
        savedAt: now().toISOString(),
      };
      return inTransaction(
        db,
        [SAVED],
        "readwrite",
        async (tx) => {
          await request(tx.objectStore(SAVED).put(record));
        },
        (cause) =>
          isQuota(cause)
            ? new StorageFullError("The phone has no room left.", cause)
            : storeError("write", "The file could not be saved", cause),
      );
    },

    async listEntries(): Promise<readonly SavedKey[]> {
      const keys = await inTransaction(
        db,
        [SAVED],
        "readonly",
        (tx) => request<IDBValidKey[]>(tx.objectStore(SAVED).getAllKeys()),
        read("The saved files could not be listed"),
      );
      const out: SavedKey[] = [];
      for (const key of keys) {
        if (
          Array.isArray(key) &&
          typeof key[0] === "string" &&
          typeof key[1] === "number"
        ) {
          out.push({ id: key[0], version: key[1] });
        }
      }
      return out;
    },

    deleteEntry: (id, version) =>
      inTransaction(
        db,
        [SAVED],
        "readwrite",
        async (tx) => {
          await request(tx.objectStore(SAVED).delete([id, version]));
        },
        write("The saved file could not be deleted"),
      ),

    async getSync() {
      return parseState(await syncGet(STATE));
    },

    setSync: (change) =>
      inTransaction(
        db,
        [SYNC],
        "readwrite",
        async (tx) => {
          const store = tx.objectStore(SYNC);
          const next: SyncState = {
            ...parseState(await request<unknown>(store.get(STATE))),
            ...change,
          };
          await request(store.put(next, STATE));
        },
        write("The sync state could not be kept"),
      ),
  };

  const outbox: OutboxStore = {
    async oldest(limit) {
      if (limit <= 0) return [];
      const events = await inTransaction(
        db,
        [OUTBOX],
        "readonly",
        (tx) =>
          request<unknown[]>(
            tx.objectStore(OUTBOX).index("at").getAll(undefined, limit),
          ),
        read("The waiting answers could not be read"),
      );
      return events as StudyEventInput[];
    },

    count: () =>
      inTransaction(
        db,
        [OUTBOX],
        "readonly",
        (tx) => request(tx.objectStore(OUTBOX).count()),
        read("The waiting answers could not be counted"),
      ),

    settle: (stored, refused: readonly RefusedEntry[]) =>
      inTransaction(
        db,
        [OUTBOX, REFUSED],
        "readwrite",
        async (tx) => {
          const box = tx.objectStore(OUTBOX);
          const kept = tx.objectStore(REFUSED);
          for (const id of stored) box.delete(id);
          for (const { id, reason } of refused) {
            const event = await request<unknown>(box.get(id));
            if (event === undefined) continue;
            kept.put({ id, event, reason, at: now().toISOString() });
            box.delete(id);
          }
        },
        write("The waiting answers could not be settled"),
      ),

    async waitingDone(): Promise<readonly string[]> {
      const events = await inTransaction(
        db,
        [OUTBOX],
        "readonly",
        (tx) => request<unknown[]>(tx.objectStore(OUTBOX).getAll()),
        read("The waiting answers could not be read"),
      );
      return doneItems(events as StudyEventInput[]);
    },

    refusedCount: () =>
      inTransaction(
        db,
        [REFUSED],
        "readonly",
        (tx) => request(tx.objectStore(REFUSED).count()),
        read("The refused answers could not be counted"),
      ),
  };

  return { saved, outbox };
}
