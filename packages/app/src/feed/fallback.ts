/**
 * The fallback rules: what the app offers when Claude has not set the feed. This module is
 * small and pure on purpose, so that a person can rewrite it. It imports types only, and
 * reads no clock, store, network or randomness.
 *
 * Order of cards (`fallbackOrder`), used when Claude's list is empty or used up:
 *   1. A live item that is already finished is never offered again.
 *   2. Unfinished items of a started track come first. A track is started when any finished
 *      session belongs to it, even when that item is no longer live.
 *   3. Then come the items of tracks not started.
 *   4. Inside each group: oldest published first, then by id.
 *
 * Warm-up questions (`fallbackWarmups`), used when no warm-up was chosen:
 *   1. Only questions of finished items, and never of today's main item.
 *   2. Missed questions first, the most recent miss first. The latest answer to a question
 *      decides: a skip is a miss, a miss answered right later is not one, and the reverse.
 *   3. Then the others, the one seen longest ago first. A question's time is its latest
 *      answer, or the latest finish of its item when it was never answered.
 *   4. Ties keep the order of `questions`. A question listed twice counts once.
 *   5. At most `max` (default 3).
 */
import type {
  DoneItem,
  LiveItem,
  PastAnswer,
  QuestionRef,
  WarmupInput,
} from "./types";

function byAge(a: LiveItem, b: LiveItem): number {
  const diff = Date.parse(a.publishedAt) - Date.parse(b.publishedAt);
  if (diff !== 0) return diff;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function fallbackOrder(
  live: readonly LiveItem[],
  done: readonly DoneItem[],
): string[] {
  const finished = new Set(done.map((d) => d.item));
  const started = new Set(done.map((d) => d.track));
  const open = live.filter((i) => !finished.has(i.id)).sort(byAge);
  return [
    ...open.filter((i) => started.has(i.track)),
    ...open.filter((i) => !started.has(i.track)),
  ].map((i) => i.id);
}

export function fallbackWarmups({
  questions,
  done,
  answers,
  mainItem,
  max = 3,
}: WarmupInput): QuestionRef[] {
  if (max <= 0) return [];
  const finishedAt = new Map<string, number>();
  for (const d of done) {
    const t = Date.parse(d.finishedAt);
    finishedAt.set(d.item, Math.max(finishedAt.get(d.item) ?? t, t));
  }
  const latest = new Map<string, PastAnswer>();
  for (const a of answers) latest.set(`${a.item}\u0000${a.q}`, a);

  const seen = new Set<string>();
  const pool: { ref: QuestionRef; miss: boolean; at: number }[] = [];
  for (const ref of questions) {
    const key = `${ref.item}\u0000${ref.q}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (ref.item === mainItem || !finishedAt.has(ref.item)) continue;
    const answer = latest.get(key);
    pool.push({
      ref,
      miss: answer?.correct === false,
      at:
        answer === undefined
          ? (finishedAt.get(ref.item) ?? 0)
          : Date.parse(answer.at),
    });
  }
  const misses = pool.filter((p) => p.miss).sort((a, b) => b.at - a.at);
  const rest = pool.filter((p) => !p.miss).sort((a, b) => a.at - b.at);
  return [...misses, ...rest].slice(0, max).map((p) => p.ref);
}
