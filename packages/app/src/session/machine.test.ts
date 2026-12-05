import { describe, expect, it } from "vitest";
import { sessionState } from "../testing/fixtures";
import { reduce } from "./machine";
import type { SessionAction, SessionState } from "./types";

const NOW = new Date("2026-12-05T09:05:00.000Z");

/** An id maker that counts, so that every event of a test has its own UUID. */
function ids() {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String((n += 1)).padStart(12, "0")}`;
}

/** Runs the actions one after the other, and answers the last state and every event. */
function run(
  state: SessionState,
  ...actions: SessionAction[]
): { state: SessionState; events: ReturnType<typeof reduce>["events"] } {
  const newId = ids();
  const events: ReturnType<typeof reduce>["events"][number][] = [];
  let current = state;
  for (const action of actions) {
    const result = reduce(current, action, NOW, newId);
    current = result.state;
    events.push(...result.events);
  }
  return { state: current, events };
}

const answer = (q: string, choice: number): SessionAction => ({
  type: "answer",
  q,
  choice,
});

describe("the warm-up", () => {
  it("marks a right answer on the first tap, and makes one answer event for its own item", () => {
    const { state, events } = run(sessionState(), answer("w-1", 0));
    expect(state.answers).toEqual([
      {
        step: "warmup",
        item: "strategy-1",
        q: "w-1",
        choice: 0,
        correct: true,
        firstTry: true,
        slide: null,
      },
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "answer",
      item: "strategy-1",
      session: state.id,
      at: "2026-12-05T09:05:00.000Z",
      data: {
        q: "w-1",
        choice: 0,
        correct: true,
        firstTry: true,
        step: "warmup",
      },
    });
  });

  it("marks a wrong answer as a miss, with no second try", () => {
    const { state, events } = run(sessionState(), answer("w-1", 2));
    expect(state.answers[0]).toMatchObject({
      choice: 2,
      correct: false,
      firstTry: true,
    });
    expect(events[0]).toMatchObject({
      data: { correct: false, firstTry: true },
    });
  });

  it("stays on the question after an answer, so that its why can be shown", () => {
    const { state } = run(sessionState(), answer("w-1", 0));
    expect(state).toMatchObject({ step: "warmup", index: 0 });
  });

  it("ignores a second tap on the same question: one answer, one event", () => {
    const once = run(sessionState(), answer("w-1", 0));
    const twice = reduce(once.state, answer("w-1", 1), NOW, ids());
    expect(twice.state).toBe(once.state);
    expect(twice.events).toEqual([]);
  });
});
