import { randomUUID } from "node:crypto";
import type { StudyEvent } from "@joes-learning-app/schema";

/** Builders of stored events for the tests. Each takes the fields that matter and fills the rest. */

interface Base {
  readonly id?: string;
  readonly item?: string;
  readonly session?: string;
  readonly at?: string;
  /** The server's time, as `Date.toISOString()` gives it. */
  readonly received: string;
}

const base = (b: Base) => ({
  id: b.id ?? randomUUID(),
  item: b.item ?? "java-observer-1",
  session: b.session ?? "11111111-1111-4111-8111-111111111111",
  at: b.at ?? b.received,
  received: b.received,
});

export function answerEvent(
  b: Base & {
    readonly q?: string;
    readonly correct?: boolean;
    readonly firstTry?: boolean;
  },
): StudyEvent {
  return {
    ...base(b),
    type: "answer",
    data: {
      q: b.q ?? "obs-3",
      choice: 0,
      correct: b.correct ?? true,
      firstTry: b.firstTry ?? true,
      step: "main",
    },
  };
}

export function doneEvent(b: Base): StudyEvent {
  return { ...base(b), type: "done", data: {} };
}

export function ratingEvent(
  b: Base & { readonly rating?: "too-easy" | "about-right" | "too-hard" },
): StudyEvent {
  return {
    ...base(b),
    type: "rating",
    data: { rating: b.rating ?? "about-right" },
  };
}

/** A reset, as the server stores it when a topic is discarded: its own session, `at` as `received`. */
export function resetEvent(b: Base): StudyEvent {
  return {
    ...base({ session: randomUUID(), ...b }),
    type: "reset",
    data: {},
  };
}

export function progressEvent(b: Base): StudyEvent {
  return { ...base(b), type: "progress", data: { at: 1, of: 5 } };
}

/** The server's time `minutes` after 4 Dec 2026 09:00 UTC, as an event carries it. */
export function minutesPast9(minutes: number): string {
  return new Date(Date.UTC(2026, 11, 4, 9, minutes)).toISOString();
}

/** A UUID whose last digits are `n`, so that ids sort in the order of `n`. */
export function idN(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}
