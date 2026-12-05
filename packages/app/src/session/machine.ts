import type { Question, StudyEventInput } from "@joes-learning-app/schema";
import { makeEvent, type EventDraft } from "./events";
import { pickCheck } from "./plan";
import type { SessionAction, SessionAnswer, SessionState, Step } from "./types";

export interface Reduced {
  readonly state: SessionState;
  readonly events: readonly StudyEventInput[];
}

/** The question on screen, with the item it belongs to. */
export interface Current {
  readonly step: "warmup" | "main" | "check";
  readonly item: string;
  /** The title of that item. */
  readonly title: string;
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
      : { step: "warmup", item: w.item, title: w.title, question: w.question };
  }
  if (state.step === "main" && manifest.kind === "quiz") {
    const question = manifest.questions[state.index];
    return question === undefined
      ? null
      : { step: "main", item: manifest.id, title: manifest.title, question };
  }
  if (state.step === "check") {
    const id = state.check[state.index];
    const question = manifest.questions?.find((q) => q.id === id);
    return question === undefined
      ? null
      : { step: "check", item: manifest.id, title: manifest.title, question };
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
      const ready =
        current === null
          ? isItemStep(state) && state.mainFinished
          : recordOf(state, current) !== undefined;
      return ready
        ? { state: advance(change({}), now), events: [] }
        : unchanged(state);
    }
    case "progress":
      return itemProgress(state, action, change, event);
    case "itemAnswer":
      return itemAnswer(state, action, change, event);
    case "itemDone":
      return itemFinished(state, isFrame(state), change, event);
    case "listenEnded":
      return itemFinished(state, isListen(state), change, event);
    case "finishMain":
      return isItemStep(state) && !state.mainFinished
        ? { state: advance(change({ mainFinished: true }), now), events: [] }
        : unchanged(state);
    case "listenPosition":
      return isListen(state) &&
        Number.isFinite(action.seconds) &&
        action.seconds >= 0 &&
        action.seconds !== state.listenPosition
        ? { state: change({ listenPosition: action.seconds }), events: [] }
        : unchanged(state);
    case "rate":
      return state.step === "done" && action.rating !== state.rating
        ? {
            state: change({ rating: action.rating }),
            events: [
              event({
                type: "rating",
                item: state.manifest.id,
                data: { rating: action.rating },
              }),
            ],
          }
        : unchanged(state);
  }
}

/** The main step of an item that is not a quiz: a page in a frame, or a listen. */
const isItemStep = (state: SessionState) =>
  state.step === "main" && state.manifest.kind !== "quiz";
/** The main step of an item that runs in a frame and posts messages: a deck or an html item. */
const isFrame = (state: SessionState) =>
  state.step === "main" &&
  (state.manifest.kind === "deck" || state.manifest.kind === "html");
const isListen = (state: SessionState) =>
  state.step === "main" && state.manifest.kind === "listen";

/** The item reports where the learner is. The same place twice is not news. */
function itemProgress(
  state: SessionState,
  action: Extract<SessionAction, { type: "progress" }>,
  change: Change,
  event: MakeEvent,
): Reduced {
  const { at, of } = action;
  if (
    !isFrame(state) ||
    !Number.isInteger(at) ||
    !Number.isInteger(of) ||
    at < 1 ||
    at > of ||
    (state.progress?.at === at && state.progress.of === of)
  ) {
    return unchanged(state);
  }
  return {
    state: change({ progress: { at, of } }),
    events: [
      event({ type: "progress", item: state.manifest.id, data: { at, of } }),
    ],
  };
}

/**
 * The item reports an answer. Only a question of the manifest is taken. It is marked by the
 * key of the manifest, not by what the item says, so that a wrong flag cannot spoil a score.
 */
function itemAnswer(
  state: SessionState,
  action: Extract<SessionAction, { type: "itemAnswer" }>,
  change: Change,
  event: MakeEvent,
): Reduced {
  const question = state.manifest.questions?.find((q) => q.id === action.q);
  if (
    !isFrame(state) ||
    question === undefined ||
    !Number.isInteger(action.choice) ||
    action.choice < 0 ||
    action.choice >= question.options.length
  ) {
    return unchanged(state);
  }
  const correct = action.choice === question.answer;
  const record: SessionAnswer = {
    step: "main",
    item: state.manifest.id,
    q: question.id,
    choice: action.choice,
    correct,
    firstTry: action.firstTry,
    slide: state.progress?.at ?? question.slide ?? null,
  };
  return {
    state: change({ answers: [...state.answers, record] }),
    events: [
      event({
        type: "answer",
        item: state.manifest.id,
        data: {
          q: question.id,
          choice: action.choice,
          correct,
          firstTry: action.firstTry,
          step: "main",
        },
      }),
    ],
  };
}

/** The item says it is done, or the audio ended: one done event, once. The person moves on. */
function itemFinished(
  state: SessionState,
  fits: boolean,
  change: Change,
  event: MakeEvent,
): Reduced {
  if (!fits || state.mainFinished) return unchanged(state);
  return {
    state: change({ mainFinished: true }),
    events: [event({ type: "done", item: state.manifest.id })],
  };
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
