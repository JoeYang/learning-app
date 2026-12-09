import {
  retireAnswerSchema,
  retireInputSchema,
  topicsIndexSchema,
  type TopicsIndexEntry,
} from "@joes-learning-app/schema";
import { issueLines, plural } from "./tools";
import { StudyError, type OwnerClient } from "./types";

/** One topic: a line for what it is, then a line for each phase with its item ids in order. */
function describeTopic({ topic, publishedAt }: TopicsIndexEntry): string[] {
  const items = topic.phases.reduce((n, phase) => n + phase.items.length, 0);
  return [
    `${topic.id} v${String(topic.version)}, ${topic.screen}, "${topic.title}", published ${publishedAt.slice(0, 10)}; ${plural(topic.phases.length, "phase")}, ${plural(items, "item")}`,
    ...topic.phases.map(
      (phase, n) =>
        `  ${String(n + 1)}. ${phase.title}: ${phase.items.join(", ")}`,
    ),
  ];
}

/**
 * The `list_topics` tool: every live topic, as the app gets it, with its phases and their item
 * ids in order. A retired topic is not listed.
 */
export async function listTopics(client: OwnerClient): Promise<string> {
  const { topics } = await client.get("/api/owner/topics", topicsIndexSchema);
  if (topics.length === 0) {
    return "No topics are published yet.";
  }
  return [
    `${plural(topics.length, "live topic")}:`,
    ...topics.flatMap(describeTopic),
  ].join("\n");
}

/**
 * The `retire_topic` tool: takes a topic out of the app's list. Its items are kept, and are
 * free to be in another topic. Retiring a topic again gives the same answer. A later, higher
 * version of it makes it live again.
 */
export async function retireTopic(
  client: OwnerClient,
  id: string,
): Promise<string> {
  const input = retireInputSchema.safeParse({ id });
  if (!input.success) {
    throw new StudyError(
      "rejected",
      `the topic id is not valid, so nothing was sent:\n${issueLines(
        input.error,
      )
        .map((line) => `- ${line}`)
        .join("\n")}`,
    );
  }
  try {
    await client.post(
      "/api/owner/topics/retire",
      input.data,
      retireAnswerSchema,
    );
  } catch (error) {
    if (error instanceof StudyError && error.kind === "not-found") {
      throw new StudyError("not-found", `no topic ${id}`, { status: 404 });
    }
    throw error;
  }
  return `Retired the topic ${id}. It is out of the app's list; its items are kept, and are free to be in another topic. Publish a higher version of it to bring it back.`;
}
