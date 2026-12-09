import { RESET_ITEMS_MAX } from "@joes-learning-app/schema";
import type { DiscardOutcome } from "./discard";
import type { ResetFailure } from "./reset";

/** What Home says after a Discard, and what it does next. */
export interface DiscardNote {
  /** True when the topic was discarded and nothing went wrong. */
  readonly ok: boolean;
  readonly text: string;
  /** Load the topics again: the server's state changed, or is not known. */
  readonly reload: boolean;
  /** Offer the login page: the gate said no. */
  readonly signIn: boolean;
}

const note = (
  text: string,
  over: Partial<Omit<DiscardNote, "text">> = {},
): DiscardNote => ({ ok: false, reload: false, signIn: false, text, ...over });

/** The words of a failed reset, by its reason. */
function failedNote(
  title: string,
  reason: ResetFailure,
  status: number | undefined,
): DiscardNote {
  const code = status === undefined ? "" : ` (${String(status)})`;
  switch (reason) {
    case "not-found":
      return note(
        `${title} is no longer in the Library, so there was nothing to discard.`,
        { reload: true },
      );
    case "conflict":
      return note(
        `${title} was changing while Discard ran. Nothing was changed: try again.`,
        // It may have grown past the limit: loaded again, the next try says so.
        { reload: true },
      );
    case "unavailable":
      return note(
        `Discard did not work: the server could not be reached just now${code}. Nothing was changed: try again in a moment.`,
      );
    case "offline":
      return note(
        "Discard did not work: there is no connection. Nothing was changed on this phone: try again when it has signal.",
      );
    case "timeout":
      return note(
        "Discard did not work: the server was too slow. Nothing was changed on this phone: try again.",
      );
    case "signed-out":
      return note(
        "Discard did not work: you are signed out. Sign in, then try again.",
        { signIn: true },
      );
    case "status":
      return note(
        `Discard did not work: the server answered ${String(status)}. Nothing was changed.`,
      );
    case "invalid":
      return note(
        "Discard got an answer the app does not understand. The topics are loaded again to show where it stands.",
        { reload: true },
      );
  }
}

/** What it says when the topic was reset: what is left on this phone, if anything. */
function discardedNote(
  title: string,
  outcome: Extract<DiscardOutcome, { kind: "discarded" }>,
): DiscardNote {
  const unsent =
    outcome.unsent === true
      ? " Answers on this phone that are not sent yet will count when they arrive, so it may not show 0."
      : "";
  if (outcome.session === "kept") {
    return note(
      `${title} was discarded, but its session in progress could not be cleared on this phone.${unsent}`,
      { reload: true },
    );
  }
  return unsent === ""
    ? note(`${title} was discarded: it starts again from 0.`, {
        ok: true,
        reload: true,
      })
    : note(`${title} was discarded.${unsent}`, { reload: true });
}

/** What Home says about a Discard of the topic titled `title`. */
export function discardNote(
  outcome: DiscardOutcome,
  title: string,
): DiscardNote {
  switch (outcome.kind) {
    case "discarded":
      return discardedNote(title, outcome);
    case "needs-signal":
      return note(
        "Discard needs signal. Nothing was changed: try again when the phone is online.",
      );
    case "too-many":
      return note(
        `${title} has ${String(outcome.count)} items, and Discard can reset at most ${String(RESET_ITEMS_MAX)}. Nothing was changed.`,
        { reload: true },
      );
    case "failed":
      return failedNote(title, outcome.reason, outcome.status);
  }
}
