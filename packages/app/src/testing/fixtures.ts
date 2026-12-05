import {
  manifestSchema,
  questionSchema,
  type Manifest,
  type Question,
} from "@joes-learning-app/schema";
import type { SessionState, WarmupQuestion } from "../session/types";

/** What the unit tests share: small manifests, questions and a session state to start from. */

export const SESSION_ID = "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b";
export const START = "2026-12-05T09:00:00.000Z";

/** A question with three options. The right one is the first. */
export function question(id: string, over: Partial<Question> = {}): Question {
  return questionSchema.parse({
    id,
    prompt: `Prompt of ${id}?`,
    options: ["Right", "Wrong", "Also wrong"],
    answer: 0,
    why: `Why ${id}.`,
    ...over,
  });
}

const common = {
  version: 1,
  track: "Java design patterns",
  minutes: 10,
};

/** A deck with three questions. `q-1` names slide 2, `q-2` slide 5, and `q-3` no slide. */
export function deckManifest(over: object = {}): Manifest {
  return manifestSchema.parse({
    ...common,
    id: "observer-1",
    title: "The Observer pattern",
    kind: "deck",
    entry: "index.html",
    questions: [
      question("q-1", { slide: 2 }),
      question("q-2", { slide: 5 }),
      question("q-3"),
    ],
    ...over,
  });
}

export function quizManifest(over: object = {}): Manifest {
  return manifestSchema.parse({
    ...common,
    id: "strategy-quiz",
    title: "Strategy quiz",
    kind: "quiz",
    questions: [question("s-1"), question("s-2"), question("s-3")],
    ...over,
  });
}

export function listenManifest(over: object = {}): Manifest {
  return manifestSchema.parse({
    ...common,
    id: "median-voter",
    title: "The median voter",
    kind: "listen",
    entry: "audio.mp3",
    questions: [question("m-1")],
    ...over,
  });
}

export function htmlManifest(over: object = {}): Manifest {
  return manifestSchema.parse({
    ...common,
    id: "drill-page",
    title: "A drill page",
    kind: "html",
    entry: "index.html",
    questions: [question("h-1"), question("h-2")],
    ...over,
  });
}

/** A warm-up question from an earlier item. */
export function warmupQuestion(item: string, q: string): WarmupQuestion {
  return { item, title: `Title of ${item}`, question: question(q) };
}

/**
 * A new session on a deck with two warm-up questions, at the first one. `over` replaces any
 * field, so a test names only what it cares about.
 */
export function sessionState(over: Partial<SessionState> = {}): SessionState {
  return {
    id: SESSION_ID,
    manifest: deckManifest(),
    warmup: [
      warmupQuestion("strategy-1", "w-1"),
      warmupQuestion("iter-1", "w-2"),
    ],
    step: "warmup",
    index: 0,
    check: [],
    answers: [],
    progress: null,
    listenPosition: 0,
    mainFinished: false,
    rating: null,
    startedAt: START,
    finishedAt: null,
    rev: 0,
    feedVersion: null,
    ...over,
  };
}
