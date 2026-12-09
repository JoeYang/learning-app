/**
 * The part of the checker that found a problem. `screen` is an item that is too long for the
 * screen of its topic. `topic` is a bad topic file (and `items` a topic item with no folder).
 */
export type CheckName =
  | "folder"
  | "manifest"
  | "questions"
  | "files"
  | "entry"
  | "size"
  | "urls"
  | "bridge"
  | "done"
  | "runtime"
  | "browser"
  | "screen"
  | "topic"
  | "items";

/** One reason an item is refused. `message` says what is wrong and how to fix it. */
export interface CheckProblem {
  check: CheckName;
  message: string;
}

/** What the checker answers. `ok` is true exactly when `problems` is empty. */
export interface CheckResult {
  ok: boolean;
  problems: CheckProblem[];
}

/** Settings for a check. Every one is optional. Tests use them to set small caps. */
export interface CheckOptions {
  /** The most bytes in one file. Default: `ITEM_MAX_BYTES`. */
  maxBytes?: number;
  /** The time the headless run may take, in milliseconds. Default: 30 000. */
  timeoutMs?: number;
  /** The most clicks the headless run makes. Default: 300. */
  maxClicks?: number;
  /** A Chromium binary to run, in place of the one Playwright installed. */
  executablePath?: string;
}
