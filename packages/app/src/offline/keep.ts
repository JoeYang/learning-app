import type { Manifest } from "@joes-learning-app/schema";

/** How many sessions are saved at each open when auto-save is on. */
export const KEEP_TOP = 3;

export interface KeepInput {
  /** The live items, in the order of the items index. */
  readonly items: readonly Manifest[];
  /** The ids of the items that the Save button was tapped for. */
  readonly picks: readonly string[];
  /** True: keep the first items of the index. False: keep only the picks. */
  readonly autoSave: boolean;
  /** The manifest of the session in progress, if there is one. */
  readonly current: Manifest | null;
}

/**
 * The items to keep on the phone, as manifests. Pure.
 *
 * - Auto-save on: the first `KEEP_TOP` items of the index (until #39 replaces auto-save).
 * - Auto-save off: the picks that are still in the index.
 * - Always: the item of the session in progress, at the version that session began with, so
 *   that it can be finished with no signal.
 *
 * Each item appears once. The items come first, in the order of the index, and the current
 * item last.
 */
export function itemsToKeep({
  items,
  picks,
  autoSave,
  current,
}: KeepInput): Manifest[] {
  const kept = autoSave
    ? items.slice(0, KEEP_TOP)
    : items.filter((manifest) => picks.includes(manifest.id));
  if (
    current !== null &&
    !kept.some((m) => m.id === current.id && m.version === current.version)
  ) {
    kept.push(current);
  }
  return kept;
}
