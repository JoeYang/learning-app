import type { Question } from "@joes-learning-app/schema";
import type { PlayStep, SessionAnswer, SessionState } from "./types";

/** How many questions of a step were asked, and how many were right at the first try. */
export interface StepScore {
  readonly step: PlayStep;
  readonly asked: number;
  readonly right: number;
}

/** A question that was not right at the first try: all that the done screen shows of it. */
export interface Miss {
  readonly step: PlayStep;
  /** The item the question comes from. */
  readonly item: string;
  readonly q: string;
  readonly prompt: string;
  readonly options: readonly string[];
  /** The option that was chosen, or null when the question was skipped. */
  readonly choice: number | null;
  /** The key: the index of the right option. */
  readonly answer: number;
  readonly why: string;
  /** Where to look again: a slide of the main item. Null for every other miss. */
  readonly look: { readonly item: string; readonly slide: number } | null;
}

export interface Summary {
  /** The main step and the check, in order. A step with no question has `asked: 0`. */
  readonly scores: readonly StepScore[];
  readonly misses: readonly Miss[];
  /** From the start to the finish, in whole minutes (at least 1), or null before the finish. */
  readonly minutes: number | null;
}

const STEPS: readonly PlayStep[] = ["main", "check"];

/** The first answer to each question of a step, in the order they were first answered. */
function firstAnswers(
  answers: readonly SessionAnswer[],
  step: PlayStep,
): SessionAnswer[] {
  const seen = new Set<string>();
  const first: SessionAnswer[] = [];
  for (const a of answers) {
    const key = `${a.item}/${a.q}`;
    if (a.step === step && !seen.has(key)) {
      seen.add(key);
      first.push(a);
    }
  }
  return first;
}

/** The question of the manifest that an answer is for. */
function questionOf(
  state: SessionState,
  a: SessionAnswer,
): Question | undefined {
  return state.manifest.questions?.find((q) => q.id === a.q);
}

/**
 * What the done screen shows, from the state alone. The first answer to a question is the one
 * that counts: a retry that the item allows does not turn a miss into a hit. A skip is a miss.
 * A miss of a deck or an html item links to a slide when its answer has one. A miss of a quiz
 * or a listen shows its why only. The answers of a warm-up, in a session saved before warm-ups
 * were taken out, are not scored and not listed.
 */
export function summarize(state: SessionState): Summary {
  const scores: StepScore[] = [];
  const misses: Miss[] = [];
  const hasSlides =
    state.manifest.kind === "deck" || state.manifest.kind === "html";
  for (const step of STEPS) {
    const first = firstAnswers(state.answers, step);
    scores.push({
      step,
      asked: first.length,
      right: first.filter((a) => a.correct && a.firstTry).length,
    });
    for (const a of first) {
      if (a.correct && a.firstTry) continue;
      const question = questionOf(state, a);
      if (question === undefined) continue;
      misses.push({
        step,
        item: a.item,
        q: a.q,
        prompt: question.prompt,
        options: question.options,
        choice: a.choice,
        answer: question.answer,
        why: question.why,
        look:
          hasSlides && a.slide !== null
            ? { item: state.manifest.id, slide: a.slide }
            : null,
      });
    }
  }
  const minutes =
    state.finishedAt === null
      ? null
      : Math.max(
          1,
          Math.round(
            (Date.parse(state.finishedAt) - Date.parse(state.startedAt)) /
              60_000,
          ),
        );
  return { scores, misses, minutes };
}
