import type { Manifest, StudyEventInput } from "@joes-learning-app/schema";
import type { SessionState } from "../session/types";
import type { LoadedSession, SessionStore } from "./types";

/**
 * The fallback when IndexedDB will not open (private mode, a blocked database): the session
 * goes on, and lives only as long as the page. `persistent` is false, so the screens say that
 * it is not saved. It follows the rules of the IndexedDB store: a finished session is history,
 * one that was not finished is discarded when it is cleared.
 */
export class MemoryStore implements SessionStore {
  readonly persistent = false;
  readonly #sessions = new Map<string, SessionState>();
  readonly #events = new Map<string, StudyEventInput>();
  #current: string | null = null;

  loadCurrent(): Promise<LoadedSession> {
    const state =
      this.#current === null ? undefined : this.#sessions.get(this.#current);
    return Promise.resolve({ state: state ?? null, dropped: null });
  }

  peekCurrent(): Promise<Manifest | null> {
    const state =
      this.#current === null ? undefined : this.#sessions.get(this.#current);
    return Promise.resolve(state?.manifest ?? null);
  }

  save(state: SessionState, events: readonly StudyEventInput[]): Promise<void> {
    // A copy, as a real database makes: a later change of `state` is not a save.
    this.#sessions.set(state.id, structuredClone(state));
    this.#current = state.id;
    for (const event of events) this.#events.set(event.id, event);
    return Promise.resolve();
  }

  clearCurrent(): Promise<void> {
    if (this.#current !== null) {
      const state = this.#sessions.get(this.#current);
      if (state?.finishedAt === null) this.#sessions.delete(this.#current);
    }
    this.#current = null;
    return Promise.resolve();
  }

  listFinished(): Promise<readonly SessionState[]> {
    return Promise.resolve(
      [...this.#sessions.values()]
        .filter((s) => s.finishedAt !== null)
        .sort((a, b) => (b.finishedAt ?? "").localeCompare(a.finishedAt ?? "")),
    );
  }

  /** The events that wait to be sent, in the order they were first saved. */
  outbox(): StudyEventInput[] {
    return [...this.#events.values()];
  }
}
