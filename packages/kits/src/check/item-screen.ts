import { readdir } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import type { Manifest } from "@joes-learning-app/schema";
import { SCREEN_MINUTES } from "./screen-limit";
import { readTopicFile } from "./topic-file";
import type { CheckProblem } from "./types";

const FIX =
  "Make the item shorter and lower minutes in manifest.json, or take it out of the topic.";

/**
 * The problems that the screens of the topics give an item. The topics are the `.json` files in
 * the `topics` folder next to the item's folder: for `content/x` that is `content/topics`. An
 * item in a topic must take at most the minutes of the screen of the topic (`SCREEN_MINUTES`,
 * inclusive). An item in no topic has no limit. An item in more than one topic must meet the
 * limit of each, so the shortest one decides; each topic that refuses it is one problem. The
 * topic files are read in the order of their names. A topic file that cannot be used is a
 * `topic` problem too, because the item might be in it, and then its limit would go unchecked.
 */
export async function checkScreen(
  folder: string,
  manifest: Manifest,
): Promise<CheckProblem[]> {
  const topicsFolder = join(dirname(resolve(folder)), "topics");
  let names: string[];
  try {
    names = (await readdir(topicsFolder))
      .filter((name) => name.endsWith(".json"))
      .sort((a, b) => (a < b ? -1 : 1));
  } catch (error) {
    const code = errorCode(error);
    // No topics folder, or a file where it would be: the item is in no topic.
    if (code === "ENOENT" || code === "ENOTDIR") return [];
    return [
      {
        check: "topic",
        message: `could not read the topics folder ${shown(topicsFolder)}: ${code}.`,
      },
    ];
  }

  const problems: CheckProblem[] = [];
  for (const name of names) {
    const file = shown(join(topicsFolder, name));
    const { topic, problems: unusable } = await readTopicFile(file);
    problems.push(...unusable);
    if (topic === undefined) continue;
    if (!topic.phases.some((phase) => phase.items.includes(manifest.id))) {
      continue;
    }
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
