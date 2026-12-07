import { describe, expect, it } from "vitest";
import {
  htmlManifest,
  listenManifest,
  quizManifest,
  sessionState,
  warmupQuestion,
} from "../testing/fixtures";
import { summarize } from "./summary";
import type { SessionAnswer, SessionState } from "./types";

const record = (over: Partial<SessionAnswer>): SessionAnswer => ({
  step: "main",
  item: "observer-1",
  q: "q-1",
  choice: 0,
  correct: true,
  firstTry: true,
  slide: null,
  ...over,
});
const wrongAnswer = (over: Partial<SessionAnswer>) =>
  record({ choice: 1, correct: false, ...over });
const skipped = (over: Partial<SessionAnswer>) =>
  record({ choice: null, correct: false, firstTry: false, ...over });
const warm = (q: string, item = "strategy-1") =>
  record({ step: "warmup", item, q });

const finished = (over: Partial<SessionState> = {}) =>
  sessionState({
    warmup: [
      warmupQuestion("strategy-1", "w-1"),
      warmupQuestion("iter-1", "w-2"),
    ],
    step: "done",
    finishedAt: "2026-12-05T09:13:00.000Z",
    mainFinished: true,
    ...over,
  });

describe("the score of each step", () => {
  it("lists the three steps in order, with 0 asked for a step with no answer", () => {
    expect(summarize(finished()).scores).toEqual([
      { step: "warmup", asked: 0, right: 0 },
      { step: "main", asked: 0, right: 0 },
      { step: "check", asked: 0, right: 0 },
    ]);
  });

  it("counts the questions asked and those that were right at the first try", () => {
    const state = finished({
      answers: [
        warm("w-1"),
        wrongAnswer({ step: "warmup", item: "iter-1", q: "w-2" }),
        record({ q: "q-1" }),
        record({ q: "q-2" }),
        wrongAnswer({ q: "q-3" }),
        record({ step: "check", q: "q-1" }),
        wrongAnswer({ step: "check", q: "q-2" }),
      ],
    });
    expect(summarize(state).scores).toEqual([
      { step: "warmup", asked: 2, right: 1 },
      { step: "main", asked: 3, right: 2 },
      { step: "check", asked: 2, right: 1 },
    ]);
  });

  it("counts a skip as asked and not right", () => {
    const state = finished({
      answers: [
        skipped({ step: "warmup", item: "strategy-1", q: "w-1" }),
        warm("w-2", "iter-1"),
      ],
    });
    expect(summarize(state).scores[0]).toEqual({
      step: "warmup",
      asked: 2,
      right: 1,
    });
  });

  it("counts a question once when the item let the learner try again", () => {
    const state = finished({
      answers: [
        wrongAnswer({ q: "q-1" }),
        record({ q: "q-1", firstTry: false }),
      ],
    });
    expect(summarize(state).scores[1]).toEqual({
      step: "main",
      asked: 1,
      right: 0,
    });
  });

  it("counts the same question id of two items as two questions", () => {
    const state = finished({
      answers: [warm("w-1", "strategy-1"), warm("w-1", "iter-1")],
    });
    expect(summarize(state).scores[0]?.asked).toBe(2);
  });
});

