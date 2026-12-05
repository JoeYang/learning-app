import type { Question, StudyEventInput } from "@joes-learning-app/schema";
import { makeEvent, type EventDraft } from "./events";
import { pickCheck } from "./plan";
import type { SessionAction, SessionAnswer, SessionState, Step } from "./types";

export interface Reduced {
  readonly state: SessionState;
  readonly events: readonly StudyEventInput[];
}

/** The question on screen, with the item it belongs to. */
interface Current {
  readonly step: "warmup" | "main" | "check";
  readonly item: string;
  readonly question: Question;
}

/**
 * The question that the person is looking at: the place `index` in the warm-up, in the
 * questions of a quiz, or in the check. Null in any other step, and in the main step of an
 * item that is not a quiz.
 */
export function currentQuestion(state: SessionState): Current | null {
  const { manifest } = state;
  if (state.step === "warmup") {
    const w = state.warmup[state.index];
    return w === undefined
      ? null
      : { step: "warmup", item: w.item, question: w.question };
  }
  if (state.step === "main" && manifest.kind === "quiz") {
    const question = manifest.questions[state.index];
    return question === undefined
      ? null
      : { step: "main", item: manifest.id, question };
  }
  if (state.step === "check") {
    const id = state.check[state.index];
    const question = manifest.questions?.find((q) => q.id === id);
    return question === undefined
      ? null
      : { step: "check", item: manifest.id, question };
  }
  return null;
}

/** The record of the question on screen, when it was answered or skipped. */
export function recordOf(
  state: SessionState,
  current: Current,
): SessionAnswer | undefined {
  return state.answers.find(
    (a) =>
      a.step === current.step &&
      a.item === current.item &&
      a.q === current.question.id,
  );
}

const unchanged = (state: SessionState): Reduced => ({ state, events: [] });

/**
 * The rules of a session: one action goes in, and a new state comes out with the events that
 * the action made. An action that does not fit (a message in the wrong step, a question that is
 * not on screen, a second tap) changes nothing: the same state object comes back, with no
 * events. Every change adds one to `rev`. The state that was given is never changed.
 */
export function reduce(
  state: SessionState,
  action: SessionAction,
  now: Date,
  newId: () => string = () => crypto.randomUUID(),
): Reduced {
  const event = (draft: EventDraft) => makeEvent(draft, state.id, now, newId);
  /** The new state, with one more rev. */
  const change = (fields: Partial<SessionState>): SessionState => ({
    ...state,
    ...fields,
    rev: state.rev + 1,
  });

  switch (action.type) {
    case "answer":
      return answerQuestion(state, action, change, event);
    case "skip":
      return skipQuestion(state, now, change, event);
    case "next": {
      const current = currentQuestion(state);
      if (current === null || recordOf(state, current) === undefined) {
        return unchanged(state);
      }
      return { state: advance(change({}), now), events: [] };
    }
    default:
      return unchanged(state);
  }
}

type Change = (fields: Partial<SessionState>) => SessionState;
type MakeEvent = (draft: EventDraft) => StudyEventInput;

/** The person tapped an option. It is marked at once, and there is no second try. */
function answerQuestion(
  state: SessionState,
  action: Extract<SessionAction, { type: "answer" }>,
  change: Change,
  event: MakeEvent,
): Reduced {
  const current = currentQuestion(state);
  if (current?.question.id !== action.q) return unchanged(state);
  const { question } = current;
  if (
    !Number.isInteger(action.choice) ||
    action.choice < 0 ||
    action.choice >= question.options.length ||
    recordOf(state, current) !== undefined
  ) {
    return unchanged(state);
  }
  const correct = action.choice === question.answer;
  const record: SessionAnswer = {
    step: current.step,
    item: current.item,
    q: question.id,
    choice: action.choice,
    correct,
    firstTry: true,
    slide: current.step === "check" ? (question.slide ?? null) : null,
  };
  const events = [
    event({
      type: "answer",
      item: current.item,
      data: {
        q: question.id,
        choice: action.choice,
        correct,
        firstTry: true,
        step: current.step,
      },
    }),
  ];
  let next = change({ answers: [...state.answers, record] });
  if (isLastQuizQuestion(state)) {
    next = { ...next, mainFinished: true };
    events.push(event({ type: "done", item: state.manifest.id }));
  }
  return { state: next, events };
}

/** The person skipped the question: a miss with no event, and the next one is shown. */
function skipQuestion(
  state: SessionState,
  now: Date,
  change: Change,
  event: MakeEvent,
): Reduced {
  const current = currentQuestion(state);
  if (current === null || recordOf(state, current) !== undefined) {
    return unchanged(state);
  }
  const record: SessionAnswer = {
    step: current.step,
    item: current.item,
    q: current.question.id,
    choice: null,
    correct: false,
    firstTry: false,
    slide: null,
  };
  const events: StudyEventInput[] = [];
  let next = change({ answers: [...state.answers, record] });
  if (isLastQuizQuestion(state)) {
    next = { ...next, mainFinished: true };
    events.push(event({ type: "done", item: state.manifest.id }));
  }
  return { state: advance(next, now), events };
}

function isLastQuizQuestion(state: SessionState): boolean {
  return (
    state.step === "main" &&
    state.manifest.kind === "quiz" &&
    state.index === state.manifest.questions.length - 1
  );
}

/** Leaves the question or the item on screen for what follows it. It adds nothing to `rev`. */
function advance(state: SessionState, now: Date): SessionState {
  const to = (step: Step, index = 0): SessionState =>
    step === "done"
      ? { ...state, step, index, finishedAt: now.toISOString() }
      : { ...state, step, index };
  switch (state.step) {
    case "warmup":
      return state.index + 1 < state.warmup.length
        ? to("warmup", state.index + 1)
        : to("main");
    case "check":
      return state.index + 1 < state.check.length
        ? to("check", state.index + 1)
        : to("done");
    case "main": {
      if (
        state.manifest.kind === "quiz" &&
        state.index + 1 < state.manifest.questions.length
      ) {
        return to("main", state.index + 1);
      }
      const check = pickCheck(state.manifest, state.answers);
      return check.length > 0
        ? { ...to("check"), check, mainFinished: true }
        : to("done");
    }
    case "done":
      return state;
  }
}
