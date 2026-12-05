import type { Question } from "@joes-learning-app/schema";
import type { AnswerStep, SessionAnswer, SessionState } from "./types";

/** How many questions of a step were asked, and how many were right at the first try. */
export interface StepScore {
  readonly step: AnswerStep;
  readonly asked: number;
  readonly right: number;
}

/** A question that was not right at the first try: all that the done screen shows of it. */
export interface Miss {
  readonly step: AnswerStep;
  /** The item the question comes from: for a warm-up miss, the earlier item. */
  readonly item: string;
  readonly title: string;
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
  /** The three steps, in order. A step with no question has `asked: 0`. */
  readonly scores: readonly StepScore[];
  readonly misses: readonly Miss[];
  /** From the start to the finish, in whole minutes (at least 1), or null before the finish. */
  readonly minutes: number | null;
}

const STEPS: readonly AnswerStep[] = ["warmup", "main", "check"];

/** The first answer to each question of a step, in the order they were first answered. */
function firstAnswers(
  answers: readonly SessionAnswer[],
  step: AnswerStep,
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

/** The question an answer is for, and the title of the item it comes from. */
function questionOf(
  state: SessionState,
  a: SessionAnswer,
): { question: Question; title: string } | undefined {
  if (a.step === "warmup") {
    const w = state.warmup.find(
      (x) => x.item === a.item && x.question.id === a.q,
    );
    return w && { question: w.question, title: w.title };
  }
  const question = state.manifest.questions?.find((q) => q.id === a.q);
  return question && { question, title: state.manifest.title };
}

/**
 * What the done screen shows, from the state alone. The first answer to a question is the one
 * that counts: a retry that the item allows does not turn a miss into a hit. A skip is a miss.
 * A miss of a deck or an html item links to a slide when its answer has one. A miss of a
 * warm-up, a quiz or a listen shows its why only.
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
      const found = questionOf(state, a);
      if (found === undefined) continue;
      misses.push({
        step,
        item: a.item,
        title: found.title,
        q: a.q,
        prompt: found.question.prompt,
        options: found.question.options,
        choice: a.choice,
        answer: found.question.answer,
        why: found.question.why,
        look:
          hasSlides && step !== "warmup" && a.slide !== null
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
