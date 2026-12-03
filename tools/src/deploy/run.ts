import {
  spawn as nodeSpawn,
  type ChildProcess,
  type SpawnOptions,
} from "node:child_process";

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

/** The part of `spawn` that the runner uses; a test gives it a fake. */
export type Spawn = (
  command: string,
  args: readonly string[],
  options: SpawnOptions,
) => ChildProcess;

export interface RunnerOptions {
  /** The folder every program runs in. Default: this process's. */
  readonly cwd?: string | undefined;
  readonly spawn?: Spawn | undefined;
  /** The most that one program may print on each of stdout and stderr, in bytes. */
  readonly maxOutput?: number | undefined;
}

const defaultMaxOutput = 32 * 1024 * 1024;

/**
 * The real runner. stdin is the terminal's, so that a program that must ask something
 * (the AWS command line asks for an MFA code) can; stdout and stderr are collected.
 */
export function createRunner(options: RunnerOptions = {}): Runner {
  const spawn: Spawn = options.spawn ?? nodeSpawn;
  const limit = options.maxOutput ?? defaultMaxOutput;

  return (command, args, env) =>
    new Promise<string>((resolve, reject) => {
      let child: ChildProcess;
      try {
        const given = env ?? process.env;
        const clean: Record<string, string> = {};
        for (const [name, text] of Object.entries(given)) {
          if (text !== undefined) {
            clean[name] = text;
          }
        }
        child = spawn(command, args, {
          cwd: options.cwd,
          env: clean,
          stdio: ["inherit", "pipe", "pipe"],
          shell: false,
        });
      } catch (error) {
        reject(startFailure(command, args, error));
        return;
      }

      let stdout = "";
      let stderr = "";
      let over = false;
      let finished = false;
      const finish = (action: () => void) => {
        if (!finished) {
          finished = true;
          action();
        }
      };
      const collect = (which: "out" | "err") => (chunk: Buffer | string) => {
        if (over) {
          return;
        }
        const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");
        if (which === "out") {
          stdout += text;
        } else {
          stderr += text;
        }
        if (stdout.length > limit || stderr.length > limit) {
          over = true;
          child.kill();
          finish(() => {
            reject(
              new CommandFailed(
                command,
                args,
                {},
                `${command} printed more than ${String(limit)} bytes and was stopped`,
              ),
            );
          });
        }
      };
      child.stdout?.on("data", collect("out"));
      child.stderr?.on("data", collect("err"));
      child.on("error", (error) => {
        finish(() => {
          reject(startFailure(command, args, error));
        });
      });
      child.on("close", (code, signal) => {
        finish(() => {
          if (code === 0) {
            resolve(stdout);
          } else {
            reject(
              new CommandFailed(command, args, {
                stdout,
                stderr,
                code: code ?? signal,
              }),
            );
          }
        });
      });
    });
}

function startFailure(
  command: string,
  args: readonly string[],
  error: unknown,
): CommandFailed {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  if (code === "ENOENT") {
    return new CommandFailed(
      command,
      args,
      { code },
      `the program "${command}" was not found: install it and try again`,
    );
  }
  const why = error instanceof Error ? error.message : String(error);
  return new CommandFailed(
    command,
    args,
    { code },
    `the program "${command}" could not start: ${why}`,
  );
}
