import {
  retireInputSchema,
  type RetireAnswer,
} from "@joes-learning-app/schema";
import { reasonOf } from "../events";
import { say } from "../respond";
import type { Answer, Request } from "../types";
import type { OwnerDeps } from "./deps";
import { orOwnerUnavailable } from "./unavailable";

/**
 * POST /api/owner/retire {id}: hides an item from the phone's index and from the feed,
 * and keeps its results. The item's mark and the feed without the item's cards and
 * warm-up questions are written in one transaction, so that no phone is offered a card
 * that opens nothing. Retiring an item that is already retired is a 200 and changes
 * nothing. An item that does not exist is a 404. When the feed keeps changing under the
 * write, three tries in a row, it is a 409 with nothing changed: ask again. A fault of the
 * store is a 503. A version published later makes a retired item live again.
 *
 * An item that a live topic lists is not retired: it is a 409 that names the topics, in
 * `topics`, and nothing is changed, so that no live topic lists an item the app cannot open.
 * Retire the topic, or publish a version of it without the item, first. The topics are read
 * before the write, not in it, as the topic publish reads the items.
 */
export function postRetire(
  request: Request,
  { store, now, log }: OwnerDeps,
): Promise<Answer> {
  return orOwnerUnavailable(async () => {
    const input = retireInputSchema.safeParse(request.body ?? {});
    if (!input.success) {
      return say(400, `send {"id": <item>}; ${reasonOf(input.error)}`);
    }
    const { id } = input.data;
    const topics = (await store.listAllTopics())
      .filter(
        ({ topic, retiredAt }) =>
          retiredAt === null &&
          topic.phases.some((phase) => phase.items.includes(id)),
      )
      .map(({ topic }) => topic.id);
    if (topics.length > 0) {
      const named = topics.map((topic) => `"${topic}"`).join(", ");
      return {
        status: 409,
        body: {
          error: `${id} is in the live ${topics.length === 1 ? "topic" : "topics"} ${named}: publish a version of the topic without it, or retire the topic, first; nothing was changed`,
          topics,
        },
      };
    }
    const result = await store.retireItem(id, now().toISOString());
    if (result === "not-found") {
      return say(404, `there is no item ${id}`);
    }
    if (result === "conflict") {
      return say(
        409,
        `the feed kept changing while ${id} was being retired, and nothing was changed; try again`,
      );
    }
    const body: RetireAnswer = { id, retired: true };
    return { status: 200, body };
  }, log);
}
