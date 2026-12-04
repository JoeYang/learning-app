import { say } from "./respond";
import { StoreError } from "./store";
import type { Answer } from "./types";

/** Where a fault is written. It is never sent to the caller. */
export type Log = (message: string, error: unknown) => void;

/**
 * What a route says when the store cannot be reached. It says nothing of the fault. The
 * phone keeps what it was sending and sends it all again.
 */
export const unavailable: Answer = say(
  503,
  "the study data cannot be reached just now; try again in a moment",
);

/**
 * Runs a route. A fault of the store becomes the 503 above, and is logged. Any other
 * fault is a bug, so it goes on up to be a plain 500.
 */
export async function orUnavailable(
  work: () => Promise<Answer>,
  log: Log,
): Promise<Answer> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof StoreError) {
      log("the study store failed", error);
      return unavailable;
    }
    throw error;
  }
}
