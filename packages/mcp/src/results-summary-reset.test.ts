import { describe, expect, it } from "vitest";
import { summarize } from "./results-summary";
import {
  answerEvent,
  doneEvent,
  idN,
  minutesPast9,
  ratingEvent,
  resetEvent,
} from "./testing/events";

const one = "11111111-1111-4111-8111-111111111111";
const two = "22222222-2222-4222-8222-222222222222";

const lines = (text: string) => text.split("\n");

describe("summarize, with resets", () => {
  it("shows the resets, and counts the answers, ratings and sessions only after each item's latest reset", () => {
    const fresh = [
      answerEvent({ id: idN(1), received: minutesPast9(1), session: one }),
      ratingEvent({ id: idN(2), received: minutesPast9(2), session: one }),
      resetEvent({ id: idN(3), received: minutesPast9(3) }),
      answerEvent({
        id: idN(4),
        received: minutesPast9(4),
        session: two,
        correct: false,
      }),
      doneEvent({ id: idN(5), received: minutesPast9(5), session: two }),
    ];
    expect(lines(summarize(fresh, 9, "r"))).toEqual([
      "5 new events → r (9 events in the file)",
      "sessions: 1",
      "received: 2026-12-04",
      "resets: java-observer-1; the counts below are of what came after",
      "answers: 1, correct: 0, first-try correct: 0",
      "items: java-observer-1 (5)",
    ]);
  });

  it("orders by the server's time: an answer with an `at` before the reset that came after it counts", () => {
    const fresh = [
      resetEvent({ id: idN(1), received: minutesPast9(10) }),
      answerEvent({
        id: idN(2),
        received: minutesPast9(20),
        at: minutesPast9(5),
      }),
    ];
    expect(lines(summarize(fresh, 2, "r"))).toContain(
      "answers: 1, correct: 1, first-try correct: 1",
    );
  });

  it("takes an answer in the reset's own millisecond as before it", () => {
    const fresh = [
      resetEvent({ id: idN(1), received: minutesPast9(10) }),
      answerEvent({ id: idN(2), received: minutesPast9(10) }),
    ];
    const text = lines(summarize(fresh, 2, "r"));
    expect(text.some((line) => line.startsWith("answers"))).toBe(false);
    expect(text).toContain("sessions: 0");
  });

  it("counts after a reset that an earlier sync wrote to the file, for an event stored late", () => {
    const earlier = [resetEvent({ id: idN(1), received: minutesPast9(10) })];
    const fresh = [
      answerEvent({ id: idN(2), received: minutesPast9(8) }),
      ratingEvent({
        id: idN(3),
        received: minutesPast9(12),
        rating: "too-easy",
      }),
    ];
    const text = lines(summarize(fresh, 3, "r", earlier));
    expect(text.some((line) => line.startsWith("answers"))).toBe(false);
    expect(text).toContain("ratings: too-easy 1");
    expect(text.some((line) => line.startsWith("resets"))).toBe(false);
  });

  it("does not count a reset as a session, and counts another item's events as they are", () => {
    const fresh = [
      resetEvent({ id: idN(1), received: minutesPast9(10), item: "a-1" }),
      answerEvent({ id: idN(2), received: minutesPast9(5), session: one }),
    ];
    expect(lines(summarize(fresh, 2, "r"))).toEqual([
      "2 new events → r (2 events in the file)",
      "sessions: 1",
      "received: 2026-12-04",
      "resets: a-1; the counts below are of what came after",
      "answers: 1, correct: 1, first-try correct: 1",
      "items: a-1 (1), java-observer-1 (1)",
    ]);
  });

  it("names each reset item once, in order, and cuts a long list", () => {
    const fresh = Array.from({ length: 13 }, (_, n) =>
      resetEvent({
        id: idN(n + 1),
        item: `item-${String((n % 12) + 1).padStart(2, "0")}`,
        received: minutesPast9(n),
      }),
    );
    const reset = lines(summarize(fresh, 13, "r")).find((line) =>
      line.startsWith("resets"),
    );
    expect(reset).toBe(
      "resets: item-01, item-02, item-03, item-04, item-05, item-06, item-07, item-08, item-09, item-10 and 2 more; the counts below are of what came after",
    );
  });
});
