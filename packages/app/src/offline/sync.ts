import type { ItemsIndex, Manifest } from "@joes-learning-app/schema";
import type { Answer, CatalogSource, ContentSource } from "../content/source";
import type { SessionStore } from "../store/types";
import { itemsToKeep } from "./keep";
import type { OutboxSender } from "./outbox-sender";
import type { PersistResult } from "./persist";
import { saveRound } from "./saver";
import type { OutboxStore, SaveStatus, SavedKey, SavedStore } from "./types";

/** Whether the saved file is the one that the session in progress began with. */
const isCurrent = (current: Manifest | null, key: SavedKey): boolean =>
  current !== null && current.id === key.id && current.version === key.version;

/** A round is skipped when the last one that reached the network began less than this ago. */
export const MIN_ROUND_GAP_MS = 120_000;

/** What the status line shows, and the save status of each item. A new object at each change. */
export interface SyncSnapshot {
  /** An ISO time, or null. */
  readonly lastSyncedAt: string | null;
  /** Events that wait in the outbox. */
  readonly waiting: number;
  /** Events the server refused. */
  readonly refused: number;
  readonly signedOut: boolean;
  /** The ids of the items of the index that were downloaded, in the order of the index. */
  readonly downloaded: readonly string[];
  /**
   * The id of the item that the session in progress began with, a finished one on its done screen
   * too: its file is kept for it, whether it was downloaded or not. Null when there is none.
   */
  readonly session: string | null;
  /** Each live item's save status, by id. An item that is not here has not been looked at yet. */
  readonly items: Readonly<Record<string, SaveStatus>>;
  /** A round is running. */
  readonly running: boolean;
}

export interface SyncDeps {
  /**
   * The content source with the saved copies in front: the items index, the topics and the
   * progress, each answer with whether the copy gave it. Each answer says it for itself, so
   * another call cannot change it. Asking is what refreshes the copy.
   */
  readonly source: { readonly answers: CatalogSource };
  /** The plain network source, where the files are downloaded from. */
  readonly network: Pick<ContentSource, "entry">;
  readonly saved: SavedStore;
  readonly outbox: OutboxStore;
  readonly sender: OutboxSender;
  /** The session store: the manifest of the session in progress. */
  readonly session: () => Promise<Pick<SessionStore, "peekCurrent">>;
  /**
   * The downloads, kept by the page: the ids of the items that Download was tapped for, or null
   * when there is no record. `setPicks` says whether it could keep them.
   */
  readonly settings: {
    picks(): string[] | null;
    setPicks(picks: string[]): boolean;
    /** Whether the saved items of a phone from before were adopted as downloads. */
    adopted(): boolean;
    /** Keeps that they were. False when the page could not keep it. */
    setAdopted(): boolean;
  };
  readonly persist: () => Promise<PersistResult>;
  readonly now: () => Date;
  /** Replaces the 2 minute gap between rounds. */
  readonly minGapMs?: number;
}

/** How Remove all saved items went. */
export interface RemoveAllResult {
  /** Every download was removed, and no file would not go. */
  readonly worked: boolean;
  /** A file stayed on the phone, because the session in progress began with it. */
  readonly keptForSession: boolean;
}

const NOT_REMOVED: RemoveAllResult = { worked: false, keptForSession: false };

export interface Sync {
  /** Runs a round now, unless the last one was under 2 minutes ago. */
  start(): Promise<void>;
  /** The page came back to the front: a round, unless the last one was under 2 minutes ago. */
  returned(): Promise<void>;
  /** Download was tapped for an item: keeps it among the downloads, and downloads it now. */
  download(manifest: Manifest): Promise<void>;
  /**
   * Remove was tapped for an item: takes it off the downloads and deletes its saved files, except
   * those of the session in progress, which stay. It never touches the outbox. True when it
   * worked; false when the phone would not (the item says so, and stays a download).
   */
  remove(manifest: Manifest): Promise<boolean>;
  /** Remove all saved items: the same for every download, and says how it went. */
  removeAll(): Promise<RemoveAllResult>;
  /** Events were saved to the outbox: asks the sender for a send, and counts what waits. */
  queued(): void;
  snapshot(): SyncSnapshot;
  subscribe(listener: () => void): () => void;
}

