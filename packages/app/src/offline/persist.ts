/** What `requestPersist` found out. */
export type PersistResult =
  /** The phone already keeps this page's storage. */
  | "persisted"
  /** The phone said yes to the request just now. */
  | "granted"
  /** The phone said no, or the call failed. */
  | "denied"
  /** There is no `navigator.storage.persist`. */
  | "unsupported";

/** The part of `navigator.storage` that is used. */
export interface PersistApi {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
}

/**
 * Asks the phone to keep this page's storage, so that it is not cleared when the phone is short
 * of room (design 5.3, R3). It asks only while the storage is not persisted yet. It never
 * throws: a missing API is `unsupported`, a refusal or a fault is `denied`.
 */
export async function requestPersist(navigatorLike: {
  storage?: PersistApi;
}): Promise<PersistResult> {
  try {
    const storage = navigatorLike.storage;
    if (storage?.persist === undefined) return "unsupported";
    if (storage.persisted !== undefined && (await storage.persisted())) {
      return "persisted";
    }
    return (await storage.persist()) ? "granted" : "denied";
  } catch {
    return "denied";
  }
}
