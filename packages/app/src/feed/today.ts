import type { Feed, ItemsIndex } from "@joes-learning-app/schema";
import { CHECK_MAX } from "../session/plan";
import type { SessionState } from "../session/types";
import type { Card } from "./card";
import { fallbackOrder, fallbackWarmups } from "./fallback";
import { fromSessions, liveItems, questionsOf } from "./history";
import type { QuestionRef } from "./types";

function cardOf(
  itemId: string,
  position: number,
  why: string | null,
  source: Card["source"],
  feed: Feed,
  index: ItemsIndex,
  finished: readonly SessionState[],
): Card | null {
  const manifest = index.items.find((i) => i.manifest.id === itemId)?.manifest;
  if (manifest === undefined) return null;
  const warmups = warmupsFor(itemId, feed, index, finished);
  const checkCount =
    manifest.kind === "quiz"
      ? 0
      : Math.min(CHECK_MAX, (manifest.questions ?? []).length);
  return {
    manifest,
    position,
    why,
    source,
    warmups,
    warmupCount: warmups.length,
    checkCount,
    minutes:
      manifest.minutes +
      (warmups.length > 0 ? 2 : 0) +
      (checkCount > 0 ? 2 : 0),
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
      add(
        cardOf(
          e.item,
          cards.length + 1,
          e.why,
          "claude",
          feed,
          index,
          finished,
        ),
      );
    }
    return cards;
  }
  const { done } = fromSessions(finished);
  for (const id of fallbackOrder(liveItems(index), done)) {
    add(cardOf(id, cards.length + 1, null, "app", feed, index, finished));
  }
  return cards;
}

/**
 * The warm-up questions of a session on `itemId`: those of its feed entry that resolve (the
 * item is in the index and has the question, repeats left out). When there is no entry, or it
 * lists none or none resolve, the fallback picks them.
 */
export function warmupsFor(
  itemId: string,
  feed: Feed,
  index: ItemsIndex,
  finished: readonly SessionState[],
): QuestionRef[] {
  const entry = feed.entries.find((e) => e.item === itemId);
  const refs: QuestionRef[] = [];
  for (const ref of entry?.warmup ?? []) {
    const has = index.items.some(
      (i) =>
        i.manifest.id === ref.item &&
        (i.manifest.questions ?? []).some((q) => q.id === ref.q),
    );
    if (has && !refs.some((r) => r.item === ref.item && r.q === ref.q)) {
      refs.push({ item: ref.item, q: ref.q });
    }
  }
  if (refs.length > 0) return refs;
  const { done, answers } = fromSessions(finished);
  return fallbackWarmups({
    questions: questionsOf(index),
    done,
    answers,
    mainItem: itemId,
  });
}
