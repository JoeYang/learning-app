import type { Feed, ItemsIndex, Manifest } from "@joes-learning-app/schema";
import type { SavedContentSource } from "../content/saved-source";
import type { ContentSource } from "../content/source";
import { todayCards } from "../feed/today";
import type { SessionState } from "../session/types";
import type { SessionStore } from "../store/types";
import { itemsToKeep } from "./keep";
import type { OutboxSender } from "./outbox-sender";
import type { PersistResult } from "./persist";
import { saveRound } from "./saver";
import type { OutboxStore, SaveStatus, SavedStore } from "./types";

/** A round is skipped when the last one that reached the network began less than this ago. */
export const MIN_ROUND_GAP_MS = 120_000;

/** What the status line and the cards show. A new object at each change. */
export interface SyncSnapshot {
  /** An ISO time, or null. */
  readonly lastSyncedAt: string | null;
  /** Events that wait in the outbox. */
  readonly waiting: number;
  /** Events the server refused. */
  readonly refused: number;
  readonly signedOut: boolean;
  /** Whether the top sessions are saved by themselves (true) or with the Save button (false). */
  readonly autoSave: boolean;
  /** Each card's save status, by item id. An item that is not here has not been looked at yet. */
  readonly items: Readonly<Record<string, SaveStatus>>;
  /** A round is running. */
  readonly running: boolean;
}

export interface SyncDeps {
  /** The content source with the saved copies in front. */
  readonly source: SavedContentSource;
  /** The plain network source, where the files are downloaded from. */
  readonly network: Pick<ContentSource, "entry">;
  readonly saved: SavedStore;
  readonly outbox: OutboxStore;
  readonly sender: OutboxSender;
  /** The session store: the finished sessions and the manifest of the session in progress. */
  readonly session: () => Promise<
    Pick<SessionStore, "listFinished" | "peekCurrent">
  >;
  readonly settings: {
    autoSave(): boolean;
    picks(): string[];
    setPicks(picks: string[]): void;
  };
  readonly persist: () => Promise<PersistResult>;
  readonly now: () => Date;
  /** Replaces the 2 minute gap between rounds. */
  readonly minGapMs?: number;
}

export interface Sync {
  /** Runs a round now, unless the last one was under 2 minutes ago. */
  start(): Promise<void>;
  /** The page came back to the front: a round, unless the last one was under 2 minutes ago. */
  returned(): Promise<void>;
  /** Taps Save on a card: keeps the item, and downloads it. */
  saveItem(manifest: Manifest): Promise<void>;
  /** The settings changed (auto-save on or off): the round that follows saves or deletes by it. */
  settingsChanged(): Promise<void>;
  /** Events were saved to the outbox: asks the sender for a send, and counts what waits. */
  queued(): void;
  snapshot(): SyncSnapshot;
  subscribe(listener: () => void): () => void;
}

/**
 * The sync on open (design 5.3). A round:
 *
 * 1. sends the outbox;
 * 2. fetches the feed and the index through the saved source, orders them with `todayCards`
 *    (T-12's fallback rules and the finished sessions), and picks what to keep (`itemsToKeep`);
 * 3. when the network answered, saves the kept items and deletes the others (`saveRound`) and
 *    asks the phone to keep the storage;
 * 4. publishes the time of the last sync, what waits, what was refused, whether the gate said
 *    no, and each card's save status.
 *
 * A round that finds no network (the copy answered, or nothing did) changes nothing that is
 * saved: it only works out what each card's status is from what is on the phone. One round runs
 * at a time, and a round that began less than 2 minutes after the last one that reached the
 * network is skipped, unless something asked for it (Save, a change of the setting).
 */
