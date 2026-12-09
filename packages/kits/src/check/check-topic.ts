import { stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Topic } from "@joes-learning-app/schema";
import { readTopicFile } from "./topic-file";
import type { CheckProblem, CheckResult } from "./types";

/** Settings for a topic check. Tests use them to set a small cap. */
export interface TopicCheckOptions {
  /** The most bytes in the topic file. Default: `TOPIC_MAX_BYTES`. */
  maxBytes?: number;
}

const FIX = "Make it with npm run new-item, or take the id out of the topic.";

/**
 * Decides whether a topic file is a good one: it passes the schema, and every item in it has a
 * folder. The item folders are next to the `topics` folder that holds the file: for
 * `content/topics/x.json` they are `content/<id>`. It lists every problem it finds in the part
 * it ran, not only the first. When the file fails the schema, the item folders are not looked
 * for, because the phases cannot be trusted. `ok` is true exactly when there is no problem.
 */
export async function checkTopic(
  file: string,
  options: TopicCheckOptions = {},
): Promise<CheckResult> {
  const { problems, topic } = await readTopicFile(file, options.maxBytes);
  if (topic !== undefined) {
    problems.push(...(await missingFolders(topic, dirname(dirname(file)))));
  }
  return { ok: problems.length === 0, problems };
}

/** A problem for each item of the topic that has no folder `<content>/<id>`, in topic order. */
async function missingFolders(
  topic: Topic,
  content: string,
): Promise<CheckProblem[]> {
  const found = await Promise.all(
    topic.phases.flatMap((phase, p) =>
      phase.items.map((id) =>
        folderProblem(
          id,
          join(content, id),
          `phase ${String(p + 1)} (${JSON.stringify(phase.title)})`,
        ),
      ),
    ),
  );
  return found.filter((problem) => problem !== undefined);
}

/** The problem with the folder of one item, or `undefined` when it is a folder. */
async function folderProblem(
  id: string,
  folder: string,
  where: string,
): Promise<CheckProblem | undefined> {
  const problem = (message: string): CheckProblem => ({
    check: "items",
    message: `${where}: ${message}`,
  });
  const noFolder = (why: string) =>
    problem(`the item ${id} has no folder: ${folder} ${why} ${FIX}`);
  try {
    return (await stat(folder)).isDirectory()
      ? undefined
      : noFolder("is not a folder.");
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : String(error);
    return code === "ENOENT"
      ? noFolder("does not exist.")
      : problem(`could not read ${folder}: ${code}.`);
  }
}
