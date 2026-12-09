import { join, relative } from "node:path";
import {
  TOPIC_MAX_BYTES,
  publishTopicAnswerSchema,
  slugId,
  topicSchema,
  type Topic,
} from "@joes-learning-app/schema";
import { z } from "zod";
import { resolveItemFolder } from "./item-folder";
import { readRegularFile } from "./safe-read";
import { issueLines, plural } from "./tools";
import { StudyError, type OwnerClient, type Paths } from "./types";

export interface PublishTopicDeps {
  readonly client: OwnerClient;
  readonly paths: Paths;
}

const NOT_SENT = "Nothing was sent.";
const UNCHANGED = "Nothing was changed.";
const UNKNOWN =
  "It is not known whether the topic went live: call list_topics to see which version is live.";

const conflictBody = z.object({ version: z.int() });
const problemsBody = z.object({ problems: z.array(z.string()) });

/**
 * The same error with a note at the end of its message, keeping its kind, status and body. A
 * message that already ends with the note keeps it once.
 */
function withNote(error: StudyError, note: string): StudyError {
  const message = error.message.endsWith(note)
    ? error.message
    : `${error.message} ${note}`;
  return new StudyError(error.kind, message, {
    ...(error.status === undefined ? {} : { status: error.status }),
    body: error.body,
  });
}

/**
 * The topic in `content/topics/<id>.json`, checked with the schema, or an error that says
 * what is wrong with the file. The folder is found as an item folder is (`item-folder.ts`:
 * followed through every link, and only a direct child of the real `content/`), and the file
 * is read as a manifest is (`safe-read.ts`: not through a link, at most `TOPIC_MAX_BYTES`).
 */
async function readTopic(paths: Paths, id: string): Promise<Topic> {
  const shown = `content/topics/${id}.json`;
  const folder = await resolveItemFolder(
    paths,
    relative(paths.repoRoot, join(paths.contentDir, "topics")),
    "content/topics must be a folder directly inside content/, not a link that leads out of it.",
  );
  const { bytes } = await readRegularFile({
    file: join(folder, `${id}.json`),
    what: shown,
    maxBytes: TOPIC_MAX_BYTES,
    limit: "256 KiB",
  });
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new StudyError("local-file", `${shown} is not JSON.`);
  }
  const parsed = topicSchema.safeParse(value);
  if (!parsed.success) {
    throw new StudyError(
      "local-file",
      `${shown} is not a valid topic:\n${issueLines(parsed.error)
        .map((line) => `- ${line}`)
        .join("\n")}`,
    );
  }
  if (parsed.data.id !== id) {
    throw new StudyError(
      "local-file",
      `${shown} holds the topic "${parsed.data.id}": a topic's id must be the name of its file.`,
    );
  }
  return parsed.data;
}

/** The error of a refused publish, said for a topic: the version to raise, or the items to fix. */
function refusal(error: StudyError, topic: Topic): StudyError {
  if (error.kind === "conflict") {
    const stored = conflictBody.safeParse(error.body);
    if (stored.success) {
      return new StudyError(
        "conflict",
        `version ${String(topic.version)} of ${topic.id} is not above ${String(stored.data.version)}, the version that is stored. Raise version in content/topics/${topic.id}.json, then publish it again. ${UNCHANGED}`,
        { status: 409, body: error.body },
      );
    }
  }
  if (error.kind === "rejected") {
    const problems = problemsBody.safeParse(error.body);
    if (problems.success && problems.data.problems.length > 0) {
      return new StudyError(
        "rejected",
        `the API refused the topic. ${UNCHANGED}\n${problems.data.problems.map((p) => `- ${p}`).join("\n")}`,
        { status: 400, body: error.body },
      );
    }
  }
  const unknown = error.kind === "unavailable" || error.kind === "unexpected";
  return withNote(error, unknown ? UNKNOWN : UNCHANGED);
}

/**
 * The `publish_topic` tool. In this order, and each step only when the one before passed:
 *
 * 1. the id must be a slug, so that it names one file and climbs out of no folder;
 * 2. `content/topics/<id>.json` is read and checked against the schema, and its id must be
 *    the name of the file; when it is not, no request is made;
 * 3. the topic is posted to `POST /api/owner/topics/publish`, the one call that makes it live.
 *
 * A refusal of the API (a version that is not above the stored one, or an item that is not
 * published, is retired or is in another live topic) changes nothing. A fault that gave no
 * answer says that it is not known whether the topic went live, and to look at `list_topics`.
 */
export async function publishTopic(
  deps: PublishTopicDeps,
  id: string,
): Promise<string> {
  const valid = slugId.safeParse(id);
  if (!valid.success) {
    throw new StudyError(
      "rejected",
      `the topic id is not valid. ${NOT_SENT}\n${issueLines(valid.error)
        .map((line) => `- ${line}`)
        .join("\n")}`,
    );
  }
  let topic: Topic;
  try {
    topic = await readTopic(deps.paths, valid.data);
  } catch (error) {
    throw error instanceof StudyError ? withNote(error, NOT_SENT) : error;
  }
  try {
    const live = await deps.client.post(
      "/api/owner/topics/publish",
      { topic },
      publishTopicAnswerSchema,
    );
    const items = topic.phases.reduce((n, phase) => n + phase.items.length, 0);
    return `Published the topic ${live.id} version ${String(live.version)}: it went live at ${live.publishedAt}. It lists ${plural(items, "item")} in ${plural(topic.phases.length, "phase")}.`;
  } catch (error) {
    throw error instanceof StudyError ? refusal(error, topic) : error;
  }
}
