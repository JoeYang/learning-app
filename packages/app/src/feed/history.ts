import type { ItemsIndex } from "@joes-learning-app/schema";
import type { SessionState } from "../session/types";
import type { DoneItem, LiveItem, PastAnswer, QuestionRef } from "./types";

/**
 * What the finished sessions say, in the shapes the fallback rules read: one `DoneItem` for
 * each session, and one `PastAnswer` for each answer, stamped with the finish of its session.
 * Both lists are oldest first. `listFinished` gives newest first, so this sorts by finish time.
 */
export function fromSessions(finished: readonly SessionState[]): {
  done: DoneItem[];
  answers: PastAnswer[];
} {
  const ordered = finished
    .flatMap((s) => (s.finishedAt === null ? [] : [{ s, at: s.finishedAt }]))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const done: DoneItem[] = [];
  const answers: PastAnswer[] = [];
  for (const { s, at } of ordered) {
    done.push({ item: s.manifest.id, track: s.manifest.track, finishedAt: at });
    for (const a of s.answers) {
      answers.push({ item: a.item, q: a.q, correct: a.correct, at });
    }
  }
  return { done, answers };
}

/** The live items of the index. */
export function liveItems(index: ItemsIndex): LiveItem[] {
  return index.items.map((i) => ({
    id: i.manifest.id,
    track: i.manifest.track,
    publishedAt: i.publishedAt,
  }));
}

/** Every question of every live item, in index order, then manifest order. */
export function questionsOf(index: ItemsIndex): QuestionRef[] {
  return index.items.flatMap((i) =>
    (i.manifest.questions ?? []).map((q) => ({ item: i.manifest.id, q: q.id })),
  );
}
