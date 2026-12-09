import type { ItemsIndex } from "@joes-learning-app/schema";
import { summarize, type StepScore } from "../session/summary";
import type { Rating, SessionState } from "../session/types";
import type { Catalog } from "../topics/types";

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

/**
 * One row of the topic list: the done and total of a topic (or of the items in no topic) as the
 * topic model counts them, from the server's progress and the outbox. `id` is null for "Other".
 */
export interface TopicProgress {
  readonly id: string | null;
  readonly title: string;
  readonly done: number;
  readonly total: number;
}

/**
 * What the progress screen shows. The topics come from the catalog (the server). The sessions,
 * minutes, scores and ratings come from this phone's own sessions, and count only those that
 * ended after the latest reset of their topic.
 */
export interface ProgressSummary {
  readonly topics: readonly TopicProgress[];
  /** This phone's finished sessions that count: a reset leaves out the ones before it. */
  readonly sessions: number;
  readonly minutes: number;
  /** The last `RECENT_MAX` of them, newest first. */
  readonly recent: readonly RecentSession[];
}

/**
 * The progress screen from the catalog and this phone's finished sessions. Done and total are
 * the catalog's (the server's, never counted again here). The sessions, minutes, scores and
 * ratings are this phone's finished sessions; one that is not finished never counts.
 */
export function summarizeProgress(
  finished: readonly SessionState[],
  catalog: Catalog,
): ProgressSummary {
  const sessions = finished.filter(
    (s): s is SessionState & { finishedAt: string } => s.finishedAt !== null,
  );
  const newestFirst = [...sessions].sort(
    (a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt),
  );
  const topics: TopicProgress[] = catalog.topics.map((t) => ({
    id: t.topic.id,
    title: t.topic.title,
    done: t.done,
    total: t.total,
  }));
  if (catalog.other.length > 0) {
    topics.push({
      id: null,
      title: "Other",
      done: catalog.other.filter((i) => i.done).length,
      total: catalog.other.length,
    });
  }
  return {
    topics,
    sessions: sessions.length,
    minutes: sessions.reduce((sum, s) => sum + (summarize(s).minutes ?? 0), 0),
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
