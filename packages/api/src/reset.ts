import {
  RESET_ITEMS_MAX,
  resetTopicInputSchema,
  type ResetTopicAnswer,
} from "@joes-learning-app/schema";
import { reasonOf } from "./events";
import { say } from "./respond";
import type { StudyStore } from "./store";
import type { Answer, Request } from "./types";
import { orUnavailable, type Log } from "./unavailable";

/** The phone's address of the reset, behind the login gate. */
export const RESET_TOPIC_PATH = "/api/topics/reset";

/** The owner's address of the same reset, behind the owner token: Claude's side calls only those. */
export const OWNER_RESET_TOPIC_PATH = "/api/owner/topics/reset";

/** How many times a reset tries when the topics or a progress row change under it. */
const resetTries = 3;

/** What a topic reset needs: a store that can reset, and the clock and the log of the request. */
export interface ResetDeps {
  readonly store: Pick<StudyStore, "resetTopic">;
  /** The time, read again for each try, so that a try after a lost race is later than what beat it. */
  readonly now: () => Date;
  readonly log: Log;
}

/**
 * POST /api/topics/reset and POST /api/owner/topics/reset, {id}: starts the progress of every
 * item of the live topic again, on the server, so that every device shows it from 0 (Discard).
 * The two addresses are one route: the phone's behind the login gate, the owner's behind the
 * owner token too.
 * The events already stored stay, as history. One transaction writes it all, or nothing:
 *
 * - 200 `{id, items, resetAt}`: the items, in the topic's order, and the server's time.
 * - 400: the body is not `{"id": <slug>}`; nothing is read.
 * - 404: no live topic has that id (never published, or retired).
 * - 409: the topic has more items than one reset holds (`RESET_ITEMS_MAX`); or the topics or a
 *   progress row changed under the write three times in a row: try again.
 * - 503: a fault of the store.
 */
export function postResetTopic(
  request: Request,
  { store, now, log }: ResetDeps,
): Promise<Answer> {
  return orUnavailable(async () => {
    const input = resetTopicInputSchema.safeParse(request.body ?? {});
    if (!input.success) {
      return say(400, `send {"id": <topic>}; ${reasonOf(input.error)}`);
    }
    const { id } = input.data;
    for (let attempt = 0; attempt < resetTries; attempt++) {
      const resetAt = now().toISOString();
      const result = await store.resetTopic(id, resetAt);
      if (result.result === "reset") {
        const body: ResetTopicAnswer = {
          id,
          items: [...result.items],
          resetAt,
        };
        return { status: 200, body };
      }
      if (result.result === "not-found") {
        return say(404, `there is no live topic ${id}; nothing was changed`);
      }
      if (result.result === "too-many") {
        return say(
          409,
          `the topic ${id} has ${String(result.items)} items, and one reset can hold at most ${String(RESET_ITEMS_MAX)}; nothing was changed`,
        );
      }
      // Stale: the topics or a progress row changed under the write. Read again, at a new time.
    }
    return say(
      409,
      `the topics or the progress kept changing while ${id} was being reset, and nothing was changed; try again`,
    );
  }, log);
}
