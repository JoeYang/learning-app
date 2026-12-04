import type { ZodType } from "zod";

/** A sync asks from this long before the newest event it has, to catch an event stored late. */
export const SYNC_OVERLAP_MS = 15 * 60 * 1000;
/** The time one request to the API may take, in milliseconds. */
export const REQUEST_TIMEOUT_MS = 15_000;
/** The time the start-of-session hook may take in all, in milliseconds. */
export const HOOK_TIMEOUT_MS = 5_000;
/** The time the upload of one entry file to S3 may take: the file is up to 25 MiB. */
export const UPLOAD_TIMEOUT_MS = 120_000;

/** What went wrong, as a program can tell it apart. */
export const ERROR_KINDS = [
  "config",
  "not-signed-in",
  "bad-token",
  "rate-limited",
  "conflict",
  "rejected",
  "not-found",
  "unavailable",
  "unexpected",
  "local-file",
  "check-failed",
] as const;
export type ErrorKind = (typeof ERROR_KINDS)[number];

/** What the API answered, kept when an error comes from an answer. */
export interface AnswerDetail {
  readonly status?: number;
  readonly body?: unknown;
}

/**
 * A fault that a tool can name to Claude. Its message is written to be shown: it says what
 * is wrong and what to do, and it never holds the owner token, a cookie or the passcode.
 */
export class StudyError extends Error {
  readonly kind: ErrorKind;
  readonly status: number | undefined;
  readonly body: unknown;

  constructor(kind: ErrorKind, message: string, detail: AnswerDetail = {}) {
    super(message);
    this.name = "StudyError";
    this.kind = kind;
    this.status = detail.status;
    this.body = detail.body;
  }
}

/** What a tool answers: `ok` is false for an error, and `text` says what happened. */
export interface ToolOutcome {
  readonly ok: boolean;
  readonly text: string;
}

/** What the login gives back, and what is kept in the session file. */
export interface Session {
  /** The site's origin, such as `https://d111111abcdef8.cloudfront.net`. */
  readonly site: string;
  /** The CloudFront cookies, by name. */
  readonly cookies: Readonly<Record<string, string>>;
  /** When the cookies were saved, as a UTC time. */
  readonly savedAt: string;
}

/** The places this package reads and writes. */
export interface Paths {
  readonly repoRoot: string;
  /** `results/events.jsonl`: every event that was synced. */
  readonly resultsFile: string;
  /** `content/`: where the folders of the items are. */
  readonly contentDir: string;
  /** The session file, outside the repo. */
  readonly sessionFile: string;
}

/**
 * The owner routes of the API, as one place for the cookies, the token, the headers and the
 * mapping of every fault to a `StudyError`. `path` starts with `/api/owner/`. The answer is
 * checked with `schema` before it is returned.
 */
export interface OwnerClient {
  get<T>(
    path: string,
    schema: ZodType<T>,
    query?: Readonly<Record<string, string>>,
  ): Promise<T>;
  post<T>(path: string, body: unknown, schema: ZodType<T>): Promise<T>;
}
