import type { OwnerStore } from "../store";
import type { Log } from "../unavailable";

/** What the owner routes need: the owner store, and the clock and the log of the request. */
export interface OwnerDeps {
  readonly store: OwnerStore;
  /** The time, read once for each request, as a function so that a test can set it. */
  readonly now: () => Date;
  /** Where a fault of the store is written. It is never sent to the caller. */
  readonly log: Log;
}
