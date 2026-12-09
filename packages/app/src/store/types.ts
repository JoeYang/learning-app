import type { StudyEventInput } from "@joes-learning-app/schema";
import type { SessionState } from "../session/types";

export type StoreErrorKind =
  /** The database would not open. */
  | "open"
  /** A read failed. */
  | "read"
  /** A write failed, and nothing was changed. */
  | "write"
  /** The disk quota is used up. */
  | "quota";

export class StoreError extends Error {
  readonly kind: StoreErrorKind;

  constructor(kind: StoreErrorKind, message: string, cause?: unknown) {
    super(message, { cause });
    this.name = "StoreError";
    this.kind = kind;
  }
}

/**
 * What `loadCurrent` found. `state` is the session to resume, or null. `dropped` says why a
 * saved record was thrown away (an unknown format version, a damaged record), or is null.
 */
export interface LoadedSession {
  readonly state: SessionState | null;
  readonly dropped: string | null;
}

/**
 * The place where a session is kept so that it can go on after the page is closed, and where
 * its events wait for T-13 to send them. Every method rejects with a `StoreError`.
 */
export interface SessionStore {
  /** False for the fallback that keeps everything in memory: the session is not saved. */
  readonly persistent: boolean;
  /** The current session, if there is one that can be read. */
  loadCurrent(): Promise<LoadedSession>;
  /**
   * The current session, or null. It reads and changes nothing: a record that cannot be read is
   * null here and is dropped later by `loadCurrent`, with its note.
   */
  peekCurrent(): Promise<SessionState | null>;
  /**
   * Keeps the state and appends its new events to the outbox, in one step: either both are
   * written or neither. A session with `finishedAt` set is a finished one: `listFinished`
   * returns it, and `clearCurrent` leaves it in place.
   */
  save(state: SessionState, events: readonly StudyEventInput[]): Promise<void>;
  /** Forgets which session is current. A finished session stays in the history. */
  clearCurrent(): Promise<void>;
  /**
   * Does what `clearCurrent` does, but only when the current session is `id`, in one step: a
   * session that took its place meanwhile stays. True when it cleared it.
   */
  clearCurrentIf(id: string): Promise<boolean>;
  /** The sessions that reached the done screen, newest first. */
  listFinished(): Promise<readonly SessionState[]>;
}
