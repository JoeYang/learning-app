import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { checkItem } from "../check/check-item";
import type { CheckResult } from "../check/types";

/** Where `main` writes. A line has no newline at its end. */
export interface Io {
  out(line: string): void;
  err(line: string): void;
}

export const USAGE = `Usage: npm run check-item <folder>

Checks an item folder, such as content/java-observer-1, and prints one line for each problem.
Exit code 0: the item passed. 1: the item was refused. 2: a usage or environment error.`;

/**
 * The `check-item` command. It answers the exit code: 0 when the item passes, 1 when it is
 * refused, 2 on a usage error or when the check could not run (Chromium would not start, or
 * something unexpected failed). `check` is the check to run, and it is `checkItem` unless a test
 * says otherwise.
 */
export async function main(
  argv: string[],
  io: Io,
  check: (folder: string) => Promise<CheckResult> = (folder) =>
    checkItem(folder),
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
  const [folder] = positionals;
  if (folder === undefined) {
    return usageError(io, "give the folder of the item to check.");
  }
  if (positionals.length > 1) {
    return usageError(
      io,
      `give one folder, not ${String(positionals.length)}.`,
    );
  }

  let result: CheckResult;
  try {
    result = await check(folder);
  } catch (error) {
    io.err(
      `check-item: error: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 2;
  }
  if (result.ok) {
    io.out(`check-item: ${folder}: passed`);
    return 0;
  }
  for (const problem of result.problems) {
    io.out(`FAIL ${problem.check}: ${oneLine(problem.message)}`);
  }
  return result.problems.some((p) => p.check === "browser") ? 2 : 1;
}

function usageError(io: Io, message: string): number {
  io.err(`check-item: ${message}`);
  io.err(USAGE);
  return 2;
}

/** A message on one line, so that each problem is one line of output. */
function oneLine(message: string): string {
  return message.replace(/\s+/g, " ").trim();
}

// Run as a command, not when a test imports `main`.
if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exitCode = await main(process.argv.slice(2), {
    out: (line) => {
      console.log(line);
    },
    err: (line) => {
      console.error(line);
    },
  });
}
