import { homedir } from "node:os";
import { createOwnerClient, NO_TOKEN_MESSAGE } from "../client";
import { loadConfig } from "../config";
import { fetchEvents, freshEvents, newestReceived } from "../results";
import { readLocal } from "../results-file";
import { readSession } from "../session";
import {
  HOOK_TIMEOUT_MS,
  StudyError,
  SYNC_OVERLAP_MS,
  type OwnerClient,
  type Paths,
} from "../types";
import { isMain } from "./io";

/** The day as the note shows it: `Mon 1 Dec`, in the time zone of the person, or of `timeZone`. */
export function formatDay(time: number, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(timeZone === undefined ? {} : { timeZone }),
  }).formatToParts(time);
  const part = (type: string): string =>
    parts.find((candidate) => candidate.type === type)?.value ?? "";
  return `${part("weekday")} ${part("day")} ${part("month")}`;
}

/**
 * Counts the events that the site has and the results file has not, asking from the same
 * overlap as `sync_results`, and says it in one line: `3 new results since Mon 1 Dec`, where the
 * day is the newest event that is synced, or `3 new results (none synced yet)`. It only reads:
 * it makes GET requests, and writes no file.
 */
export async function countNewResults(
  client: OwnerClient,
  paths: Paths,
  timeZone?: string,
): Promise<string> {
  const local = await readLocal(paths.resultsFile);
  const newest = newestReceived(local.events);
  const since =
    newest === undefined
      ? undefined
      : new Date(newest - SYNC_OVERLAP_MS).toISOString();
  const fresh = freshEvents(
    new Set(local.events.map((event) => event.id)),
    await fetchEvents(client, since),
  );
  return newest === undefined
    ? `${String(fresh.length)} new results (none synced yet)`
    : `${String(fresh.length)} new results since ${formatDay(newest, timeZone)}`;
}

/** The first sentence of a message, on one line and not long: the reason in the note of a fault. */
function reasonOf(error: unknown): string {
  if (!(error instanceof StudyError)) {
    return "an internal error";
  }
  const sentence = error.message.split(/\.\s|\n/, 1)[0] ?? "";
  const line = sentence.replace(/\s+/g, " ").trim().replace(/\.$/, "");
  return line.length > 120 ? `${line.slice(0, 120)}…` : line;
}

/** What the note needs from the outside. A test gives its own. */
export interface HookIo {
  out(line: string): void;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly repoRoot?: string;
  readonly home?: string;
  readonly timeZone?: string;
  readonly fetch?: typeof fetch;
  /** The time the whole note may take. Default: `HOOK_TIMEOUT_MS`. */
  readonly timeoutMs?: number;
}

/**
 * The SessionStart hook: prints one line, `N new results since <date>`, or, when it cannot find
 * out, `study: could not check for new results (<reason>)`. It changes nothing: it reads the
 * results file and the session, makes GET requests, ignores the cookies that come back, and
 * stops after `HOOK_TIMEOUT_MS`. It always answers 0, so that a start of Claude Code never
 * waits on it or fails because of it.
 */
export async function main(io: HookIo): Promise<number> {
  const timeoutMs = io.timeoutMs ?? HOOK_TIMEOUT_MS;
  const fault = (reason: string): string =>
    `study: could not check for new results (${reason})`;

  const check = async (): Promise<string> => {
    const config = loadConfig({
      env: io.env,
      ...(io.repoRoot === undefined ? {} : { repoRoot: io.repoRoot }),
      ...(io.home === undefined ? {} : { home: io.home }),
    });
    if (config.token === null) {
      throw new StudyError("config", NO_TOKEN_MESSAGE);
    }
    const session = await readSession(config.paths.sessionFile);
    const client = createOwnerClient({
      site: session.site,
      token: config.token,
      cookies: session.cookies,
      timeoutMs,
      signal: AbortSignal.timeout(timeoutMs),
      ...(io.fetch === undefined ? {} : { fetch: io.fetch }),
    });
    return countNewResults(client, config.paths, io.timeZone);
  };

  // The requests end at the deadline by themselves; this stops anything else that would not.
  let timer: NodeJS.Timeout | undefined;
  const tooLong = new Promise<string>((resolve) => {
    timer = setTimeout(() => {
      resolve(fault("it took too long"));
    }, timeoutMs + 250);
    timer.unref();
  });
  let line: string;
  try {
    line = await Promise.race([check(), tooLong]);
  } catch (error) {
    line = fault(reasonOf(error));
  } finally {
    clearTimeout(timer);
  }
  io.out(line);
  return 0;
}

// Run as a command, not when a test imports `main`.
if (isMain(import.meta.url)) {
  process.exitCode = await main({
    out: (line) => {
      console.log(line);
    },
    env: process.env,
    home: homedir(),
  });
}
