import type { ZodError } from "zod";
import { StudyError, type ToolOutcome } from "./types";

/** A count with its noun: `1 event`, `2 events`, `2 entries`. */
export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${String(n)} ${n === 1 ? one : many}`;

/**
 * Runs a tool and answers what Claude is told. A `StudyError` is an expected fault: its message
 * is the answer, with `ok` false. Anything else is a bug of this server: Claude is told only
 * that it is an internal error, and the log (stderr, never stdout, which is the protocol) gets
 * the name of the error and its frames, not its message, so that no secret can get into it.
 */
export async function runTool(
  task: () => Promise<string>,
  log: (line: string) => void = (line) => {
    console.error(line);
  },
): Promise<ToolOutcome> {
  try {
    return { ok: true, text: await task() };
  } catch (error) {
    if (error instanceof StudyError) {
      return { ok: false, text: error.message };
    }
    const frames =
      error instanceof Error
        ? (error.stack ?? "")
            .split("\n")
            .filter((line) => line.trimStart().startsWith("at "))
            .join("\n")
        : "";
    log(
      `study: internal error: ${error instanceof Error ? error.name : typeof error}\n${frames}`,
    );
    return {
      ok: false,
      text: "internal error: this is a fault of the study server, not of the request. See its log (stderr).",
    };
  }
}

/** The first problems of a failed parse, one line each: where, and what is wrong. */
export function issueLines(error: ZodError, most = 8): string[] {
  const lines = error.issues.slice(0, most).map((issue) => {
    const where = issue.path.join(".");
    return `${where === "" ? "the input" : where}: ${issue.message}`;
  });
  if (error.issues.length > most) {
    lines.push(`and ${String(error.issues.length - most)} more`);
  }
  return lines;
}
