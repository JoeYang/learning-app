import type {
  ANSWER_STEPS,
  Manifest,
  Question,
  RATINGS,
} from "@joes-learning-app/schema";

/**
 * A step in which an answer is given: it is the `step` of an answer event. `warmup` is the step
 * of the answers that a session saved before warm-ups were taken out holds: a session has none.
 */
export type AnswerStep = (typeof ANSWER_STEPS)[number];

/** Where the session is: the main step, the check, or the done screen. */
export type Step = Exclude<AnswerStep, "warmup"> | "done";

export type Rating = (typeof RATINGS)[number];

/** A warm-up question, with the item it comes from. The answer event names that item. */
export interface WarmupQuestion {
  readonly item: string;
  readonly title: string;
  readonly question: Question;
}

/**
 * One question answered, or skipped. A skip has `choice: null`, `correct: false` and
 * `firstTry: false`, and it makes no event. `slide` is where to look again: the slide a deck
 * last reported when it asked the question, else the slide the manifest names for the
 * question, else null.
 */
export interface SessionAnswer {
  readonly step: AnswerStep;
  readonly item: string;
  readonly q: string;
  readonly choice: number | null;
  readonly correct: boolean;
  readonly firstTry: boolean;
  readonly slide: number | null;
}

/** The last progress that the item reported. */
export interface SessionProgress {
  readonly at: number;
  readonly of: number;
}

/**
 * Everything a session needs to go on after the page was closed. It holds the manifest of the
 * main item and the warm-up questions, so that a resume needs no feed and keeps the version
 * the session began with. `rev` goes up by one at each change, so a store can tell which of
 * two copies is newer.
 */
export interface SessionState {
  /** A UUID: the `session` of every event. */
  readonly id: string;
  readonly manifest: Manifest;
  readonly warmup: readonly WarmupQuestion[];
  readonly step: Step;
  /**
   * The question on screen: its place in the questions of a quiz (the main step), or in
   * `check`. 0 in the main step of any other item.
   */
  readonly index: number;
  /** The ids of the check questions, chosen when the main step ends. Empty before that. */
  readonly check: readonly string[];
  readonly answers: readonly SessionAnswer[];
  readonly progress: SessionProgress | null;
  /** Where a listen stopped, in seconds. */
  readonly listenPosition: number;
  /** The item is finished: it called done, the last quiz answer came, or the listen ended. */
  readonly mainFinished: boolean;
  readonly rating: Rating | null;
  /** An ISO time. */
  readonly startedAt: string;
  /** An ISO time, set when the session reaches the done screen. */
  readonly finishedAt: string | null;
  readonly rev: number;
  /**
   * The feed version the session started under, null for a session saved before T-12. An item
   * done under the current feed version drops off the feed.
   */
  readonly feedVersion: number | null;
}

/** What can happen to a session. `reduce` in `machine.ts` turns each into a new state and events. */
export type SessionAction =
  /** The person tapped an option of the question on screen (a warm-up, quiz or check question). */
  | { readonly type: "answer"; readonly q: string; readonly choice: number }
  /** The person skipped the question on screen. It counts as a miss. */
  | { readonly type: "skip" }
  /** Move on: from an answered question, or from a main step that is finished. */
  | { readonly type: "next" }
  /** Messages of the item, already accepted by the item host. */
  | {
      readonly type: "progress";
      readonly at: number;
      readonly of: number;
    }
  | {
      readonly type: "itemAnswer";
      readonly q: string;
      readonly choice: number;
      readonly correct: boolean;
      readonly firstTry: boolean;
    }
  | { readonly type: "itemDone" }
  /** The person tapped Finish on an item that never calls done. No done event is made. */
  | { readonly type: "finishMain" }
  | { readonly type: "listenPosition"; readonly seconds: number }
  | { readonly type: "listenEnded" }
  | { readonly type: "rate"; readonly rating: Rating };
