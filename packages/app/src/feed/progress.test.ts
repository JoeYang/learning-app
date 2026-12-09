import type {
  ProgressEntry,
  TopicsIndexEntry,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { ContentError } from "../content/source";
import type { SessionAnswer, SessionState } from "../session/types";
import { deckManifest, quizManifest, sessionState } from "../testing/fixtures";
import { buildCatalog } from "../topics/model";
import type { Catalog, CatalogInput } from "../topics/types";
import type { CatalogData } from "./catalog";
import {
  progressOf,
  progressView,
  RECENT_MAX,
  summarizeProgress,
} from "./progress";

const index = {
  items: [
    { manifest: quizManifest(), publishedAt: "2026-12-01T00:00:00.000Z" },
    { manifest: deckManifest(), publishedAt: "2026-12-02T00:00:00.000Z" },
    {
      manifest: quizManifest({ id: "other-quiz", track: "Other track" }),
      publishedAt: "2026-12-03T00:00:00.000Z",
    },
  ],
};

const right = (q: string): SessionAnswer => ({
  step: "main",
  item: "strategy-quiz",
  q,
  choice: 0,
  correct: true,
  firstTry: true,
  slide: null,
});

/** A finished quiz session that took 7 minutes, finished at the given hour of 4 December. */
const quizDone = (hour: number, over: object = {}) =>
  sessionState({
    manifest: quizManifest(),
    step: "done",
    startedAt: `2026-12-04T${String(hour - 1).padStart(2, "0")}:53:00.000Z`,
    finishedAt: `2026-12-04T${String(hour).padStart(2, "0")}:00:00.000Z`,
    answers: [right("s-1")],
    ...over,
  });

describe("progressOf", () => {
  it("is empty for an empty history, with the tracks of the live items at 0", () => {
    expect(progressOf([], index)).toEqual({
      sessions: 0,
      minutes: 0,
      tracks: [
        { track: "Java design patterns", done: 0, total: 2 },
        { track: "Other track", done: 0, total: 1 },
      ],
      recent: [],
    });
  });

  it("counts a session of a retired item in the totals, not in the tracks", () => {
    const retired = quizDone(10, {
      manifest: quizManifest({ id: "retired-quiz", track: "Gone track" }),
    });
    const result = progressOf([retired], index);
    expect(result.sessions).toBe(1);
    expect(result.minutes).toBe(7);
    expect(result.tracks.map((t) => t.track)).not.toContain("Gone track");
    expect(result.tracks.every((t) => t.done === 0)).toBe(true);
    expect(result.recent[0]?.item).toBe("retired-quiz");
  });

  it("counts the items done of the live items for each track, an item once", () => {
    const result = progressOf([quizDone(9), quizDone(11)], index);
    expect(result.sessions).toBe(2);
    expect(result.minutes).toBe(14);
    expect(result.tracks).toEqual([
      { track: "Java design patterns", done: 1, total: 2 },
      { track: "Other track", done: 0, total: 1 },
    ]);
  });

  it("keeps only the last 10 sessions, newest first, with scores and rating", () => {
    const many = Array.from({ length: 12 }, (_, n) =>
      quizDone(n + 10, {
        id: `6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a${String(n).padStart(2, "0")}`,
        rating: n === 11 ? "about-right" : null,
      }),
    );
    const result = progressOf(many, index);
    expect(RECENT_MAX).toBe(10);
    expect(result.sessions).toBe(12);
    expect(result.recent).toHaveLength(10);
    expect(result.recent[0]?.finishedAt).toBe("2026-12-04T21:00:00.000Z");
    expect(result.recent[0]?.rating).toBe("about-right");
    expect(result.recent[0]?.scores).toEqual([
      { step: "main", asked: 1, right: 1 },
    ]);
    expect(result.recent[9]?.finishedAt).toBe("2026-12-04T12:00:00.000Z");
  });
});

const PUBLISHED = "2026-12-01T00:00:00.000Z";
/** The server's time of the reset in these tests, and a time before it and one after it. */
const RESET = "2026-12-06T10:00:00.000Z";
const BEFORE = "2026-12-06T09:00:00.000Z";
const AFTER = "2026-12-06T11:00:00.000Z";

const quizzes = (...ids: string[]) => ({
  items: ids.map((id) => ({
    manifest: quizManifest({ id, title: `Item ${id}` }),
    publishedAt: PUBLISHED,
  })),
});

const topicOf = (id: string, ids: string[]): TopicsIndexEntry => ({
  topic: {
    id,
    version: 1,
    title: `Topic ${id}`,
    summary: "About it.",
    screen: "phone",
    phases: [{ title: "One", items: ids }],
  },
  publishedAt: PUBLISHED,
});

/** The server's progress of an item: `done` dones since the reset at `resetAt`. */
const entry = (
  item: string,
  done: number,
  resetAt: string | null = null,
): ProgressEntry => ({
  item,
  done,
  lastDoneAt: done === 0 ? null : AFTER,
  resetAt,
});

/** Items a and b in topic t-1, c in topic t-2, d in no topic. */
const catalogOf = (over: Partial<CatalogInput> = {}): Catalog =>
  buildCatalog({
    items: quizzes("a", "b", "c", "d"),
    topics: { topics: [topicOf("t-1", ["a", "b"]), topicOf("t-2", ["c"])] },
    progress: { progress: [] },
    waitingDone: [],
    current: null,
    ...over,
  });

let made = 0;
/** A finished session of `item` that took 7 minutes and ended at `end`. */
const finishedAt = (item: string, end: string, over: object = {}) =>
  sessionState({
    id: `6f1c2b3a-4d5e-4f60-8a7b-${String(++made).padStart(12, "0")}`,
    manifest: quizManifest({ id: item, title: `Item ${item}` }),
    step: "done",
    startedAt: new Date(Date.parse(end) - 7 * 60_000).toISOString(),
    finishedAt: end,
    answers: [{ ...right("s-1"), item }],
    ...over,
  });

const recentItems = (
  finished: readonly SessionState[],
  catalog: Catalog = catalogOf(),
) => summarizeProgress(finished, catalog).recent.map((r) => r.item);

describe("summarizeProgress: done and total from the server", () => {
  it("counts an item done on another device as done, with no local session for it (other device)", () => {
    const catalog = catalogOf({
      progress: { progress: [entry("a", 1, RESET)] },
    });
    const result = summarizeProgress([finishedAt("c", AFTER)], catalog);
    expect(result.topics).toEqual([
      { id: "t-1", title: "Topic t-1", done: 1, total: 2 },
      { id: "t-2", title: "Topic t-2", done: 0, total: 1 },
      { id: null, title: "Other", done: 0, total: 1 },
    ]);
  });

  it("does not count a local session as done: only the server's progress or the outbox does", () => {
    const result = summarizeProgress([finishedAt("a", AFTER)], catalogOf());
    expect(result.topics.map((t) => t.done)).toEqual([0, 0, 0]);
    expect(result.sessions).toBe(1);
  });

  it("counts a done that waits in the outbox", () => {
    const result = summarizeProgress([], catalogOf({ waitingDone: ["c"] }));
    expect(result.topics.map((t) => t.done)).toEqual([0, 1, 0]);
  });

  it("with no local sessions still shows done and total from the server, and empty scores (no local sessions)", () => {
    const result = summarizeProgress(
      [],
      catalogOf({
        progress: { progress: [entry("a", 2), entry("b", 1), entry("d", 1)] },
      }),
    );
    expect(result.topics).toEqual([
      { id: "t-1", title: "Topic t-1", done: 2, total: 2 },
      { id: "t-2", title: "Topic t-2", done: 0, total: 1 },
      { id: null, title: "Other", done: 1, total: 1 },
    ]);
    expect(result).toMatchObject({ sessions: 0, minutes: 0, recent: [] });
  });

  it("lists the items in no topic as Other, last, and has no Other row when there are none", () => {
    expect(summarizeProgress([], catalogOf()).topics.at(-1)).toEqual({
      id: null,
      title: "Other",
      done: 0,
      total: 1,
    });
    const all = catalogOf({
      topics: { topics: [topicOf("t-1", ["a", "b", "c", "d"])] },
    });
    expect(summarizeProgress([], all).topics.map((t) => t.id)).toEqual(["t-1"]);
  });

  it("keeps a topic with no live item as 0 of 0", () => {
    const catalog = catalogOf({
      topics: { topics: [topicOf("t-1", ["gone"])] },
    });
    expect(summarizeProgress([], catalog).topics[0]).toEqual({
      id: "t-1",
      title: "Topic t-1",
      done: 0,
      total: 0,
    });
  });

  it("has no topic row for an empty catalog", () => {
    const empty = buildCatalog({
      items: { items: [] },
      topics: { topics: [] },
      progress: { progress: [] },
      waitingDone: [],
      current: null,
    });
    expect(summarizeProgress([], empty)).toEqual({
      topics: [],
      sessions: 0,
      minutes: 0,
      recent: [],
    });
  });
});

describe("summarizeProgress: sessions after a reset", () => {
  const reset = catalogOf({
    progress: { progress: [entry("a", 0, RESET), entry("b", 1, RESET)] },
  });

  it("drops the sessions from before a reset topic's latest reset, from the scores, the ratings, the count and the minutes (reset topic)", () => {
    const result = summarizeProgress(
      [
        finishedAt("a", BEFORE, { rating: "too-hard" }),
        finishedAt("b", AFTER, { rating: "about-right" }),
      ],
      reset,
    );
    expect(result.sessions).toBe(1);
    expect(result.minutes).toBe(7);
    expect(result.recent.map((r) => [r.item, r.rating])).toEqual([
      ["b", "about-right"],
    ]);
    // The done count is the server's, whatever the local sessions say.
    expect(result.topics[0]).toMatchObject({ id: "t-1", done: 1, total: 2 });
  });

  it("uses the latest reset of the topic's items for an item with no reset of its own (reset topic)", () => {
    const catalog = catalogOf({
      progress: { progress: [entry("a", 0, RESET)] },
    });
    expect(
      recentItems([finishedAt("b", BEFORE), finishedAt("b", AFTER)], catalog),
    ).toHaveLength(1);
  });

  it("takes a session finished at the very time of the reset as before it", () => {
    expect(recentItems([finishedAt("a", RESET)], reset)).toEqual([]);
  });

  it("keeps the sessions of a topic that was not reset, and of an item in no topic", () => {
    expect(
      recentItems([finishedAt("c", BEFORE), finishedAt("d", BEFORE)], reset),
    ).toHaveLength(2);
  });

  it("uses an item's own reset for an item in no topic", () => {
    const catalog = catalogOf({
      progress: { progress: [entry("d", 0, RESET)] },
    });
    expect(
      recentItems([finishedAt("d", BEFORE), finishedAt("d", AFTER)], catalog),
    ).toHaveLength(1);
  });

  it("keeps a session of an item that is no longer live: no topic of it is known", () => {
    const result = summarizeProgress([finishedAt("gone", BEFORE)], reset);
    expect(result.sessions).toBe(1);
    expect(result.topics.map((t) => t.total)).toEqual([2, 1, 1]);
  });

  it("leaves out a session that is not finished", () => {
    const unfinished = sessionState({
      manifest: quizManifest({ id: "a" }),
      finishedAt: null,
    });
    expect(recentItems([unfinished])).toEqual([]);
  });

  it("keeps the last 10 sessions, newest first, with their scores and rating", () => {
    const many = Array.from({ length: 12 }, (_, n) =>
      finishedAt(
        "c",
        `2026-12-07T${String(n + 10).padStart(2, "0")}:00:00.000Z`,
        { rating: n === 11 ? "about-right" : null },
      ),
    );
    const result = summarizeProgress(many, catalogOf());
    expect(result.sessions).toBe(12);
    expect(result.minutes).toBe(84);
    expect(result.recent).toHaveLength(RECENT_MAX);
    expect(result.recent[0]).toMatchObject({
      finishedAt: "2026-12-07T21:00:00.000Z",
      rating: "about-right",
      scores: [{ step: "main", asked: 1, right: 1 }],
    });
    expect(result.recent[9]?.finishedAt).toBe("2026-12-07T12:00:00.000Z");
  });
});

describe("progressView", () => {
  const ready: CatalogData = {
    status: "ready",
    catalog: catalogOf(),
    fromCopy: false,
  };

  it("is the failed state of the hook, with the route and the error, when a route fails (route fails)", () => {
    const error = new ContentError(
      "status",
      "The progress could not be loaded.",
      { status: 503 },
    );
    const failed: CatalogData = { status: "failed", route: "progress", error };
    expect(progressView(failed, [])).toEqual({
      status: "failed",
      route: "progress",
      error,
    });
    // The sessions do not matter: nothing of a half-loaded catalog is shown.
    expect(progressView(failed, null).status).toBe("failed");
    expect(progressView(failed, [finishedAt("a", AFTER)]).status).toBe(
      "failed",
    );
  });

  it("is loading while the catalog or the sessions load", () => {
    expect(progressView({ status: "loading" }, [])).toEqual({
      status: "loading",
    });
    expect(progressView({ status: "loading" }, null)).toEqual({
      status: "loading",
    });
    expect(progressView(ready, null)).toEqual({ status: "loading" });
  });

  it("is ready with the summary, and says when the catalog was the copy", () => {
    const sessions = [finishedAt("c", AFTER)];
    expect(progressView(ready, sessions)).toEqual({
      status: "ready",
      fromCopy: false,
      progress: summarizeProgress(sessions, ready.catalog),
    });
    expect(progressView({ ...ready, fromCopy: true }, sessions)).toMatchObject({
      status: "ready",
      fromCopy: true,
    });
  });
});
