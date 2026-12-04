import type { StudyEvent } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { summarize } from "./results-summary";
import {
  answerEvent,
  doneEvent,
  idN,
  minutesPast9,
  progressEvent,
  ratingEvent,
} from "./testing/events";

describe("summarize", () => {
  const events: StudyEvent[] = [
    answerEvent({
      id: idN(1),
      received: "2026-12-03T10:00:00.000Z",
      session: "11111111-1111-4111-8111-111111111111",
      correct: true,
      firstTry: true,
    }),
    answerEvent({
      id: idN(2),
      received: "2026-12-03T10:01:00.000Z",
      session: "11111111-1111-4111-8111-111111111111",
      correct: true,
      firstTry: false,
    }),
    answerEvent({
      id: idN(3),
      received: "2026-12-04T08:00:00.000Z",
      session: "22222222-2222-4222-8222-222222222222",
      item: "java-observer-deck",
      correct: false,
      firstTry: false,
    }),
    doneEvent({
      id: idN(4),
      received: "2026-12-04T08:05:00.000Z",
      session: "22222222-2222-4222-8222-222222222222",
      item: "java-observer-deck",
    }),
    ratingEvent({
      id: idN(5),
      received: "2026-12-04T08:06:00.000Z",
      session: "22222222-2222-4222-8222-222222222222",
      item: "java-observer-deck",
      rating: "too-hard",
    }),
    ratingEvent({
      id: idN(6),
      received: "2026-12-04T08:07:00.000Z",
      rating: "too-hard",
    }),
    progressEvent({ id: idN(7), received: "2026-12-04T08:08:00.000Z" }),
  ];

  it("counts the events, the sessions, the range of dates, the answers, the ratings and the items", () => {
    expect(summarize(events, 20, "results/events.jsonl").split("\n")).toEqual([
      "7 new events → results/events.jsonl (20 events in the file)",
      "sessions: 2",
      "received: 2026-12-03 to 2026-12-04",
      "answers: 3, correct: 2, first-try correct: 1",
      "ratings: too-hard 2",
      "items: java-observer-1 (4), java-observer-deck (3)",
    ]);
  });

  it("names one date when the events came on one day", () => {
    const [a, b] = events.slice(2, 4) as [StudyEvent, StudyEvent];
    expect(summarize([a, b], 2, "r").split("\n")).toContain(
      "received: 2026-12-04",
    );
  });

  it("says that nothing is new, and that the file is as it was", () => {
    expect(summarize([], 20, "results/events.jsonl")).toBe(
      "0 new events; results/events.jsonl is as it was (20 events in the file)",
    );
  });

  it("says one event, not one events", () => {
    expect(summarize(events.slice(0, 1), 1, "r").split("\n")[0]).toContain(
      "1 new event →",
    );
  });

  it("leaves out the answers and the ratings lines when there are none, and cuts a long list of items", () => {
    const many = Array.from({ length: 14 }, (_, n) =>
      doneEvent({
        id: idN(n + 1),
        item: `item-${String(n + 1).padStart(2, "0")}`,
        received: minutesPast9(n),
      }),
    );
    const lines = summarize(many, 14, "r").split("\n");
    expect(lines.some((l) => l.startsWith("answers"))).toBe(false);
    expect(lines.some((l) => l.startsWith("ratings"))).toBe(false);
    expect(lines.at(-1)).toContain("and 4 more");
  });
});
