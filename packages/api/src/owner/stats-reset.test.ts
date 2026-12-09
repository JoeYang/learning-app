import { randomUUID } from "node:crypto";
import {
  ownerItemSchema,
  studyEventSchema,
  type StudyEvent,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import type { ItemRecord } from "../store";
import { sampleManifest } from "../testing/sample";
import { itemStats } from "./stats";

const record = (id: string): ItemRecord => ({
  manifest: sampleManifest({ id }),
  publishedAt: "2026-12-04T08:00:00.000Z",
  retiredAt: null,
});

/** An event of the item `a-1`, received at `09:<minute>` by the server. */
function event(
  type: StudyEvent["type"],
  minute: number,
  over: Record<string, unknown> = {},
): StudyEvent {
  const data =
    type === "answer"
      ? { q: "q-1", choice: 0, correct: true, firstTry: true, step: "main" }
      : type === "rating"
        ? { rating: "too-hard" }
        : type === "progress"
          ? { at: 1, of: 3 }
          : {};
  return studyEventSchema.parse({
    id: randomUUID(),
    type,
    item: "a-1",
    session: randomUUID(),
    at: "2026-12-04T09:00:00.000Z",
    received: `2026-12-04T09:${String(minute).padStart(2, "0")}:00.000Z`,
    data,
    ...over,
  });
}

const statsOf = (events: StudyEvent[]) => {
  const [item] = itemStats([record("a-1")], events);
  if (item === undefined) {
    throw new Error("no item");
  }
  return item;
};

describe("itemStats shows the resets of an item", () => {
  it("has no reset time and no resets for an item never reset", () => {
    const item = statsOf([event("done", 1)]);
    expect([item.resetAt, item.scores.resets]).toEqual([null, 0]);
  });

  it("counts every reset, and gives the server's time of the latest, whatever the order", () => {
    const item = statsOf([
      event("reset", 30),
      event("reset", 10),
      event("reset", 20),
    ]);
    expect([item.resetAt, item.scores.resets]).toEqual([
      "2026-12-04T09:30:00.000Z",
      3,
    ]);
    expect(ownerItemSchema.safeParse(item).success).toBe(true);
  });

  it("takes the server's time of a reset, not its `at`", () => {
    const item = statsOf([
      event("reset", 10, { at: "2026-12-31T00:00:00.000Z" }),
      event("reset", 20, { at: "2026-12-01T00:00:00.000Z" }),
    ]);
    expect(item.resetAt).toBe("2026-12-04T09:20:00.000Z");
  });

  it("does not take a reset for studying: it moves no studied time and adds no session", () => {
    const item = statsOf([event("reset", 5), event("answer", 10)]);
    expect([item.firstStudiedAt, item.lastStudiedAt]).toEqual([
      "2026-12-04T09:10:00.000Z",
      "2026-12-04T09:10:00.000Z",
    ]);
    expect(item.scores.sessions).toBe(1);
    const later = statsOf([event("answer", 10), event("reset", 50)]);
    expect(later.lastStudiedAt).toBe("2026-12-04T09:10:00.000Z");
  });

  it("gives an item with only resets no studied times", () => {
    const item = statsOf([event("reset", 5)]);
    expect([item.firstStudiedAt, item.lastStudiedAt]).toEqual([null, null]);
    expect(item.scores.sessions).toBe(0);
  });
});

describe("itemStats counts the scores after the latest reset", () => {
  const zero = {
    answers: 0,
    correct: 0,
    firstTryCorrect: 0,
    sessions: 0,
    done: 0,
    lastRating: null,
  };

  it("counts nothing from before the reset: answers, done, sessions and the rating start again", () => {
    const item = statsOf([
      event("answer", 1),
      event("done", 2),
      event("rating", 3),
      event("reset", 10),
    ]);
    expect(item.scores).toEqual({ ...zero, resets: 1 });
  });

  it("counts what the server got after the reset", () => {
    const session = "11111111-1111-4111-8111-111111111111";
    const item = statsOf([
      event("answer", 1),
      event("reset", 10),
      event("answer", 11, { session }),
      event("answer", 12, {
        session,
        data: {
          q: "q-1",
          choice: 1,
          correct: false,
          firstTry: false,
          step: "main",
        },
      }),
      event("done", 13, { session }),
      event("rating", 14, { session, data: { rating: "too-easy" } }),
    ]);
    expect(item.scores).toEqual({
      answers: 2,
      correct: 1,
      firstTryCorrect: 1,
      sessions: 1,
      done: 1,
      lastRating: "too-easy",
      resets: 1,
    });
  });

  it("orders by the server's time: an event with an `at` before the reset that came after it counts", () => {
    const item = statsOf([
      event("reset", 10, { at: "2026-12-04T09:10:00.000Z" }),
      event("done", 20, { at: "2026-12-04T09:05:00.000Z" }),
    ]);
    expect(item.scores.done).toBe(1);
  });

  it("takes an event in the reset's own millisecond as before it, as the progress row does", () => {
    const item = statsOf([event("reset", 10), event("done", 10)]);
    expect(item.scores.done).toBe(0);
  });

  it("counts after the latest of several resets only", () => {
    const item = statsOf([
      event("reset", 10),
      event("done", 15),
      event("reset", 20),
      event("done", 25),
    ]);
    expect([item.scores.done, item.scores.resets, item.resetAt]).toEqual([
      1,
      2,
      "2026-12-04T09:20:00.000Z",
    ]);
  });

  it("keeps the studied times of the whole history, before the reset too", () => {
    const item = statsOf([
      event("answer", 1),
      event("reset", 10),
      event("answer", 20),
    ]);
    expect([item.firstStudiedAt, item.lastStudiedAt]).toEqual([
      "2026-12-04T09:01:00.000Z",
      "2026-12-04T09:20:00.000Z",
    ]);
  });

  it("does not depend on the order of the events", () => {
    const events = [
      event("answer", 1),
      event("reset", 10),
      event("done", 11),
      event("rating", 12),
      event("reset", 5),
    ];
    const forward = statsOf(events);
    expect(statsOf([...events].reverse())).toEqual(forward);
    expect(forward.scores).toMatchObject({ done: 1, answers: 0, resets: 2 });
  });

  it("counts the resets of one item only, and not another's", () => {
    const other = event("reset", 10, { item: "b-1" });
    const item = statsOf([event("done", 5), other]);
    expect([item.scores.done, item.scores.resets, item.resetAt]).toEqual([
      1,
      0,
      null,
    ]);
  });
});