describe("the misses", () => {
  it("has none when everything was right", () => {
    expect(
      summarize(finished({ answers: [record({ q: "q-1" })] })).misses,
    ).toEqual([]);
  });

  it("gives the prompt, the options, the choice, the key and the why of a miss", () => {
    const state = finished({
      answers: [wrongAnswer({ q: "q-3", slide: 9 })],
    });
    expect(summarize(state).misses).toEqual([
      {
        step: "main",
        item: "observer-1",
        title: "The Observer pattern",
        q: "q-3",
        prompt: "Prompt of q-3?",
        options: ["Right", "Wrong", "Also wrong"],
        choice: 1,
        answer: 0,
        why: "Why q-3.",
        look: { item: "observer-1", slide: 9 },
      },
    ]);
  });

  it("names the source item of a warm-up miss, and gives it no link", () => {
    const state = finished({
      warmup: [
        warmupQuestion("strategy-1", "w-1"),
        warmupQuestion("iter-1", "w-2"),
      ],
      answers: [
        wrongAnswer({ step: "warmup", item: "iter-1", q: "w-2", slide: null }),
      ],
    });
    expect(summarize(state).misses).toEqual([
      expect.objectContaining({
        step: "warmup",
        item: "iter-1",
        title: "Title of iter-1",
        q: "w-2",
        look: null,
      }),
    ]);
  });

  it("lists a skipped question as a miss with no choice", () => {
    const state = finished({ answers: [skipped({ q: "q-2", slide: 5 })] });
    expect(summarize(state).misses[0]).toMatchObject({
      q: "q-2",
      choice: null,
      answer: 0,
    });
  });

  it("lists a question that was missed at the first try even if a retry was right", () => {
    const state = finished({
      answers: [
        wrongAnswer({ q: "q-1" }),
        record({ q: "q-1", firstTry: false }),
      ],
    });
    expect(summarize(state).misses.map((m) => m.q)).toEqual(["q-1"]);
    expect(summarize(state).misses[0]?.choice).toBe(1);
  });

  it("lists the misses of the warm-up, then the main step, then the check", () => {
    const state = finished({
      answers: [
        wrongAnswer({ step: "check", q: "q-2" }),
        wrongAnswer({ q: "q-3" }),
        wrongAnswer({ step: "warmup", item: "strategy-1", q: "w-1" }),
        wrongAnswer({ q: "q-1" }),
      ],
    });
    expect(summarize(state).misses.map((m) => `${m.step}:${m.q}`)).toEqual([
      "warmup:w-1",
      "main:q-3",
      "main:q-1",
      "check:q-2",
    ]);
  });

  it("leaves out an answer for a question that cannot be found", () => {
    const state = finished({ answers: [wrongAnswer({ q: "gone" })] });
    expect(summarize(state).misses).toEqual([]);
    expect(summarize(state).scores[1]?.asked).toBe(1);
  });
});

describe("the link to look again", () => {
  it("is the slide that the deck reported, for a miss of the main step", () => {
    const state = finished({ answers: [wrongAnswer({ q: "q-1", slide: 4 })] });
    expect(summarize(state).misses[0]?.look).toEqual({
      item: "observer-1",
      slide: 4,
    });
  });

  it("is the slide that the manifest names, for a miss of the check", () => {
    const state = finished({
      answers: [wrongAnswer({ step: "check", q: "q-2", slide: 5 })],
    });
    expect(summarize(state).misses[0]?.look).toEqual({
      item: "observer-1",
      slide: 5,
    });
  });

  it("is none when the answer has no slide", () => {
    const state = finished({
      answers: [wrongAnswer({ q: "q-3", slide: null })],
    });
    expect(summarize(state).misses[0]?.look).toBeNull();
  });

  it("works for an html item", () => {
    const state = finished({
      manifest: htmlManifest(),
      answers: [wrongAnswer({ item: "drill-page", q: "h-1", slide: 2 })],
    });
    expect(summarize(state).misses[0]?.look).toEqual({
      item: "drill-page",
      slide: 2,
    });
  });

  it("is none for a quiz and for a listen: their misses show the why only", () => {
    const quiz = finished({
      manifest: quizManifest(),
      answers: [wrongAnswer({ item: "strategy-quiz", q: "s-1", slide: 3 })],
    });
    expect(summarize(quiz).misses[0]?.look).toBeNull();
    const listen = finished({
      manifest: listenManifest(),
      answers: [
        wrongAnswer({
          step: "check",
          item: "median-voter",
          q: "m-1",
          slide: 3,
        }),
      ],
    });
    expect(summarize(listen).misses[0]?.look).toBeNull();
  });

  it("is none for a warm-up miss, whatever slide it holds", () => {
    const state = finished({
      answers: [
        wrongAnswer({ step: "warmup", item: "strategy-1", q: "w-1", slide: 4 }),
      ],
    });
    expect(summarize(state).misses[0]?.look).toBeNull();
  });
});

describe("the time of the session", () => {
  const timed = (finishedAt: string | null) =>
    summarize(finished({ startedAt: "2026-12-05T09:00:00.000Z", finishedAt }))
      .minutes;

  it("is the minutes from the start to the finish, rounded", () => {
    expect(timed("2026-12-05T09:13:00.000Z")).toBe(13);
    expect(timed("2026-12-05T09:12:31.000Z")).toBe(13);
    expect(timed("2026-12-05T09:12:29.000Z")).toBe(12);
  });

  it("is at least 1 minute", () => {
    expect(timed("2026-12-05T09:00:05.000Z")).toBe(1);
  });

  it("is null for a session that is not finished", () => {
    expect(summarize(sessionState()).minutes).toBeNull();
  });
});
