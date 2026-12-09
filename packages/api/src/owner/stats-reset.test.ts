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
    const item = statsOf([
      event("reset", 5),
      event("answer", 10),
      event("reset", 50),
    ]);
    expect([item.firstStudiedAt, item.lastStudiedAt]).toEqual([
      "2026-12-04T09:10:00.000Z",
      "2026-12-04T09:10:00.000Z",
    ]);
    expect(item.scores.sessions).toBe(1);
  });

  it("gives an item with only resets no studied times", () => {
    const item = statsOf([event("reset", 5)]);
    expect([item.firstStudiedAt, item.lastStudiedAt]).toEqual([null, null]);
    expect(item.scores.sessions).toBe(0);
  });
});
