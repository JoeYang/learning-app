import { createOwnerClient, NO_TOKEN_MESSAGE } from "./client";
import { loadConfig } from "./config";
import { readSession, writeSession } from "./session";
import type { ToolContext } from "./server";
import { StudyError, type Paths, type Session } from "./types";

export interface ContextOptions {
  /** The environment: `process.env`, unless a test gives its own. */
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** The repo root, unless a test gives its own. */
  readonly repoRoot?: string;
  /** Where a problem is logged: stderr, never stdout, which is the protocol. */
  readonly log?: (line: string) => void;
  readonly now?: () => Date;
  /** `fetch`, unless a test gives its own. */
  readonly fetch?: typeof fetch;
  /** The time one request may take, unless a test gives its own. */
  readonly timeoutMs?: number;
}

/**
 * Makes the function that gives each tool call what it needs. It reads the environment and the
 * session file on every call, so that a new token or a new login works without a restart. With
 * no token, or with no usable session, it throws the `StudyError` that says so; the server has
 * still started and listed its tools. Cookies that the site renews are saved, atomically, in
 * the session file; a fault of that is logged and does not fail the call.
 */
export function makeContext(
  options: ContextOptions = {},
): () => Promise<ToolContext> {
  const log =
    options.log ??
    ((line: string) => {
      console.error(line);
    });
  const now = options.now ?? (() => new Date());
  return async () => {
    const config = loadConfig({
      env: options.env ?? process.env,
      ...(options.repoRoot === undefined ? {} : { repoRoot: options.repoRoot }),
    });
    if (config.token === null) {
      throw new StudyError("config", NO_TOKEN_MESSAGE);
    }
    const session = await readSession(config.paths.sessionFile);
    const client = createOwnerClient({
      site: session.site,
      token: config.token,
      cookies: session.cookies,
      onCookies: (renewed) =>
        saveRenewed(config.paths, session, renewed, now(), log),
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
      ...(options.timeoutMs === undefined
        ? {}
        : { timeoutMs: options.timeoutMs }),
    });
    return { client, paths: config.paths };
  };
}

async function saveRenewed(
  paths: Paths,
  session: Session,
  renewed: Readonly<Record<string, string>>,
  now: Date,
  log: (line: string) => void,
): Promise<void> {
  const changed = Object.entries(renewed).some(
    ([name, value]) => session.cookies[name] !== value,
  );
  if (!changed) {
    return;
  }
  try {
    await writeSession(paths.sessionFile, {
      ...session,
      cookies: { ...session.cookies, ...renewed },
      savedAt: now.toISOString(),
    });
  } catch (error) {
    log(
      `study: the renewed cookies could not be saved: ${error instanceof StudyError ? error.message : "unknown fault"}`,
    );
  }
}
