import type { Feed, ItemsIndex } from "@joes-learning-app/schema";
import { CHECK_MAX } from "../session/plan";
import type { SessionState } from "../session/types";
import type { Card } from "./card";
import { fallbackOrder } from "./fallback";
import { fromSessions, liveItems } from "./history";

function cardOf(
  itemId: string,
  position: number,
  why: string | null,
  source: Card["source"],
  index: ItemsIndex,
): Card | null {
  const manifest = index.items.find((i) => i.manifest.id === itemId)?.manifest;
  if (manifest === undefined) return null;
  const checkCount =
    manifest.kind === "quiz"
      ? 0
      : Math.min(CHECK_MAX, (manifest.questions ?? []).length);
  return {
    manifest,
    position,
    why,
    source,
    checkCount,
    minutes: manifest.minutes + (checkCount > 0 ? 2 : 0),
  };
}

/**
 * Today's cards. Claude's entries come by rank, without those whose item is not in the index
 * and those finished under this feed version. When none is left (version 0, an empty list, or
 * all done), the app's own order, `fallbackOrder`, takes over, with no reason.
 */
export function todayCards(
  feed: Feed,
  index: ItemsIndex,
  finished: readonly SessionState[],
): Card[] {
  const doneHere = new Set(
    finished
      .filter((s) => s.feedVersion === feed.version)
      .map((s) => s.manifest.id),
  );
  const claude = [...feed.entries]
    .sort((a, b) => a.rank - b.rank)
    .filter(
      (e) =>
        index.items.some((i) => i.manifest.id === e.item) &&
        !doneHere.has(e.item),
    );
  const cards: Card[] = [];
  const add = (card: Card | null) => {
    if (card !== null) cards.push(card);
  };
  if (claude.length > 0) {
    for (const e of claude) {
      add(cardOf(e.item, cards.length + 1, e.why, "claude", index));
    }
    return cards;
  }
  const { done } = fromSessions(finished);
  for (const id of fallbackOrder(liveItems(index), done)) {
    add(cardOf(id, cards.length + 1, null, "app", index));
  }
  return cards;
}
