import { readdir } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import type { Manifest, Topic } from "@joes-learning-app/schema";
import { SCREEN_MINUTES } from "./screen-limit";
import { readTopicFile, type TopicRead } from "./topic-file";
import type { CheckProblem } from "./types";

const FIX =
  "Make the item shorter and lower minutes in manifest.json, or take it out of the topic.";

/** One `.json` file of the topics folder, as the author reads its path, and what was read from it. */
export interface TopicFileRead {
  file: string;
  read: TopicRead;
}

/** The topic files next to an item folder, and the problem of the topics folder itself, if it has one. */
export interface TopicsRead {
  files: TopicFileRead[];
  problems: CheckProblem[];
}

/**
 * Reads the topic files that an item folder is checked against. The topics are the `.json` files
 * in the `topics` folder next to the item's folder: for `content/x` that is `content/topics`.
 * They are read in the order of their names. A folder that is not there, or is a file, holds no
 * topics. A topics folder that cannot be read is a `topic` problem, and a topic file that cannot
 * be used is kept with its own problems (see `readTopicFile`), because the item might be in it.
 */
export async function readTopics(folder: string): Promise<TopicsRead> {
  const topicsFolder = join(dirname(resolve(folder)), "topics");
  let names: string[];
  try {
    names = (await readdir(topicsFolder))
      .filter((name) => name.endsWith(".json"))
      .sort((a, b) => (a < b ? -1 : 1));
  } catch (error) {
    const code = errorCode(error);
    // No topics folder, or a file where it would be: the item is in no topic.
    if (code === "ENOENT" || code === "ENOTDIR") {
      return { files: [], problems: [] };
    }
    return {
      files: [],
      problems: [
        {
          check: "topic",
          message: `could not read the topics folder ${shown(topicsFolder)}: ${code}.`,
        },
      ],
    };
  }
  const files: TopicFileRead[] = [];
  for (const name of names) {
    const file = shown(join(topicsFolder, name));
    files.push({ file, read: await readTopicFile(file) });
  }
  return { files, problems: [] };
}

/** True when a phase of the topic lists the item. */
export function listsItem(topic: Topic, id: string): boolean {
  return topic.phases.some((phase) => phase.items.includes(id));
}

/**
 * The problems that the screens of the topics give an item. An item in a topic must take at
 * most the minutes of the screen of the topic (`SCREEN_MINUTES`, inclusive). An item in no
 * topic has no limit. An item in more than one topic must meet the limit of each, so the
 * shortest one decides; each topic that refuses it is one problem. A topic file that cannot be
 * used is a `topic` problem too, because the item might be in it, and then its limit would go
 * unchecked.
 */
export async function checkScreen(
  folder: string,
  manifest: Manifest,
): Promise<CheckProblem[]> {
  const { files, problems } = await readTopics(folder);
  for (const { file, read } of files) {
    problems.push(...read.problems);
    const { topic } = read;
    if (topic === undefined || !listsItem(topic, manifest.id)) continue;
    const limit = SCREEN_MINUTES[topic.screen];
    if (manifest.minutes > limit) {
      problems.push({
        check: "screen",
        message: `the item takes ${String(manifest.minutes)} minutes, but the topic ${topic.id} (${file}) is for a ${topic.screen}, and an item in it takes at most ${String(limit)} minutes. ${FIX}`,
      });
    }
  }
  return problems;
}

/** A path as the author reads it: relative to the working folder when it is inside it. */
function shown(path: string): string {
  const inside = relative(process.cwd(), path);
  return inside === "" || inside.startsWith("..") || isAbsolute(inside)
    ? path
    : inside;
}

function errorCode(error: unknown): string {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : String(error);
}
