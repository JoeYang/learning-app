import {
  feedSchema,
  setFeedAnswerSchema,
  setFeedInputSchema,
} from "@joes-learning-app/schema";
import { z, type ZodError } from "zod";
import { StudyError, type OwnerClient, type ToolOutcome } from "./types";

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

/** The `get_feed` tool: the feed with its version, and the JSON that `set_feed` takes. */
export async function getFeed(client: OwnerClient): Promise<string> {
  const feed = await client.get("/api/owner/feed", feedSchema);
  const fetched =
    feed.lastFetchedAt === null
      ? "no phone has fetched it yet"
      : `last fetched by the phone ${feed.lastFetchedAt}`;
  const list =
    feed.entries.length === 0
      ? "The feed is empty."
      : [
          `${plural(feed.entries.length, "entry", "entries")}:`,
          ...feed.entries.map((entry) => {
            const warmup =
              entry.warmup.length === 0
                ? ""
                : ` (warm-up: ${entry.warmup.map((w) => `${w.item}/${w.q}`).join(", ")})`;
            return `${String(entry.rank)}. ${entry.item}: ${entry.why}${warmup}`;
          }),
        ].join("\n");
  return [
    `feed version ${String(feed.version)}; ${fetched}.`,
    list,
    "To change it, call set_feed with this JSON, and keep its version:",
    JSON.stringify({ version: feed.version, entries: feed.entries }),
  ].join("\n");
}

const conflictBody = z.object({ version: z.int() });
const problemsBody = z.object({ problems: z.array(z.string()) });

/**
 * The `set_feed` tool: replaces the feed. The input is checked here first, so that a bad feed
 * never reaches the API. A 409 says the version that is stored and to read the feed again; a
 * 400 lists each entry that the API refuses.
 */
export async function setFeed(
  client: OwnerClient,
  input: unknown,
): Promise<string> {
  const parsed = setFeedInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new StudyError(
      "rejected",
      `the feed is not valid, so nothing was sent:\n${issueLines(parsed.error)
        .map((line) => `- ${line}`)
        .join("\n")}`,
    );
  }
  try {
    const answer = await client.post(
      "/api/owner/feed",
      parsed.data,
      setFeedAnswerSchema,
    );
    return `The feed is set: version ${String(answer.version)}, ${plural(parsed.data.entries.length, "entry", "entries")}. The phone gets it the next time it opens the app.`;
  } catch (error) {
    if (error instanceof StudyError && error.kind === "conflict") {
      const stored = conflictBody.safeParse(error.body);
      throw new StudyError(
        "conflict",
        stored.success
          ? `the feed is at version ${String(stored.data.version)}, not ${String(parsed.data.version)}: it was changed after you read it. Call get_feed again, then call set_feed with the version it gives. Nothing was changed.`
          : `${error.message} Call get_feed again. Nothing was changed.`,
        { status: 409 },
      );
    }
    if (error instanceof StudyError && error.kind === "rejected") {
      const problems = problemsBody.safeParse(error.body);
      if (problems.success && problems.data.problems.length > 0) {
        throw new StudyError(
          "rejected",
          `the API refused the feed. Nothing was changed.\n${problems.data.problems.map((p) => `- ${p}`).join("\n")}`,
          { status: 400 },
        );
      }
    }
    throw error;
  }
}