export function createSync(deps: SyncDeps): Sync {
  const { source, saved, outbox, sender, settings, now } = deps;
  const gap = deps.minGapMs ?? MIN_ROUND_GAP_MS;
  const listeners = new Set<() => void>();
  let state: SyncSnapshot = {
    lastSyncedAt: null,
    waiting: 0,
    refused: 0,
    signedOut: false,
    autoSave: settings.autoSave(),
    items: {},
    running: false,
  };
  let running: Promise<void> | null = null;
  let lastOnlineRound: number | null = null;

  const publish = (change: Partial<SyncSnapshot>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };

  /** Reads what the status line shows. A failed read keeps what was there. */
  async function refreshCounts(): Promise<void> {
    const [waiting, refused, sync] = await Promise.all([
      outbox.count().catch(() => state.waiting),
      outbox.refusedCount().catch(() => state.refused),
      saved.getSync().catch(() => null),
    ]);
    publish({
      waiting,
      refused,
      lastSyncedAt: sync?.lastSyncedAt ?? state.lastSyncedAt,
      signedOut: sync?.signedOut ?? state.signedOut,
    });
  }

  const publishItem = (id: string, status: SaveStatus) => {
    publish({ items: { ...state.items, [id]: status } });
  };

  /** The status of each card when nothing could be downloaded: what is on the phone decides. */
  async function localStatuses(
    cards: readonly { manifest: Manifest }[],
    keep: readonly Manifest[],
  ): Promise<Record<string, SaveStatus>> {
    const entries = await saved.listEntries().catch(() => []);
    const have = new Set(entries.map((e) => `${e.id}/${String(e.version)}`));
    const out: Record<string, SaveStatus> = {};
    for (const { manifest } of cards) {
      const kept = keep.some(
        (m) => m.id === manifest.id && m.version === manifest.version,
      );
      const there =
        manifest.kind === "quiz"
          ? kept
          : have.has(`${manifest.id}/${String(manifest.version)}`);
      // An earlier failure of this page (storage full, an error) is kept for an item that is
      // still not saved, so that the card goes on saying why.
      const before = state.items[manifest.id];
      out[manifest.id] = there
        ? { state: "saved" }
        : before?.state === "not-saved"
          ? before
          : { state: "not-saved", reason: "manual" };
    }
    return out;
  }

  async function round(): Promise<void> {
    publish({ running: true, autoSave: settings.autoSave() });
    const sending = sender.send().catch(() => undefined);
    try {
      let fetched: readonly [Feed, ItemsIndex] | null;
      try {
        fetched = await Promise.all([source.feed(), source.items()]);
      } catch {
        fetched = null;
      }
      const session = await deps.session().catch(() => null);
      const finished: readonly SessionState[] =
        (await session?.listFinished().catch(() => null)) ?? [];
      const current =
        (await session?.peekCurrent().catch(() => null))?.manifest ?? null;
      if (fetched === null) return;
      const cards = todayCards(fetched[0], fetched[1], finished);
      const keep = itemsToKeep({
        cards,
        picks: settings.picks(),
        autoSave: settings.autoSave(),
        current,
      });
      let statuses: Record<string, SaveStatus>;
      if (source.servedFromCopy()) {
        statuses = await localStatuses(cards, keep);
      } else {
        lastOnlineRound = now().getTime();
        const result = await saveRound({
          source: deps.network,
          store: saved,
          keep,
          onStatus: publishItem,
        });
        statuses = {};
        for (const { manifest } of cards) {
          statuses[manifest.id] = result.get(manifest.id) ?? {
            state: "not-saved",
            reason: "manual",
          };
        }
        await deps.persist().catch(() => undefined);
      }
      publish({ items: statuses });
    } finally {
      await sending;
      await refreshCounts();
      publish({ running: false });
    }
  }

  function run(force: boolean): Promise<void> {
    if (running !== null) return running;
    if (
      !force &&
      lastOnlineRound !== null &&
      now().getTime() - lastOnlineRound < gap
    ) {
      return Promise.resolve();
    }
    const started = round()
      .catch(() => undefined)
      .finally(() => {
        running = null;
      });
    running = started;
    return started;
  }

  sender.subscribe(() => {
    void refreshCounts();
  });

  return {
    start: () => run(false),
    returned: () => run(false),
    async saveItem(manifest) {
      const picks = settings.picks();
      if (!picks.includes(manifest.id)) {
        settings.setPicks([...picks, manifest.id]);
      }
      // A round that is running began without this pick: wait for it, and run another.
      if (running !== null) await running;
      await run(true);
    },
    settingsChanged: () => {
      publish({ autoSave: settings.autoSave() });
      return running === null ? run(true) : running.then(() => run(true));
    },
    queued() {
      sender.kick();
      void refreshCounts();
    },
    snapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** What `startSync` listens to. */
export interface SyncPage {
  readonly document: Pick<
    EventTarget,
    "addEventListener" | "removeEventListener"
  > & { readonly visibilityState: DocumentVisibilityState };
}

/** Runs the first round, and one each time the page comes back to the front. Returns the stop function. */
export function startSync(sync: Sync, page: SyncPage): () => void {
  const onVisibility = () => {
    if (page.document.visibilityState === "visible") void sync.returned();
  };
  page.document.addEventListener("visibilitychange", onVisibility);
  void sync.start();
  return () => {
    page.document.removeEventListener("visibilitychange", onVisibility);
  };
}
