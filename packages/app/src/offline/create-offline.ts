import { withSaved, type SavedContentSource } from "../content/saved-source";
import type { ContentSource } from "../content/source";
import { MemoryStore } from "../store/memory-store";
import type { SessionStore } from "../store/types";
import { openIdbOffline } from "./idb-offline";
import { createMemorySaved } from "./memory-saved";
import {
  createOutboxSender,
  startSender,
  type SendResult,
} from "./outbox-sender";
import { requestPersist } from "./persist";
import {
  pageStorage,
  readPicks,
  readSettings,
  writeAutoSave,
  writePicks,
} from "./settings";
import { createSync, startSync, type Sync } from "./sync";
import type { OutboxStore, SavedStore } from "./types";

/** What the Settings screen shows about the phone's storage. */
export interface StorageInfo {
  /** False when the browser has no `navigator.storage`. */
  readonly supported: boolean;
  /** Whether the phone promised to keep the storage, or null when it cannot say. */
  readonly persisted: boolean | null;
  /** Bytes used and bytes allowed, or null when the browser cannot say. */
  readonly usage: number | null;
  readonly quota: number | null;
}

/** The offline layer of the page: the content source with the copies in front, and the sync. */
export interface Offline {
  readonly source: SavedContentSource;
  readonly sync: Sync;
  /** Keeps the setting, and runs the round that saves or deletes by it. */
  setAutoSave(on: boolean): Promise<void>;
  storage(): Promise<StorageInfo>;
  /** The items whose `done` waits in the outbox (`OutboxStore.waitingDone`). */
  waitingDone(): Promise<readonly string[]>;
  /** Sends what waits in the outbox now, with the one sender of the page (`OutboxSender.send`). */
  sendOutbox(): Promise<SendResult>;
}

/** The stores, opened on IndexedDB, or in memory when the session store is in memory. */
async function openStores(
  store: SessionStore,
): Promise<{ saved: SavedStore; outbox: OutboxStore }> {
  if (store instanceof MemoryStore) {
    return { saved: createMemorySaved(), outbox: store.asOutbox() };
  }
  try {
    return await openIdbOffline(indexedDB);
  } catch {
    return {
      saved: createMemorySaved(),
      outbox: new MemoryStore().asOutbox(),
    };
  }
}

/** The stores, answering once they are open. Every call waits for the open. */
function lazyStores(
  opened: Promise<{ saved: SavedStore; outbox: OutboxStore }>,
): {
  saved: SavedStore;
  outbox: OutboxStore;
} {
  const saved = opened.then((o) => o.saved);
  const outbox = opened.then((o) => o.outbox);
  return {
    saved: {
      getFeed: () => saved.then((s) => s.getFeed()),
      putFeed: (feed) => saved.then((s) => s.putFeed(feed)),
      getIndex: () => saved.then((s) => s.getIndex()),
      putIndex: (index) => saved.then((s) => s.putIndex(index)),
      getTopics: () => saved.then((s) => s.getTopics()),
      putTopics: (topics) => saved.then((s) => s.putTopics(topics)),
      getProgress: () => saved.then((s) => s.getProgress()),
      putProgress: (progress) => saved.then((s) => s.putProgress(progress)),
      getEntry: (id, version) => saved.then((s) => s.getEntry(id, version)),
      putEntry: (id, version, blob) =>
        saved.then((s) => s.putEntry(id, version, blob)),
      listEntries: () => saved.then((s) => s.listEntries()),
      deleteEntry: (id, version) =>
        saved.then((s) => s.deleteEntry(id, version)),
      getSync: () => saved.then((s) => s.getSync()),
      setSync: (change) => saved.then((s) => s.setSync(change)),
    },
    outbox: {
      oldest: (limit) => outbox.then((o) => o.oldest(limit)),
      count: () => outbox.then((o) => o.count()),
      settle: (stored, refused) =>
        outbox.then((o) => o.settle(stored, refused)),
      refusedCount: () => outbox.then((o) => o.refusedCount()),
      waitingDone: () => outbox.then((o) => o.waitingDone()),
    },
  };
}

/**
 * Builds the offline layer for the real page and starts it: the sender (at once, when the
 * network returns, when the page comes back to the front) and the sync round (at once, and
 * when the page comes back to the front). `network` is the plain HTTP source.
 */
export function createOffline(
  network: ContentSource,
  store: Promise<SessionStore>,
): Offline {
  const opened = store.then(openStores);
  const { saved, outbox } = lazyStores(opened);
  const source = withSaved(network, saved);
  const now = () => new Date();
  const storage = pageStorage();

  const sender = createOutboxSender({
    store: outbox,
    setSync: (change) => saved.setSync(change),
    fetch: window.fetch.bind(window),
    now,
    timers: {
      setTimeout: (callback, ms) => window.setTimeout(callback, ms),
      clearTimeout: (id) => {
        window.clearTimeout(id as number);
      },
    },
    isVisible: () => document.visibilityState === "visible",
    locks: "locks" in navigator ? navigator.locks : null,
  });

  const sync = createSync({
    source,
    network,
    saved,
    outbox,
    sender,
    session: () => store,
    settings: {
      autoSave: () => readSettings(storage).autoSave,
      picks: () => readPicks(storage),
      setPicks: (picks) => {
        writePicks(picks, storage);
      },
    },
    persist: () => requestPersist(navigator),
    now,
  });

  startSender(sender, { window, document });
  startSync(sync, { document });

  return {
    source,
    sync,
    waitingDone: () => outbox.waitingDone(),
    sendOutbox: () => sender.send(),
    setAutoSave(on) {
      writeAutoSave(on, storage);
      return sync.settingsChanged();
    },
    async storage(): Promise<StorageInfo> {
      const api = "storage" in navigator ? navigator.storage : null;
      if (api === null) {
        return { supported: false, persisted: null, usage: null, quota: null };
      }
      const [persisted, estimate] = await Promise.all([
        api.persisted().catch(() => null),
        api.estimate().catch(() => null),
      ]);
      return {
        supported: true,
        persisted,
        usage: estimate?.usage ?? null,
        quota: estimate?.quota ?? null,
      };
    },
  };
}
