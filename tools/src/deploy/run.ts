/** The environment a command runs in: exactly these variables. */
export type Env = Readonly<Record<string, string | undefined>>;

/**
 * Runs one program, with no shell, and answers what it printed on stdout. It throws
 * CommandFailed when the program is missing, cannot start, or does not exit with 0.
 * `env` is the whole environment of the program; without it the program gets this
 * process's own. Every step of the deploy runs its programs through one of these, so
 * that a test gives it a fake and nothing real runs.
 */
export type Runner = (
  command: string,
  args: readonly string[],
  env?: Env,
) => Promise<string>;

/** What the deploy says and notes while it goes. Notes are shown at the end of a dry run. */
export interface Report {
  say(line: string): void;
  note(text: string): void;
}

/** A program that did not run, or did not succeed. */
export class CommandFailed extends Error {
  readonly command: string;
  readonly args: readonly string[];
  readonly stdout: string;
  readonly stderr: string;
  readonly code: number | string | null;

  constructor(
    command: string,
    args: readonly string[],
    detail: { stdout?: string; stderr?: string; code?: number | string | null },
    message?: string,
  ) {
    const stderr = detail.stderr ?? "";
    const stdout = detail.stdout ?? "";
    super(
      message ??
        `${[command, ...args].join(" ")} failed${
          detail.code === undefined || detail.code === null
            ? ""
            : ` (exit ${String(detail.code)})`
        }: ${tail(stderr.trim() === "" ? stdout : stderr)}`,
    );
    this.name = "CommandFailed";
    this.command = command;
    this.args = args;
    this.stdout = stdout;
    this.stderr = stderr;
    this.code = detail.code ?? null;
  }
}

/** The deploy stopped, at this step. Nothing more was done after it. */
export class DeployError extends Error {
  readonly step: string;

  constructor(step: string, detail: string, options?: ErrorOptions) {
    super(`${step}: ${detail}`, options);
    this.name = "DeployError";
    this.step = step;
  }
}

const tailLength = 1500;

/** The end of a long text, where a program says why it stopped. */
export function tail(text: string): string {
  const trimmed = text.trim();
  return trimmed.length <= tailLength
    ? trimmed
    : `…${trimmed.slice(-tailLength)}`;
}
