import type { Manifest } from "@joes-learning-app/schema";
import type { Card } from "../feed/card";

/** How many sessions are saved at each open when auto-save is on. */
export const KEEP_TOP = 3;

export interface KeepInput {
  /** Today's cards, in order. */
  readonly cards: readonly Card[];
  /** The ids of the items that the Save button was tapped for. */
  readonly picks: readonly string[];
  /** True: keep the top cards. False: keep only the picks. */
  readonly autoSave: boolean;
  /** The manifest of the session in progress, if there is one. */
  readonly current: Manifest | null;
}

/**
 * The items to keep on the phone, as manifests. Pure.
 *
 * - Auto-save on: the first `KEEP_TOP` cards.
 * - Auto-save off: the picks that are still in the feed (still a card).
 * - Always: the item of the session in progress, at the version that session began with, so
 *   that it can be finished with no signal.
 *
 * Each item appears once. The cards come first, in their order, and the current item last.
 */
export function itemsToKeep({
  cards,
  picks,
  autoSave,
  current,
}: KeepInput): Manifest[] {
  const chosen = autoSave
    ? cards.slice(0, KEEP_TOP)
    : cards.filter((card) => picks.includes(card.manifest.id));
  const kept = chosen.map((card) => card.manifest);
  if (
    current !== null &&
    !kept.some((m) => m.id === current.id && m.version === current.version)
  ) {
    kept.push(current);
  }
  return kept;
}
