import {
  CommandFailed,
  type Env,
  type Report,
  type Runner,
} from "../deploy/run";

/** One call that the code under test made to its runner. */
export interface Call {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Env | undefined;
  /** The command and its arguments as one line, as a person would type them. */
  readonly line: string;
}

/**
 * What a fake runner answers for a call: a string (its stdout), an Error (it fails), or
 * nothing (it succeeds and prints nothing).
 */
export type Answer = string | Error | undefined;

/** A runner that runs nothing: it answers from `script` and writes down every call. */
export function fakeRunner(
  script: (call: Call) => Answer | Promise<Answer> = () => "",
): { run: Runner; calls: Call[]; lines: () => string[] } {
  const calls: Call[] = [];
  const run: Runner = async (command, args, env) => {
    const call = { command, args, env, line: [command, ...args].join(" ") };
    calls.push(call);
    const answer = await script(call);
    if (answer instanceof Error) {
      throw answer;
    }
    return answer ?? "";
  };
  return { run, calls, lines: () => calls.map((call) => call.line) };
}

/** A program that ran and failed, as the real runner would say it. */
export function failed(stderr: string, code = 1): CommandFailed {
  return new CommandFailed("a-program", [], { stderr, code });
}

/** A report that keeps what is said and noted. */
export function fakeReport(): Report & { said: string[]; noted: string[] } {
  const said: string[] = [];
  const noted: string[] = [];
  return {
    said,
    noted,
    say: (line) => {
      said.push(line);
    },
    note: (text) => {
      noted.push(text);
    },
  };
}
