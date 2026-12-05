import type { Manifest } from "@joes-learning-app/schema";
import type { ContentSource, EntryManifest } from "../content/source";
import {
  StorageFullError,
  type SaveStatus,
  type SavedKey,
  type SavedStore,
} from "./types";

export interface SaveRoundInput {
  /** Where the files come from: the network, not the saved copies. */
  readonly source: Pick<ContentSource, "entry">;
  readonly store: SavedStore;
  /** The items to keep (`itemsToKeep`). */
  readonly keep: readonly Manifest[];
  /** Hears an item that is about to be downloaded, and each one's result as it comes. */
  readonly onStatus?: (id: string, status: SaveStatus) => void;
}

const keyOf = (id: string, version: number) => `${id}/${String(version)}`;

const hasEntry = (manifest: Manifest): manifest is EntryManifest =>
  manifest.kind !== "quiz";

/**
 * Makes the saved files match `keep`: it downloads the kept entries that are not saved yet,
 * one at a time, and then deletes the saved files that are not kept. Answers the status of each
 * kept item by id (the first manifest of an id decides, so a card's version wins over the older
 * version of a session in progress).
 *
 * - A quiz has no entry file: the saved items index is enough, so it is saved.
 * - A phone with no room is `not-saved` with the reason `storage-full`; any other failure is
 *   `error`. Either way the round goes on with the next item.
 * - A file is deleted only after the downloads. The old version of an item whose new version
 *   could not be saved is not deleted, so that it can still be played.
 * - The entry of an item in `keep` is never deleted, so the session in progress keeps its file.
 */
export async function saveRound({
  source,
  store,
  keep,
  onStatus,
}: SaveRoundInput): Promise<Map<string, SaveStatus>> {
  const statuses = new Map<string, SaveStatus>();
  const settle = (id: string, status: SaveStatus) => {
    if (!statuses.has(id)) statuses.set(id, status);
    onStatus?.(id, status);
  };

  let existing: readonly SavedKey[];
  try {
    existing = await store.listEntries();
  } catch {
    for (const manifest of keep) {
      settle(manifest.id, { state: "not-saved", reason: "error" });
    }
    return statuses;
  }
  const have = new Set(existing.map((k) => keyOf(k.id, k.version)));
  const failed = new Set<string>();

  for (const manifest of keep) {
    if (!hasEntry(manifest) || have.has(keyOf(manifest.id, manifest.version))) {
      settle(manifest.id, { state: "saved" });
      continue;
    }
    onStatus?.(manifest.id, { state: "saving" });
    try {
      await store.putEntry(
        manifest.id,
        manifest.version,
        await source.entry(manifest),
      );
      have.add(keyOf(manifest.id, manifest.version));
      settle(manifest.id, { state: "saved" });
    } catch (error) {
      failed.add(manifest.id);
      settle(manifest.id, {
        state: "not-saved",
        reason: error instanceof StorageFullError ? "storage-full" : "error",
      });
    }
  }

  const wanted = new Set(
    keep.filter(hasEntry).map((m) => keyOf(m.id, m.version)),
  );
  for (const { id, version } of existing) {
    if (wanted.has(keyOf(id, version)) || failed.has(id)) continue;
    await store.deleteEntry(id, version).catch(() => undefined);
  }
  return statuses;
}
