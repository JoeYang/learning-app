import {
  studyEventInputSchema,
  type StudyEventInput,
} from "@joes-learning-app/schema";
import { SESSION_ID } from "./fixtures";

export type StoreName =
  "sessions" | "meta" | "outbox" | "saved" | "sync" | "refused";

/** Raw access to a (fake) IndexedDB, so that a test can look at what a store really wrote. */

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(req.error ?? new Error("request failed"));
    };
  });
}

function open(factory: IDBFactory): Promise<IDBDatabase> {
  return request(factory.open("study"));
}

/** Every key and value of an object store. */
export async function rawAll(
  factory: IDBFactory,
  name: StoreName,
): Promise<{ keys: IDBValidKey[]; values: unknown[] }> {
  const db = await open(factory);
  try {
    const store = db.transaction(name).objectStore(name);
    const [keys, values] = await Promise.all([
      request(store.getAllKeys()),
      request(store.getAll() as IDBRequest<unknown[]>),
    ]);
    return { keys, values };
  } finally {
    db.close();
  }
}

/** Writes a value that the store did not write, such as a damaged record. */
export async function rawPut(
  factory: IDBFactory,
  name: StoreName,
  value: unknown,
  key?: IDBValidKey,
): Promise<void> {
  const db = await open(factory);
  try {
    const tx = db.transaction(name, "readwrite");
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => {
        resolve();
      };
      tx.onerror = () => {
        reject(tx.error ?? new Error("write failed"));
      };
    });
    tx.objectStore(name).put(value, key);
    await done;
  } finally {
    db.close();
  }
}

/** The names of the indexes of an object store. */
export async function indexNames(
  factory: IDBFactory,
  name: StoreName,
): Promise<string[]> {
  const db = await open(factory);
  try {
    return [...db.transaction(name).objectStore(name).indexNames];
  } finally {
    db.close();
  }
}

/** A progress event with the number `n`: its id and its time follow `n`. */
export function eventN(n: number): StudyEventInput {
  return studyEventInputSchema.parse({
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    type: "progress",
    item: "observer-1",
    session: SESSION_ID,
    at: new Date(Date.UTC(2026, 11, 5, 9, 0, n)).toISOString(),
    data: { at: 1, of: 5 },
  });
}

/** The `done` event `n` of `item`: the same id and time as `eventN(n)`. */
export function doneN(n: number, item: string): StudyEventInput {
  return studyEventInputSchema.parse({
    ...eventN(n),
    type: "done",
    item,
    data: {},
  });
}
