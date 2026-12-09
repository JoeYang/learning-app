import { constants } from "node:fs";
import { open, stat } from "node:fs/promises";
import { basename } from "node:path";
import {
  TOPIC_MAX_BYTES,
  topicSchema,
  type Topic,
} from "@joes-learning-app/schema";
import type { CheckProblem } from "./types";

/**
 * The most bytes in a topic file: the limit of `packages/schema`, so that a file that passes
 * `check-topic` is not too big for `publish_topic` or for the API.
 */
export { TOPIC_MAX_BYTES };

const HINT =
  "Give the path of a topic file, such as content/topics/java-design-patterns.json.";

export interface TopicRead {
  /** Every fault found. Empty when the file is a good topic. */
  problems: CheckProblem[];
  /** The topic, parsed by the schema. It is set only when there is no problem. */
  topic: Topic | undefined;
}

/**
 * Reads a topic file and checks it against the schema. Its size is read first, from the folder
 * entry, and a file over `maxBytes` is not parsed. Only a regular file is opened, so a named
 * pipe cannot make the check wait. Every fault is a `topic` problem that names the file and,
 * for the schema, the field. The schema decides what is valid, and every issue is listed.
 */
export async function readTopicFile(
  file: string,
  maxBytes: number = TOPIC_MAX_BYTES,
): Promise<TopicRead> {
  const fail = (message: string): TopicRead => ({
    problems: [{ check: "topic", message }],
    topic: undefined,
  });
  const tooBig = (size: number) =>
    fail(
      `${file} is ${String(size)} bytes. The most allowed is ${String(maxBytes)} bytes.`,
    );

  let text: string;
  try {
    const before = await stat(file);
    if (!before.isFile()) return fail(`${file} is not a file. ${HINT}`);
    if (before.size > maxBytes) return tooBig(before.size);
    const handle = await open(file, constants.O_RDONLY);
    try {
      // The size again, from the open file: a file that grew in between is refused too.
      const { size } = await handle.stat();
      if (size > maxBytes) return tooBig(size);
      const buffer = Buffer.alloc(size);
      const { bytesRead } = await handle.read(buffer, 0, size, 0);
      text = buffer.subarray(0, bytesRead).toString("utf8");
    } finally {
      await handle.close();
    }
  } catch (error) {
    return fail(
      errorCode(error) === "ENOENT"
        ? `${file} does not exist. ${HINT}`
        : `could not read ${file}: ${errorText(error)}.`,
    );
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return fail(`${file} is not valid JSON: ${errorText(error)}`);
  }
  const parsed = topicSchema.safeParse(raw);
  if (parsed.success) {
    // A topic file is `<id>.json`: `new-item --topic <id>` finds it by the id, and so a file
    // with another name would be one that the commands do not agree on.
    const wanted = `${parsed.data.id}.json`;
    if (basename(file) !== wanted) {
      return fail(
        `${file}: id: the id is ${JSON.stringify(parsed.data.id)}, so the file must be named ${wanted}, not ${basename(file)}. Rename the file, or change the id.`,
      );
    }
    return { problems: [], topic: parsed.data };
  }
  return {
    problems: parsed.error.issues.map((issue) => ({
      check: "topic",
      message: `${file}: ${issue.path.length === 0 ? "(whole file)" : issue.path.join(".")}: ${issue.message}`,
    })),
    topic: undefined,
  };
}

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : undefined;
}

function errorText(error: unknown): string {
  return (
    errorCode(error) ?? (error instanceof Error ? error.message : String(error))
  );
}
