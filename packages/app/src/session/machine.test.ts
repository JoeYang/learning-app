import { describe, expect, it } from "vitest";
import { quizManifest, sessionState } from "../testing/fixtures";
import { reduce } from "./machine";
import type { SessionAction, SessionState } from "./types";

const NOW = new Date("2026-12-05T09:05:00.000Z");
const LATER = new Date("2026-12-05T09:17:00.000Z");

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
const next: SessionAction = { type: "next" };
const skip: SessionAction = { type: "skip" };

const quiz = () =>
  sessionState({ manifest: quizManifest(), warmup: [], step: "main" });
const check = (over: Partial<SessionState> = {}) =>
  sessionState({
    step: "check",
    check: ["q-2", "q-3"],
    mainFinished: true,
    ...over,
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

  it.each([
    ["a question that is not on screen", answer("w-2", 0)],
    ["a question that does not exist", answer("nope", 0)],
    ["a negative choice", answer("w-1", -1)],
    ["a choice past the last option", answer("w-1", 3)],
    ["a fractional choice", answer("w-1", 0.5)],
    ["a choice that is not a number", answer("w-1", Number.NaN)],
  ])("ignores an answer with %s", (_name, action) => {
    const before = sessionState();
    const result = reduce(before, action, NOW, ids());
    expect(result.state).toBe(before);
    expect(result.events).toEqual([]);
  });

  it("does not move on before the question is answered", () => {
    const before = sessionState();
    const result = reduce(before, next, NOW, ids());
    expect(result.state).toBe(before);
    expect(result.events).toEqual([]);
  });

  it("moves on to the next question after an answer, and to the main step after the last", () => {
    const first = run(sessionState(), answer("w-1", 0), next);
    expect(first.state).toMatchObject({ step: "warmup", index: 1 });
    const second = run(first.state, answer("w-2", 1), next);
    expect(second.state).toMatchObject({ step: "main", index: 0 });
    expect(second.state.answers.map((a) => a.q)).toEqual(["w-1", "w-2"]);
  });

  it("ignores a double tap on Next: it moves on once", () => {
    const { state } = run(sessionState(), answer("w-1", 0), next, next);
    expect(state).toMatchObject({ step: "warmup", index: 1 });
  });

  it("counts a skip as a miss, makes no event, and moves on", () => {
    const { state, events } = run(sessionState(), skip);
    expect(events).toEqual([]);
    expect(state.answers).toEqual([
      {
        step: "warmup",
        item: "strategy-1",
        q: "w-1",
        choice: null,
        correct: false,
        firstTry: false,
        slide: null,
      },
    ]);
    expect(state).toMatchObject({ step: "warmup", index: 1 });
  });

  it("moves to the main step when the last question is skipped", () => {
    const { state } = run(sessionState(), skip, skip);
    expect(state).toMatchObject({ step: "main", index: 0 });
    expect(state.answers).toHaveLength(2);
  });

  it("ignores a skip of a question that was answered", () => {
    const answered = run(sessionState(), answer("w-1", 0)).state;
    const result = reduce(answered, skip, NOW, ids());
    expect(result.state).toBe(answered);
  });

  it("makes the same events for the same actions, with new ids for each", () => {
    const { events } = run(
      sessionState(),
      answer("w-1", 0),
      next,
      answer("w-2", 1),
    );
    expect(new Set(events.map((e) => e.id)).size).toBe(2);
  });
});

describe("every change", () => {
  it("adds one to rev, and an ignored action leaves the state as it was", () => {
    const start = sessionState({ rev: 7 });
    const a = reduce(start, answer("w-1", 0), NOW, ids());
    expect(a.state.rev).toBe(8);
    const n = reduce(a.state, next, NOW, ids());
    expect(n.state.rev).toBe(9);
    const same = reduce(n.state, next, NOW, ids());
    expect(same.state).toBe(n.state);
    expect(same.state.rev).toBe(9);
  });

  it("does not change the state it was given", () => {
    const start = sessionState();
    const frozen = JSON.stringify(start);
    reduce(start, answer("w-1", 0), NOW, ids());
    reduce(start, skip, NOW, ids());
    expect(JSON.stringify(start)).toBe(frozen);
  });
});

