import {
  ownerItemsQuerySchema,
  ownerItemsSchema,
  retireAnswerSchema,
  retireInputSchema,
  slugId,
  type OwnerItem,
} from "@joes-learning-app/schema";
import { z } from "zod";
import { issueLines, plural } from "./tools";
import { StudyError, type OwnerClient } from "./types";

const day = (time: string): string => time.slice(0, 10);

/**
 * The body of the 409 that refuses to retire an item a live topic lists: the topics' ids. They
 * are checked as slugs before they are repeated to Claude.
 */
const heldBody = z.object({ topics: z.array(slugId).min(1) });

/**
 * One item on one line: what it is, whether it is live, when it was studied, when it was last
 * reset (only once it was), and how it went since then.
 */
function describeItem(item: OwnerItem): string {
  const state = item.retired ? `retired ${day(item.retiredAt ?? "")}` : "live";
  const studied =
    item.firstStudiedAt === null || item.lastStudiedAt === null
      ? "never studied"
      : `studied ${day(item.firstStudiedAt)} to ${day(item.lastStudiedAt)}`;
  const s = item.scores;
  const reset =
    item.resetAt === null
      ? []
      : [
          `reset ${plural(s.resets, "time")}, last ${day(item.resetAt)}, scores since then`,
        ];
  return [
    `${item.id} v${String(item.version)} ${item.kind}, track ${item.track}, ${state}`,
    `published ${day(item.publishedAt)}`,
    studied,
    ...reset,
    `answers ${String(s.answers)}, correct ${String(s.correct)}, first-try ${String(s.firstTryCorrect)}, sessions ${String(s.sessions)}, done ${String(s.done)}, last rating ${s.lastRating ?? "none"}`,
  ].join("; ");
}

/**
 * The `list_items` tool: every item, retired ones too, one line each, with the times and the
 * scores. A track keeps only the items of that track, named exactly.
 */
export async function listItems(
  client: OwnerClient,
  input: { readonly track?: string | undefined },
): Promise<string> {
  const track = input.track?.trim();
  const wanted = track === undefined || track === "" ? undefined : track;
  const query = ownerItemsQuerySchema.safeParse(
    wanted === undefined ? {} : { track: wanted },
  );
  if (!query.success) {
    throw new StudyError(
      "rejected",
      `the track is not valid, so nothing was sent:\n${issueLines(query.error)
        .map((line) => `- ${line}`)
        .join("\n")}`,
    );
  }
  const { items } = await client.get(
    "/api/owner/items",
    ownerItemsSchema,
    wanted === undefined ? undefined : { track: wanted },
  );
  const where = wanted === undefined ? "" : ` in the track "${wanted}"`;
  if (items.length === 0) {
    return `No items are published${wanted === undefined ? " yet" : where}.`;
  }
  return [
    `${plural(items.length, "item")}${where}:`,
    ...items.map(describeItem),
  ].join("\n");
}

/**
 * The `retire_item` tool: hides an item from the index and from the feed, and keeps its
 * results. Retiring an item again gives the same answer. A later, higher version of the item
 * makes it live again.
 */
export async function retireItem(
  client: OwnerClient,
  id: string,
): Promise<string> {
  const input = retireInputSchema.safeParse({ id });
  if (!input.success) {
    throw new StudyError(
      "rejected",
      `the item id is not valid, so nothing was sent:\n${issueLines(input.error)
        .map((line) => `- ${line}`)
        .join("\n")}`,
    );
  }
  try {
    await client.post("/api/owner/retire", input.data, retireAnswerSchema);
  } catch (error) {
    if (error instanceof StudyError && error.kind === "not-found") {
      throw new StudyError("not-found", `no item ${id}`, { status: 404 });
    }
    const held = heldBody.safeParse(
      error instanceof StudyError ? error.body : undefined,
    );
    if (
      error instanceof StudyError &&
      error.kind === "conflict" &&
      held.success
    ) {
      const named = held.data.topics.join(", ");
      throw new StudyError(
        "conflict",
        `${id} is in the live ${held.data.topics.length === 1 ? "topic" : "topics"} ${named}. Publish a version of the topic without it (publish_topic), or retire the topic (retire_topic), then retire the item. Nothing was changed.`,
        { status: 409, body: error.body },
      );
    }
    if (error instanceof StudyError && error.kind === "conflict") {
      throw new StudyError(
        "conflict",
        "the feed or the topics changed while the item was being retired, so nothing was changed. Ask again.",
        { status: 409 },
      );
    }
    throw error;
  }
  return `Retired ${id}. It is hidden from the index and from the feed, and its results are kept. Publish a higher version of it to bring it back.`;
}
