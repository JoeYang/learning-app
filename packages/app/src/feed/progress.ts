import type { ItemsIndex } from "@joes-learning-app/schema";
import type { ContentError } from "../content/source";
import { summarize, type StepScore } from "../session/summary";
import type { Rating, SessionState } from "../session/types";
import type { Catalog } from "../topics/types";
import type { CatalogData, CatalogRoute } from "./catalog";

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
 * For each live item, the server's time (ms) of the latest reset of its topic: the latest
 * `resetAt` among the topic's live items, since a reset starts every item of its topic again.
 * An item in no topic has its own. An item that was never reset, and one that is not live, has
 * no entry.
 */
function resetOfItems(catalog: Catalog): Map<string, number> {
  const resets = new Map<string, number>();
  for (const { phases } of catalog.topics) {
    const items = phases.flatMap((p) => p.items);
    const times = items.flatMap((i) =>
      i.resetAt === null ? [] : [Date.parse(i.resetAt)],
    );
    if (times.length > 0) {
      const latest = Math.max(...times);
      for (const { manifest } of items) resets.set(manifest.id, latest);
    }
  }
  for (const { manifest, resetAt } of catalog.other) {
    if (resetAt !== null) resets.set(manifest.id, Date.parse(resetAt));
  }
  return resets;
}

/**
 * The progress screen from the catalog and this phone's finished sessions. Done and total are
 * the catalog's (the server's, never counted again here). A session counts for the scores
 * when it ended after the latest reset of its topic (or of its item, in no topic); one that
 * ended at the very time of the reset is before it, as on the server. A session of an item
 * that is not live has no topic to know a reset by, and counts. A session that is not finished
 * never counts. The reset is the server's time and the end of a session is this phone's clock:
 * a phone whose clock is off can keep or drop a session near a reset.
 */
export function summarizeProgress(
  finished: readonly SessionState[],
  catalog: Catalog,
): ProgressSummary {
  const resets = resetOfItems(catalog);
  const sessions = finished.filter(
    (s): s is SessionState & { finishedAt: string } =>
      s.finishedAt !== null &&
      Date.parse(s.finishedAt) >
        (resets.get(s.manifest.id) ?? Number.NEGATIVE_INFINITY),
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

/** What the screen draws: the hook's own states, and the summary when both have loaded. */
export type ProgressView =
  | { readonly status: "loading" }
  | {
      readonly status: "failed";
      readonly route: CatalogRoute;
      readonly error: ContentError;
    }
  | {
      readonly status: "ready";
      /** The catalog is the last fetched copy: the screen must say so. */
      readonly fromCopy: boolean;
      readonly progress: ProgressSummary;
    };

/**
 * The state of the screen from the catalog hook and this phone's finished sessions (null while
 * they load). A route that failed is shown as the hook says it, whatever the sessions are;
 * otherwise it is loading until both have loaded.
 */
export function progressView(
  data: CatalogData,
  finished: readonly SessionState[] | null,
): ProgressView {
  if (data.status === "failed") {
    return { status: "failed", route: data.route, error: data.error };
  }
  if (data.status === "loading" || finished === null) {
    return { status: "loading" };
  }
  return {
    status: "ready",
    fromCopy: data.fromCopy,
    progress: summarizeProgress(finished, data.catalog),
  };
}
