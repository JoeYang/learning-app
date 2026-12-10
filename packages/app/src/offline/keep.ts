import type { Manifest } from "@joes-learning-app/schema";

export interface KeepInput {
  /** The live items, in the order of the items index. */
  readonly items: readonly Manifest[];
  /** The ids of the items that were downloaded (Download was tapped for). */
  readonly picks: readonly string[];
  /** The manifest of the session in progress, if there is one. */
  readonly current: Manifest | null;
}

/**
 * The items to keep on the phone, as manifests. Pure.
 *
 * - The downloads that are still in the index.
 * - Always: the item of the session in progress, at the version that session began with, so
 *   that it can be finished with no signal. It is kept when its session is finished and still
 *   on its done screen too, because Look again reads its file.
 *
 * Each item appears once. The items come first, in the order of the index, and the current
 * item last. Nothing else is kept: there is no top 3.
 */
export function itemsToKeep({ items, picks, current }: KeepInput): Manifest[] {
  const kept = items.filter((manifest) => picks.includes(manifest.id));
  if (
    current !== null &&
    !kept.some((m) => m.id === current.id && m.version === current.version)
  ) {
    kept.push(current);
  }
  return kept;
}
