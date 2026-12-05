import { reduce, type Reduced } from "../session/machine";
import type { SessionAction, SessionState } from "../session/types";

/** What the tests of the session machine share. */

export const NOW = new Date("2026-12-05T09:05:00.000Z");
export const LATER = new Date("2026-12-05T09:17:00.000Z");

/** An id maker that counts, so that every event of a test has its own UUID. */
export function ids(): () => string {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String((n += 1)).padStart(12, "0")}`;
}

/** Runs the actions one after the other, and answers the last state and every event. */
export function run(
  state: SessionState,
  ...actions: SessionAction[]
): { state: SessionState; events: Reduced["events"][number][] } {
  const newId = ids();
  const events: Reduced["events"][number][] = [];
  let current = state;
  for (const action of actions) {
    const result = reduce(current, action, NOW, newId);
    current = result.state;
    events.push(...result.events);
  }
  return { state: current, events };
}

export const answer = (q: string, choice: number): SessionAction => ({
  type: "answer",
  q,
  choice,
});
export const next: SessionAction = { type: "next" };
export const skip: SessionAction = { type: "skip" };

/** The messages of an item, as the item host hands them on. */
export const progress = (at: number, of = 10): SessionAction => ({
  type: "progress",
  at,
  of,
});
export const itemAnswer = (
  q: string,
  choice: number,
  over: { firstTry?: boolean; correct?: boolean } = {},
): SessionAction => ({
  type: "itemAnswer",
  q,
  choice,
  correct: over.correct ?? choice === 0,
  firstTry: over.firstTry ?? true,
});
export const itemDone: SessionAction = { type: "itemDone" };
