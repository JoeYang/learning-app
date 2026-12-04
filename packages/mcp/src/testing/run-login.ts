import { main, type LoginIo } from "../cli/login";

/** What a run of the login printed, and the exit code. */
export interface Run {
  readonly code: number;
  readonly out: string[];
  readonly err: string[];
  /** Everything that was printed, on one text. */
  readonly all: string;
}

/**
 * Runs `study-login` in this process with a passcode on stdin and the session file of the test.
 * `options` may give another passcode (in the key `passcode`) or any other part of `LoginIo`.
 */
export async function runLogin(
  where: { readonly passcode: string; readonly file: string },
  argv: string[],
  options: Partial<LoginIo> & { passcode?: string } = {},
): Promise<Run> {
  const out: string[] = [];
  const err: string[] = [];
  const { passcode = where.passcode, ...rest } = options;
  const code = await main(argv, {
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    readPasscode: () => Promise.resolve(passcode),
    env: { STUDY_SESSION_FILE: where.file },
    timeoutMs: 1000,
    ...rest,
  });
  return { code, out, err, all: [...out, ...err].join("\n") };
}