/**
 * The sync on open (design 5.3). A round:
 *
 * 1. sends the outbox;
 * 2. fetches the items index through the saved source, and picks what to keep from the live
 *    items, in the order of the index (`itemsToKeep`): the downloads and the session in progress;
 * 3. when the network answered, saves the kept items and deletes the others (`saveRound`) and
 *    asks the phone to keep the storage, and refreshes the copies of the topics and the
 *    progress (`refreshCopies`) in the meantime;
 * 4. publishes the time of the last sync, what waits, what was refused, whether the gate said
 *    no, which items were downloaded, and each live item's save status.
 *
 * A round that finds no network (its own answer was the copy, or nothing answered) changes
 * nothing that is saved: it only works out each item's status from what is on the phone. One
 * round runs at a time (a download waits for the round that runs, and a round for a download),
 * and a round that began less than 2 minutes after the last one that reached the network is
 * skipped, unless something asked for it (Download).
 *
 * Adopting what is saved. Versions before this one saved items by themselves and kept no record of
 * which were downloads, and the keep rule that follows them keeps only the downloads. So before
 * any change of the downloads (a round, with or without signal, and Download), while
 * `settings.adopted()` is false, every saved item that the index has becomes a download next to the
 * ones that are recorded, and the flag is set. It is once, and it is its own flag, because a phone
 * that already has downloads can still have saved items that nothing recorded. Without an index
 * there is nothing to adopt against: the flag is left, and the next round with an index adopts.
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
    downloaded: [],
    session: null,
    items: {},
    running: false,
  };
  let running: Promise<void> | null = null;
  let lastOnlineRound: number | null = null;
  // The items of the last index that a round read (a copy too), or null before any. Remove
  // works its statuses out from them.
  let indexItems: readonly Manifest[] | null = null;
  // Rounds and downloads run one at a time, in the order they were asked for.
  let queue: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(job: () => Promise<T>): Promise<T> => {
    const done = queue.then(job);
    queue = done.catch(() => undefined);
    return done;
  };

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

  /** The status of each item when nothing could be downloaded: what is on the phone decides. */
  async function localStatuses(
    items: readonly Manifest[],
    keep: readonly Manifest[],
  ): Promise<Record<string, SaveStatus>> {
    const entries = await saved.listEntries().catch(() => []);
    const have = new Set(entries.map((e) => `${e.id}/${String(e.version)}`));
    const out: Record<string, SaveStatus> = {};
    for (const manifest of items) {
      const kept = keep.some(
        (m) => m.id === manifest.id && m.version === manifest.version,
      );
      const there =
        manifest.kind === "quiz"
          ? kept
          : have.has(`${manifest.id}/${String(manifest.version)}`);
      // An earlier failure of this page (storage full, an error) is kept for an item that is
      // still not saved, so that its status goes on saying why.
      const before = state.items[manifest.id];
      out[manifest.id] = there
        ? { state: "saved" }
        : before?.state === "not-saved"
          ? before
          : { state: "not-saved", reason: "manual" };
    }
    return out;
  }

  /**
   * Asks for the topics and the progress, so that their copies are as new as the index's: a
   * phone that reads them with no signal then sees the items that the index has under their
   * topics. The progress waits for the outbox to be sent, so that a `done` that was just sent
   * is in it. True when both answers were fresh (not the copy), and false when one failed.
   */
  async function refreshCopies(sending: Promise<unknown>): Promise<boolean> {
    const fresh = (answer: Answer<unknown>) => !answer.fromCopy;
    const topics = source.answers.topics().then(fresh, () => false);
    const progress = sending
      .then(() => source.answers.progress())
      .then(fresh, () => false);
    const both = await Promise.all([topics, progress]);
    return both.every(Boolean);
  }

  /**
   * The downloads, once the saved items of a phone from before are in them: the record, and (until
   * the flag says it was done) every saved item that `items` has. `items` is null when no index is
   * known. A saved list that cannot be read rejects, and nothing is changed on a guess.
   */
  async function downloads(
    items: readonly Manifest[] | null,
  ): Promise<string[]> {
    const record = settings.picks() ?? [];
    if (items === null || settings.adopted()) return record;
    const have = new Set((await saved.listEntries()).map((e) => e.id));
    const adopted = items
      .map((m) => m.id)
      .filter((id) => have.has(id) && !record.includes(id));
    const all = [...record, ...adopted];
    // When the downloads cannot be kept, they are still the ones for this change, and the flag
    // stays unset, so that the next change tries again.
    if (adopted.length > 0 && !settings.setPicks(all)) return all;
    settings.setAdopted();
    return all;
  }

  /** The item of the session in progress, finished or not, or null. */
  async function currentManifest(): Promise<Manifest | null> {
    const session = await deps.session().catch(() => null);
    return (await session?.peekCurrent().catch(() => null))?.manifest ?? null;
  }

  /**
   * Works the downloads and the statuses out again from what is on the phone, after a Remove.
   * The items in `failed` say that they could not be removed.
   */
  async function republish(failed: readonly string[]): Promise<void> {
    const items = indexItems ?? [];
    const picks = settings.picks() ?? [];
    const current = await currentManifest();
    const keep = itemsToKeep({ items, picks, current });
    const statuses = await localStatuses(items, keep);
    for (const id of failed) statuses[id] = { state: "remove-failed" };
    publish({
      items: statuses,
      downloaded: items.map((m) => m.id).filter((id) => picks.includes(id)),
      session: current?.id ?? null,
    });
  }

  /** Forgets why an item was not saved: it is not a download any more. */
  function forget(ids: readonly string[]) {
    const items = { ...state.items };
    for (const id of ids) items[id] = { state: "not-saved", reason: "manual" };
    publish({ items });
  }

  async function round(): Promise<void> {
    publish({ running: true });
    const sending = sender.send().catch(() => undefined);
    let refreshing: Promise<boolean> = Promise.resolve(false);
    let reachedAt: number | null = null;
    try {
      let fetched: Answer<ItemsIndex> | null;
      try {
        fetched = await source.answers.items();
      } catch {
        fetched = null;
      }
      const current = await currentManifest();
      if (fetched === null) return;
      const items = fetched.value.items.map((i) => i.manifest);
      indexItems = items;
      const picks = await downloads(items);
      const keep = itemsToKeep({ items, picks, current });
      let statuses: Record<string, SaveStatus>;
      if (fetched.fromCopy) {
        statuses = await localStatuses(items, keep);
      } else {
        reachedAt = now().getTime();
        refreshing = refreshCopies(sending);
        const result = await saveRound({
          source: deps.network,
          store: saved,
          keep,
          onStatus: publishItem,
        });
        statuses = {};
        for (const manifest of items) {
          statuses[manifest.id] = result.get(manifest.id) ?? {
            state: "not-saved",
            reason: "manual",
          };
        }
        await deps.persist().catch(() => undefined);
      }
      publish({
        items: statuses,
        downloaded: items.map((m) => m.id).filter((id) => picks.includes(id)),
        session: current?.id ?? null,
      });
    } finally {
      await sending;
      // A round counts for the 2 minute gap when the topics and the progress were refreshed too:
      // after one that was not, the next trigger runs again.
      if (reachedAt !== null && (await refreshing)) lastOnlineRound = reachedAt;
      await refreshCounts();
      publish({ running: false });
    }
  }

  function run(): Promise<void> {
    if (running !== null) return running;
    const started = exclusive(async () => {
      if (lastOnlineRound !== null && now().getTime() - lastOnlineRound < gap) {
        return;
      }
      await round();
    })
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
    start: run,
    returned: run,
    download: (manifest) =>
      exclusive(async () => {
        let picks: string[];
        try {
          picks = await downloads(indexItems);
        } catch {
          publishItem(manifest.id, { state: "not-saved", reason: "error" });
          return;
        }
        if (
          !picks.includes(manifest.id) &&
          !settings.setPicks([...picks, manifest.id])
        ) {
          // The download could not be remembered: it would be dropped by the next round.
          publishItem(manifest.id, { state: "not-saved", reason: "error" });
          return;
        }
        await round();
      }).catch(() => undefined),
    remove: (manifest) =>
      exclusive(async () => {
        const current = await currentManifest();
        let worked = true;
        try {
          // The saved items of a phone from before are adopted first: removing one item must not
          // leave the others to be dropped as strays.
          const picks = await downloads(indexItems);
          for (const entry of await saved.listEntries()) {
            if (entry.id !== manifest.id) continue;
            // The session in progress keeps the file it began with.
            if (isCurrent(current, entry)) continue;
            await saved.deleteEntry(entry.id, entry.version);
          }
          // The files first: an item that is still a download is made whole by the next round,
          // while a download that was dropped with its files left behind would be a stray file.
          if (!settings.setPicks(picks.filter((id) => id !== manifest.id))) {
            throw new Error("the downloads could not be kept");
          }
        } catch {
          worked = false;
        }
        if (worked) forget([manifest.id]);
        await republish(worked ? [] : [manifest.id]);
        return worked;
      }).catch(() => false),
    removeAll: () =>
      exclusive(async (): Promise<RemoveAllResult> => {
        const current = await currentManifest();
        let picks: string[];
        let entries: readonly SavedKey[];
        try {
          // The saved items of a phone from before are adopted first, like any change of the
          // downloads, so that the downloads that stay (a file that would not go) are all of them.
          picks = await downloads(indexItems);
          entries = await saved.listEntries();
        } catch {
          // Nothing is known about the files, so nothing is changed.
          return NOT_REMOVED;
        }
        const stayed = new Set<string>();
        for (const entry of entries) {
          if (isCurrent(current, entry)) continue;
          try {
            await saved.deleteEntry(entry.id, entry.version);
          } catch {
            stayed.add(entry.id);
          }
        }
        // What could not be deleted is still a download, so that the next round makes it whole.
        const rest = picks.filter((id) => stayed.has(id));
        const kept = settings.setPicks(rest);
        const failed = [...stayed, ...(kept ? [] : picks)];
        forget(picks.filter((id) => !failed.includes(id)));
        await republish(failed);
        return {
          worked: failed.length === 0,
          keptForSession: entries.some((entry) => isCurrent(current, entry)),
        };
      }).catch(() => NOT_REMOVED),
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
