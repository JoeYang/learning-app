import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { sessionPath } from "./session";
import { StudyError, type Paths } from "./types";

/** What the server reads from its environment, and where it reads and writes. */
export interface Config {
  /** The owner token, or null when `STUDY_OWNER_TOKEN` is missing or blank. */
  readonly token: string | null;
  readonly paths: Paths;
}

export interface ConfigOptions {
  /** The environment: `process.env`, unless a test gives its own. */
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** The repo's root, unless a test gives its own. */
  readonly repoRoot?: string;
  readonly home?: string;
}

/** Printable ASCII with no space: what a header value may safely hold. */
const TOKEN_SHAPE = /^[\x21-\x7e]{8,512}$/;

/**
 * Reads the environment. The repo root comes from where this file is (`packages/mcp/src`),
 * not from the working directory, which is whatever started the server. A missing or blank
 * `STUDY_OWNER_TOKEN` is not an error here: the server starts without it, and each tool
 * says so when it is called. A token that could not go in a header is refused, and the
 * message does not repeat it.
 */
export function loadConfig(options: ConfigOptions = {}): Config {
  const env = options.env ?? process.env;
  const repoRoot =
    options.repoRoot ?? resolve(import.meta.dirname, "..", "..", "..");
  const paths: Paths = {
    repoRoot,
    resultsFile: join(repoRoot, "results", "events.jsonl"),
    contentDir: join(repoRoot, "content"),
    sessionFile: sessionPath(env, options.home ?? homedir()),
  };
  const raw = env.STUDY_OWNER_TOKEN?.trim();
  if (raw === undefined || raw === "") {
    return { token: null, paths };
  }
  if (!TOKEN_SHAPE.test(raw)) {
    throw new StudyError(
      "config",
      "STUDY_OWNER_TOKEN is not an owner token: it must be the one line of .deploy/owner-token, with no spaces. Export it again.",
    );
  }
  return { token: raw, paths };
}
