import { isDone } from "./messages";
import type { CheckName, CheckProblem } from "./types";

/** The most messages kept for checking. More than this is a fault. */
export const MAX_MESSAGES = 1000;
/** The most problems listed. The rest are counted. */
export const MAX_PROBLEMS = 30;

/** What an item did while it ran, as the checker saw it. */
export class Findings {
  readonly problems: CheckProblem[] = [];
  /** The messages kept for checking: JSON text, or null when a message was not plain data. */
  readonly messages: (string | null)[] = [];
  /** True once the item posted a message of type `done`, whatever else was wrong with it. */
  doneSeen = false;
  /** Set when the run is over, so that a drive that outlived the time cap stops clicking. */
  over = false;
  private total = 0;
  private skipped = 0;
  private readonly seen = new Set<string>();

  /** Adds a problem once. The same fault, however often it happens, is one line. */
  add(check: CheckName, message: string): void {
    const key = `${check}\0${message}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    if (this.problems.length < MAX_PROBLEMS) {
      this.problems.push({ check, message });
    } else {
      this.skipped += 1;
    }
  }

  /** Keeps a message that came from the item's frame. */
  receive(text: string | null): void {
    this.total += 1;
    if (text !== null && isDone(text)) this.doneSeen = true;
    if (this.total <= MAX_MESSAGES) {
      this.messages.push(text);
    } else {
      this.add(
        "runtime",
        `the item sent more than ${String(MAX_MESSAGES)} messages. Send progress at each step, not in a loop.`,
      );
    }
  }

  /** The problems, with a last line that counts those left out. */
  list(): CheckProblem[] {
    if (this.skipped === 0) return this.problems;
    return [
      ...this.problems,
      {
        check: "runtime",
        message: `${String(this.skipped)} more problems were left out.`,
      },
    ];
  }
}
