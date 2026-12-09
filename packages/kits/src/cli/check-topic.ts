import { parseArgs } from "node:util";
import { checkTopic } from "../check/check-topic";
import type { CheckResult } from "../check/types";
import { consoleIo, isMain, type Io } from "./io";

export const USAGE = `Usage: npm run check-topic <file>

Checks a topic file, such as content/topics/java-design-patterns.json: the schema, and that each
item of the topic has a folder next to the topics folder. It prints one line for each problem.
Exit code 0: the topic passed. 1: the topic was refused. 2: a usage or environment error.`;

/**
 * The `check-topic` command. It answers the exit code: 0 when the topic passes, 1 when it is
 * refused, 2 on a usage error or when the check could not run (something unexpected failed).
 * `check` is the check to run, and it is `checkTopic` unless a test says otherwise.
 */
export async function main(
  argv: string[],
  io: Io,
  check: (file: string) => Promise<CheckResult> = (file) => checkTopic(file),
): Promise<number> {
  let positionals: string[];
  let help: boolean;
  try {
    const parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { help: { type: "boolean", short: "h" } },
    });
    positionals = parsed.positionals;
    help = parsed.values.help === true;
  } catch (error) {
    return usageError(
      io,
      error instanceof Error ? error.message : String(error),
    );
  }
  if (help) {
    io.out(USAGE);
    return 0;
  }
  const [file] = positionals;
  if (file === undefined) {
    return usageError(
      io,
      "give the topic file to check, such as content/topics/java-design-patterns.json.",
    );
  }
  if (positionals.length > 1) {
    return usageError(io, `give one file, not ${String(positionals.length)}.`);
  }

  let result: CheckResult;
  try {
    result = await check(file);
  } catch (error) {
    io.err(
      `check-topic: error: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 2;
  }
  if (result.ok) {
    io.out(`check-topic: ${file}: passed`);
    return 0;
  }
  for (const problem of result.problems) {
    io.out(`FAIL ${problem.check}: ${oneLine(problem.message)}`);
  }
  return 1;
}

function usageError(io: Io, message: string): number {
  io.err(`check-topic: ${message}`);
  io.err(USAGE);
  return 2;
}

/** A message on one line, so that each problem is one line of output. */
function oneLine(message: string): string {
  return message.replace(/\s+/g, " ").trim();
}

// Run as a command, not when a test imports `main`.
if (isMain(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), consoleIo);
}
