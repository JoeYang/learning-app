import type { Answer } from "../types";

/** The most problems a 400 lists. The rest are counted. */
const mostProblems = 20;

/**
 * The 400 for a write that names things the store does not allow: `error` says how many
 * problems `what` has and gives the first, and `problems` lists them, up to 20 and then how
 * many more. Each problem is "where: what", as the route words it.
 */
export function problemsAnswer(
  what: string,
  problems: readonly string[],
): Answer {
  const count = problems.length;
  const shown =
    count > mostProblems
      ? [
          ...problems.slice(0, mostProblems),
          `and ${String(count - mostProblems)} more`,
        ]
      : [...problems];
  return {
    status: 400,
    body: {
      error: `${what} has ${String(count)} ${count === 1 ? "problem" : "problems"}; the first is ${problems[0] ?? ""}`,
      problems: shown,
    },
  };
}
