import type { OwnerItem, StudyEvent } from "@joes-learning-app/schema";
import type { ItemRecord } from "../store";

/** What the events of one item add up to, while they are read. */
interface Tally {
  first: string | null;
  last: string | null;
  answers: number;
  correct: number;
  firstTryCorrect: number;
  done: number;
  sessions: Set<string>;
  /** The latest rating event: its server time and id (which orders two at the same time), and its value. */
  rating: { key: string; value: OwnerItem["scores"]["lastRating"] } | null;
  resets: number;
  /** The server's time of the latest reset. */
  resetAt: string | null;
}

function emptyTally(): Tally {
  return {
    first: null,
    last: null,
    answers: 0,
    correct: 0,
    firstTryCorrect: 0,
    done: 0,
    sessions: new Set(),
    rating: null,
    resets: 0,
    resetAt: null,
  };
}

/**
 * Adds up the results of every item: the times of its first and last event and what was
 * answered (design 5.4, `list_items`). A pure function of the items and of all the
 * events, whatever their order; an event of an item that is not in the list is ignored.
 * Times are the server's `received`, so that a phone's clock cannot change them. The
 * events of every version of an item count, and so do the events of a retired one.
 *
 * The scores count only what the server got after the item's latest reset, as its progress
 * row does: an event in the reset's own millisecond is taken as before it. The studied times
 * keep the whole history. So the resets are found first, and the events are read again.
 */
export function itemStats(
  items: readonly ItemRecord[],
  events: readonly StudyEvent[],
): OwnerItem[] {
  const tallies = new Map<string, Tally>();
  for (const { manifest } of items) {
    tallies.set(manifest.id, emptyTally());
  }
  // Times are 24-character UTC texts, so that text order is time order.
  for (const event of events) {
    const tally = tallies.get(event.item);
    if (tally !== undefined && event.type === "reset") {
      tally.resets += 1;
      if (tally.resetAt === null || event.received > tally.resetAt) {
        tally.resetAt = event.received;
      }
    }
  }
  for (const event of events) {
    const tally = tallies.get(event.item);
    // A reset is the server's, not studying: it has no session of a phone, and no studied time.
    if (tally === undefined || event.type === "reset") {
      continue;
    }
    if (tally.first === null || event.received < tally.first) {
      tally.first = event.received;
    }
    if (tally.last === null || event.received > tally.last) {
      tally.last = event.received;
    }
    if (tally.resetAt !== null && !(event.received > tally.resetAt)) {
      continue;
    }
    tally.sessions.add(event.session);
    switch (event.type) {
      case "answer":
        tally.answers += 1;
        if (event.data.correct) {
          tally.correct += 1;
          if (event.data.firstTry) {
            tally.firstTryCorrect += 1;
          }
        }
        break;
      case "done":
        tally.done += 1;
        break;
      case "rating": {
        const key = `${event.received}#${event.id}`;
        if (tally.rating === null || key > tally.rating.key) {
          tally.rating = { key, value: event.data.rating };
        }
        break;
      }
      case "progress":
        break;
    }
  }
  return items.map(({ manifest, publishedAt, retiredAt }): OwnerItem => {
    const tally = tallies.get(manifest.id) ?? emptyTally();
    return {
      id: manifest.id,
      version: manifest.version,
      title: manifest.title,
      track: manifest.track,
      kind: manifest.kind,
      retired: retiredAt !== null,
      publishedAt,
      retiredAt,
      firstStudiedAt: tally.first,
      lastStudiedAt: tally.last,
      resetAt: tally.resetAt,
      scores: {
        answers: tally.answers,
        correct: tally.correct,
        firstTryCorrect: tally.firstTryCorrect,
        sessions: tally.sessions.size,
        done: tally.done,
        lastRating: tally.rating?.value ?? null,
        resets: tally.resets,
      },
    };
  });
}
