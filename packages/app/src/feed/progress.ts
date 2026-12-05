import type { ItemsIndex } from "@joes-learning-app/schema";
import { summarize, type StepScore } from "../session/summary";
import type { Rating, SessionState } from "../session/types";

/** How many sessions the progress screen lists. */
export const RECENT_MAX = 10;

export interface TrackProgress {
  readonly track: string;
  /** Live items of the track that were finished at least once. */
  readonly done: number;
  /** Live items of the track. */
  readonly total: number;
}

export interface RecentSession {
  readonly id: string;
  readonly item: string;
  readonly title: string;
  readonly finishedAt: string;
  readonly scores: readonly StepScore[];
  readonly rating: Rating | null;
}

export interface Progress {
  /** Every finished session on this phone, a retired item's included. */
  readonly sessions: number;
  readonly minutes: number;
  /** The tracks of the live items, in the order of the index. */
  readonly tracks: readonly TrackProgress[];
  /** The last `RECENT_MAX` sessions, newest first. */
  readonly recent: readonly RecentSession[];
}

/**
 * What the progress screen shows, from the finished sessions of this phone and the live items.
 * A session of an item that is no longer live still counts in `sessions` and `minutes`, and in
 * `recent`, but no track lists it: the tracks count live items only.
 */
export function progressOf(
  finished: readonly SessionState[],
  index: ItemsIndex,
): Progress {
  const sessions = finished.filter(
    (s): s is SessionState & { finishedAt: string } => s.finishedAt !== null,
  );
  const newestFirst = [...sessions].sort(
    (a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt),
  );
  const doneIds = new Set(sessions.map((s) => s.manifest.id));
  const byTrack = new Map<string, { done: number; total: number }>();
  for (const { manifest } of index.items) {
    const row = byTrack.get(manifest.track) ?? { done: 0, total: 0 };
    row.total += 1;
    if (doneIds.has(manifest.id)) row.done += 1;
    byTrack.set(manifest.track, row);
  }
  return {
    sessions: sessions.length,
    minutes: sessions.reduce((sum, s) => sum + (summarize(s).minutes ?? 0), 0),
    tracks: [...byTrack].map(([track, row]) => ({ track, ...row })),
    recent: newestFirst.slice(0, RECENT_MAX).map((s) => ({
      id: s.id,
      item: s.manifest.id,
      title: s.manifest.title,
      finishedAt: s.finishedAt,
      scores: summarize(s).scores.filter((score) => score.asked > 0),
      rating: s.rating,
    })),
  };
}