describe("a quiz as the main item", () => {
  it("asks its questions in order, with answer events of the main step for its own item", () => {
    const { state, events } = run(
      quiz(),
      answer("s-1", 0),
      next,
      answer("s-2", 2),
    );
    expect(state).toMatchObject({
      step: "main",
      index: 1,
      mainFinished: false,
    });
    expect(events.map((e) => [e.type, e.item])).toEqual([
      ["answer", "strategy-quiz"],
      ["answer", "strategy-quiz"],
    ]);
    expect(events[1]).toMatchObject({
      data: { step: "main", q: "s-2", correct: false },
    });
  });

  it("makes a done event with the last answer, and finishes the main step", () => {
    const { state, events } = run(
      quiz(),
      answer("s-1", 0),
      next,
      answer("s-2", 0),
      next,
      answer("s-3", 0),
    );
    expect(events.map((e) => e.type)).toEqual([
      "answer",
      "answer",
      "answer",
      "done",
    ]);
    expect(events[3]).toMatchObject({ item: "strategy-quiz", data: {} });
    expect(state).toMatchObject({ step: "main", index: 2, mainFinished: true });
  });

  it("goes to the done screen after the last answer, with no check step", () => {
    const { state } = run(
      quiz(),
      answer("s-1", 0),
      next,
      answer("s-2", 0),
      next,
      answer("s-3", 0),
      next,
    );
    expect(state).toMatchObject({
      step: "done",
      check: [],
      finishedAt: NOW.toISOString(),
    });
  });

  it("makes the done event once, when the last question is skipped", () => {
    const { state, events } = run(quiz(), skip, skip, skip);
    expect(events.map((e) => e.type)).toEqual(["done"]);
    expect(state).toMatchObject({ step: "done", mainFinished: true });
    expect(state.answers.every((a) => a.choice === null && !a.correct)).toBe(
      true,
    );
  });

  it("does not make a done event when only a middle question is skipped", () => {
    const { events } = run(quiz(), skip);
    expect(events).toEqual([]);
  });

  it("records no slide for a quiz answer", () => {
    expect(run(quiz(), answer("s-1", 0)).state.answers[0]?.slide).toBeNull();
  });

  it("does not take an answer for a question of another place in the quiz", () => {
    const before = quiz();
    expect(reduce(before, answer("s-2", 0), NOW, ids()).state).toBe(before);
  });
});

describe("the check step", () => {
  it("asks the picked questions, and names the item of the main manifest", () => {
    const { state, events } = run(check(), answer("q-2", 1));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "answer",
      item: "observer-1",
      data: { q: "q-2", choice: 1, correct: false, step: "check" },
    });
    expect(state.answers[0]).toMatchObject({
      step: "check",
      item: "observer-1",
    });
  });

  it("records the slide that the manifest names for the question, or none", () => {
    const { state } = run(check(), answer("q-2", 0), next, answer("q-3", 0));
    expect(state.answers.map((a) => a.slide)).toEqual([5, null]);
  });

  it("asks only the question at the place that is on screen", () => {
    const before = check();
    expect(reduce(before, answer("q-3", 0), NOW, ids()).state).toBe(before);
  });

  it("goes to the done screen after the last question, and sets the finish time", () => {
    const { state } = run(
      check(),
      answer("q-2", 0),
      next,
      answer("q-3", 0),
      next,
    );
    expect(state).toMatchObject({
      step: "done",
      finishedAt: NOW.toISOString(),
    });
  });

  it("goes to the done screen when the last question is skipped", () => {
    const { state, events } = run(check(), skip, skip);
    expect(state.step).toBe("done");
    expect(events).toEqual([]);
    expect(state.answers.map((a) => a.choice)).toEqual([null, null]);
  });
});

describe("a message in the wrong step", () => {
  it.each([
    [
      "an answer in the main step of a deck",
      sessionState({ step: "main" }),
      answer("q-1", 0),
    ],
    ["a skip in the main step of a deck", sessionState({ step: "main" }), skip],
    [
      "an answer on the done screen",
      sessionState({ step: "done", finishedAt: NOW.toISOString() }),
      answer("q-1", 0),
    ],
    [
      "a skip on the done screen",
      sessionState({ step: "done", finishedAt: NOW.toISOString() }),
      skip,
    ],
    [
      "a next on the done screen",
      sessionState({ step: "done", finishedAt: NOW.toISOString() }),
      next,
    ],
  ])("ignores %s", (_name, before, action) => {
    const result = reduce(before, action, NOW, ids());
    expect(result.state).toBe(before);
    expect(result.events).toEqual([]);
  });

  it("uses the finish time of the moment it reaches the done screen, not a later one", () => {
    const done = run(check(), skip, skip).state;
    const later = reduce(done, next, LATER, ids()).state;
    expect(later.finishedAt).toBe(NOW.toISOString());
  });
});
