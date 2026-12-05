import { describe, expect, it } from "vitest";
import type { SessionAnswer } from "../session/types";
import { deckManifest, quizManifest, sessionState } from "../testing/fixtures";
import { progressOf, RECENT_MAX } from "./progress";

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
    warmup: [],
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
