import {
  TOPIC_MAX_BYTES,
  publishTopicInputSchema,
  type PublishTopicAnswer,
} from "@joes-learning-app/schema";
import { reasonOf } from "../events";
import { say } from "../respond";
import type { Answer, Request } from "../types";
import { orUnavailable } from "../unavailable";
import type { OwnerDeps } from "./deps";

/** The path of the topic publish route. */
export const PUBLISH_TOPIC_PATH = "/api/owner/topics/publish";

/**
 * The most bytes that a POST to the topic publish route may have: a topic file of the
 * largest size there is, and the envelope around it. The largest topic the schema accepts
 * does not fit in the 64 KiB that every other route keeps.
 */
export const PUBLISH_TOPIC_BODY_MAX = TOPIC_MAX_BYTES + 1024;

/**
 * POST /api/owner/topics/publish {topic}: makes the topic live at the time of the request,
 * as one conditional write: only if no record of it is there, or the stored version (live
 * or retired) is lower. The same or a lower version is a 409 that says the stored one, and
 * a retired topic that gets a higher version is live again. A body that is not a topic is a
 * 400 that says where, and nothing is read. A fault of the store is a 503, and nothing is
 * written.
 */
export function postPublishTopic(
  request: Request,
  { store, now, log }: OwnerDeps,
): Promise<Answer> {
  return orUnavailable(async () => {
    const input = publishTopicInputSchema.safeParse(request.body ?? {});
    if (!input.success) {
      return say(400, `send {"topic": {...}}; ${reasonOf(input.error)}`);
    }
    const { topic } = input.data;
    const publishedAt = now().toISOString();
    const result = await store.putLiveTopic(topic, publishedAt);
    if (result.result === "conflict") {
      return {
        status: 409,
        body: {
          error: `version ${String(topic.version)} of ${topic.id} is not above ${String(result.version)}, the version that is stored; publish a higher version`,
          version: result.version,
        },
      };
    }
    const body: PublishTopicAnswer = {
      id: topic.id,
      version: topic.version,
      publishedAt,
    };
    return { status: 200, body };
  }, log);
}
