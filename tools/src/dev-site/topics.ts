import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { StudyError, readRegularFile } from "@joes-learning-app/mcp";
import {
  TOPIC_MAX_BYTES,
  topicSchema,
  type Topic,
  type TopicsIndexEntry,
} from "@joes-learning-app/schema";
import { codeOf } from "./folder";
import { firstIssue, tidy } from "./seed";

export interface TopicSeedOptions {
  /** The `content/` folder: the topics are the `.json` files of `content/topics`. */
  readonly contentDir: string;
  /** The `publishedAt` of every topic: one time, so that the topics keep the order of their ids. */
  readonly publishedAt: string;
  /** The ids of the seeded items. A topic may list only these, as publishing allows only live items. */
  readonly items: ReadonlySet<string>;
  /** Takes one line of the terminal for each file that was left out, and for a folder that cannot be read. */
  readonly log: (line: string) => void;
}

/** The topic in a file, or why it is not one. */
async function read(
  folder: string,
  name: string,
): Promise<{ readonly topic: Topic } | { readonly reason: string }> {
  let text: string;
  try {
    const { bytes } = await readRegularFile({
      file: join(folder, name),
      what: "the file",
      maxBytes: TOPIC_MAX_BYTES,
      limit: "256 KiB",
    });
    text = bytes.toString("utf8");
  } catch (error) {
    if (error instanceof StudyError) {
      return { reason: error.message.replace(/^the file /, "it ") };
    }
    throw error;
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { reason: "it is not JSON." };
  }
  const parsed = topicSchema.safeParse(value);
  if (!parsed.success) {
    return {
      reason: `it is not a valid topic (${firstIssue(parsed.error)}).`,
    };
  }
  if (`${parsed.data.id}.json` !== name) {
    return {
      reason: `it holds the topic ${JSON.stringify(parsed.data.id)}, and a topic's id must be the name of its file.`,
    };
  }
  return { topic: parsed.data };
}

/**
 * The names of the `.json` files of `content/topics`, in the order of the ids they are named
 * after, which is the order the topics are listed in (they are all published at one time). A
 * folder that is missing is none and no line; one that is a link, not a folder, or cannot be read
 * is none, with one line.
 */
async function topicFiles(
  folder: string,
  log: (line: string) => void,
): Promise<string[]> {
  const none = (why: string): string[] => {
    log(`content/topics ${why}, so there are no topics`);
    return [];
  };
  try {
    const info = await lstat(folder);
    if (info.isSymbolicLink()) return none("is a link, which is not followed");
    if (!info.isDirectory()) return none("is not a folder");
    const names = await readdir(folder);
    const idOf = (name: string) => name.slice(0, -".json".length);
    return names
      .filter((name) => name.endsWith(".json"))
      .sort((a, b) => (idOf(a) < idOf(b) ? -1 : idOf(a) > idOf(b) ? 1 : 0));
  } catch (error) {
    const code = codeOf(error);
    // No content/topics, or no content/: no topic has been written yet.
    return code === "ENOENT" ? [] : none(`could not be read (${code})`);
  }
}

/**
 * The topics of `content/topics`, for the dev site's `GET /api/topics`: every `.json` file, in
 * the order of the ids, that holds a topic the schema accepts, whose `id` is the name of the
 * file, and that the API would publish: each item it lists is a seeded item (`items`), and none
 * is in a topic listed before it. The files are read again on every call. A name that
 * does not end in `.json` is left out without a word; any other file that is left out gets one
 * line in `log`, which names it (as JSON) and says why. A file is read as a manifest is: never
 * through a link, never waiting on a pipe, at most `TOPIC_MAX_BYTES`. A missing folder is no
 * topic and no line.
 */
export async function seedTopics(
  options: TopicSeedOptions,
): Promise<TopicsIndexEntry[]> {
  const { contentDir, publishedAt, items, log } = options;
  const folder = join(contentDir, "topics");
  const seeded: TopicsIndexEntry[] = [];
  const owner = new Map<string, string>();
  for (const name of await topicFiles(folder, log)) {
    const skip = (reason: string): void => {
      log(tidy(`skipped the topic file ${JSON.stringify(name)}: ${reason}`));
    };
    const found = await read(folder, name);
    if ("reason" in found) {
      skip(found.reason);
      continue;
    }
    const refused = unpublishable(found.topic, items, owner);
    if (refused !== null) {
      skip(refused);
      continue;
    }
    for (const item of found.topic.phases.flatMap((p) => p.items)) {
      owner.set(item, found.topic.id);
    }
    seeded.push({ topic: found.topic, publishedAt });
  }
  return seeded;
}

/** Why the API would not publish the topic, or null: an item that is not live, or one that a topic has. */
function unpublishable(
  topic: Topic,
  items: ReadonlySet<string>,
  owner: ReadonlyMap<string, string>,
): string | null {
  for (const item of topic.phases.flatMap((p) => p.items)) {
    if (!items.has(item)) {
      return `it lists the item ${JSON.stringify(item)}, which is not an item of content/.`;
    }
    const taken = owner.get(item);
    if (taken !== undefined) {
      return `it lists the item ${JSON.stringify(item)}, which the topic ${JSON.stringify(taken)} lists already.`;
    }
  }
  return null;
}
