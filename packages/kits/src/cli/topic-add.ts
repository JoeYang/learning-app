import { stat } from "node:fs/promises";
import { LIMITS, type Topic } from "@joes-learning-app/schema";
import { readTopicFile } from "../check/topic-file";

/** An item added to a topic: the topic as it will be, and the title of the phase it goes in. */
export interface TopicPlan {
  next: Topic;
  phase: string;
}

/**
 * Decides whether `new-item --topic` can add an item to a topic, and writes nothing. It reads
 * the topic file `file` (`shownFile` is the same path as the author reads it, for messages) and
 * answers the topic as it will be: the id at the end of the last phase. Or it answers the lines
 * of a refusal, each ending the story with `Nothing was written.`, when:
 *
 * - the topic does not exist;
 * - the topic file is not good: its problems, as `readTopicFile` words them, and a line that
 *   says to run `check-topic`;
 * - the topic lists the item already, in any phase (the folder of the item may be missing: the
 *   author can leave out `--topic` to make it alone);
 * - the last phase has `LIMITS.phaseItemsMax` items already. A phase with one fewer takes one
 *   more, and an earlier phase may be full.
 */
export async function planAdd(
  file: string,
  shownFile: string,
  topicId: string,
  itemId: string,
): Promise<{ plan: TopicPlan } | { refusal: string[] }> {
  const refuse = (why: string, advice: string) => ({
    refusal: [`${why} Nothing was written. ${advice}`],
  });

  try {
    await stat(file);
  } catch (error) {
    if (errorCode(error) === "ENOENT") {
      return refuse(
        `there is no topic ${JSON.stringify(topicId)}: ${shownFile} does not exist.`,
        "Make the topic file first, or leave out --topic.",
      );
    }
    // Any other error is worded by `readTopicFile` below, with the file.
  }
  const { topic, problems } = await readTopicFile(file);
  if (topic === undefined) {
    return {
      refusal: [
        ...problems.map((problem) => problem.message),
        ...refuse(
          "the topic file is not good.",
          `Run npm run check-topic ${shownFile} and fix it.`,
        ).refusal,
      ],
    };
  }
  for (const [i, phase] of topic.phases.entries()) {
    if (phase.items.includes(itemId)) {
      return refuse(
        `the topic ${topicId} lists ${itemId} already (phase ${String(i + 1)}, ${JSON.stringify(phase.title)}).`,
        "Leave out --topic to make the folder alone.",
      );
    }
  }
  const last = topic.phases.length - 1;
  const phase = topic.phases[last];
  if (phase === undefined) {
    return refuse(`the topic ${topicId} has no phase.`, "Fix the topic first.");
  }
  if (phase.items.length >= LIMITS.phaseItemsMax) {
    return refuse(
      `the last phase (${JSON.stringify(phase.title)}) of the topic ${topicId} has ${String(phase.items.length)} items already, the most allowed.`,
      "Start a new phase in the topic first.",
    );
  }
  const phases = topic.phases.map((p, i) =>
    i === last ? { ...p, items: [...p.items, itemId] } : p,
  );
  return { plan: { next: { ...topic, phases }, phase: phase.title } };
}

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : undefined;
}
