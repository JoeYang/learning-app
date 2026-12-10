/**
 * Records of sessions as the app saved them on 6 Dec 2026, before warm-ups were taken out:
 * format version 1, with `warmup` and `feedVersion` in the state; and one as it saved them on
 * 10 Dec 2026, before the feed was taken out (#35): no `warmup`, a `feedVersion`. They are
 * written out by hand and never built from `SessionState`, so that a change of that type cannot
 * change them. The tests that read them say what a phone with such a session still gets. Each
 * call returns a new copy, which a test may change.
 */

export const OLD_ID = "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b";

const question = (id: string) => ({
  id,
  prompt: `Prompt of ${id}?`,
  options: ["Right", "Wrong", "Also wrong"],
  answer: 0,
  why: `Why ${id}.`,
});

const deck = {
  id: "observer-1",
  version: 1,
  title: "The Observer pattern",
  track: "Java design patterns",
  minutes: 10,
  kind: "deck",
  entry: "index.html",
  questions: [{ ...question("q-1"), slide: 2 }, question("q-2")],
};

const quiz = {
  id: "strategy-quiz",
  version: 1,
  title: "Strategy quiz",
  track: "Java design patterns",
  minutes: 10,
  kind: "quiz",
  questions: [question("s-1"), question("s-2")],
};

const warmup = (item: string, q: string) => ({
  item,
  title: `Title of ${item}`,
  question: question(q),
});

const answer = (
  step: string,
  item: string,
  q: string,
  choice: number | null,
  correct: boolean,
) => ({
  step,
  item,
  q,
  choice,
  correct,
  firstTry: choice !== null,
  slide: null,
});

const state = {
  id: OLD_ID,
  manifest: deck,
  warmup: [warmup("strategy-1", "w-1"), warmup("iter-1", "w-2")],
  step: "main",
  index: 0,
  check: [] as string[],
  answers: [] as unknown[],
  progress: null as unknown,
  listenPosition: 0,
  mainFinished: false,
  rating: null as unknown,
  startedAt: "2026-12-05T09:00:00.000Z",
  finishedAt: null as unknown,
  rev: 0,
  feedVersion: 3,
};

const record = (over: object) => ({
  version: 1,
  state: structuredClone({ ...state, ...over }),
});

/** Stopped in the second of two warm-up questions, with the first one answered. */
export const savedInWarmup = () =>
  record({
    step: "warmup",
    index: 1,
    answers: [answer("warmup", "strategy-1", "w-1", 0, true)],
    rev: 2,
  });

/** In the deck at slide 2 of 12, with both warm-up questions behind it. */
export const savedInMain = () =>
  record({
    answers: [
      answer("warmup", "strategy-1", "w-1", 0, true),
      answer("warmup", "iter-1", "w-2", null, false),
    ],
    progress: { at: 2, of: 12 },
    rev: 6,
  });

/** A quiz that was finished, rated, and had one warm-up question. */
export const savedFinished = () =>
  record({
    manifest: quiz,
    warmup: [warmup("iter-1", "w-2")],
    step: "done",
    answers: [
      answer("warmup", "iter-1", "w-2", 1, false),
      answer("main", "strategy-quiz", "s-1", 0, true),
      answer("main", "strategy-quiz", "s-2", 0, true),
    ],
    mainFinished: true,
    rating: "about-right",
    finishedAt: "2026-12-05T09:13:00.000Z",
    rev: 9,
  });

/**
 * In the deck at slide 4 of 12, with its first question answered, as the app saved it on
 * 10 Dec 2026: no warm-up, and the version of the feed it started under. The current session of
 * a phone that updates to the app without the feed.
 */
export function savedWithFeedVersion() {
  const saved = record({
    answers: [answer("main", "observer-1", "q-1", 0, true)],
    progress: { at: 4, of: 12 },
    startedAt: "2026-12-10T08:00:00.000Z",
    rev: 5,
    feedVersion: 2,
  });
  delete (saved.state as { warmup?: unknown }).warmup;
  return saved;
}
