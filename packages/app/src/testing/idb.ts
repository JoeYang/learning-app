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
  return request(factory.open("study", 1));
}

/** The names of the indexes of an object store. */
export async function indexNames(
  factory: IDBFactory,
  name: "sessions" | "meta" | "outbox",
): Promise<string[]> {
  const db = await open(factory);
  try {
    return [...db.transaction(name).objectStore(name).indexNames];
  } finally {
    db.close();
  }
}
