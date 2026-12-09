import {
  TOPIC_MAX_BYTES,
  publishTopicInputSchema,
  retireInputSchema,
  type PublishTopicAnswer,
  type RetireAnswer,
  type Topic,
  type TopicsIndex,
} from "@joes-learning-app/schema";
import { reasonOf } from "../events";
import { say } from "../respond";
import type { ItemRecord, TopicRecord } from "../store";
import { byPublishedThenId } from "../topics";
import type { Answer, Request } from "../types";
import { orUnavailable } from "../unavailable";
import type { OwnerDeps } from "./deps";
import { problemsAnswer } from "./problems";

/** How many times a topic publish reads and checks again when the topics change under it. */
const publishTries = 3;

/** The path of the owner's list of topics. */
export const TOPICS_PATH = "/api/owner/topics";

/** The path of the topic publish route. */
export const PUBLISH_TOPIC_PATH = "/api/owner/topics/publish";

/** The path of the topic retire route. */
export const RETIRE_TOPIC_PATH = "/api/owner/topics/retire";

/**
 * The most bytes that a POST to the topic publish route may have: a topic file of the
 * largest size there is, and the envelope around it. The largest topic the schema accepts
 * does not fit in the 64 KiB that every other route keeps.
 */
export const PUBLISH_TOPIC_BODY_MAX = TOPIC_MAX_BYTES + 1024;

/**
 * GET /api/owner/topics: the live topics as the app gets them from `GET /api/topics`, for
 * Claude's side, which calls only the owner routes. A retired topic is left out. A fault of
 * the store is a 503.
 */
export function getOwnerTopics({ store, log }: OwnerDeps): Promise<Answer> {
  return orUnavailable(async () => {
    const live = (await store.listAllTopics())
      .filter((record) => record.retiredAt === null)
      .map(({ topic, publishedAt }) => ({ topic, publishedAt }));
    const body: TopicsIndex = { topics: live.sort(byPublishedThenId) };
    return { status: 200, body };
  }, log);
}

/**
 * What is wrong with the items of a topic, each as "where: what", in the order of the topic:
 * an item that was never published, an item that is retired, and an item that another live
 * topic lists (an item is in one live topic at most). The topic's own stored version does
 * not count, so a new version may keep its items.
 */
function problemsWith(
  topic: Topic,
  items: readonly ItemRecord[],
  topics: readonly TopicRecord[],
): string[] {
  const retired = new Map(
    items.map((item) => [item.manifest.id, item.retiredAt !== null]),
  );
  const holders = new Map<string, string>();
  for (const other of topics) {
    if (other.retiredAt === null && other.topic.id !== topic.id) {
      for (const id of other.topic.phases.flatMap((phase) => phase.items)) {
        holders.set(id, other.topic.id);
      }
    }
  }
  const problems: string[] = [];
  for (const [p, phase] of topic.phases.entries()) {
    for (const [i, id] of phase.items.entries()) {
      const where = `phases.${String(p)}.items.${String(i)}`;
      const holder = holders.get(id);
      if (!retired.has(id)) {
        problems.push(`${where}: no published item "${id}"`);
      } else if (retired.get(id) === true) {
        problems.push(`${where}: the item "${id}" is retired`);
      } else if (holder !== undefined) {
        problems.push(
          `${where}: the item "${id}" is in the live topic "${holder}"`,
        );
      }
    }
  }
  return problems;
}

/**
 * POST /api/owner/topics/publish {topic}: makes the topic live at the time of the request.
 * Every item it lists must be published, not retired, and in no other live topic: the 400
 * names each one that is not, by its place, and nothing is written. Then one conditional
 * write: only if no record of the topic is there, or the stored version (live or retired)
 * is lower. The same or a lower version is a 409 that says the stored one, and a retired
 * topic that gets a higher version is live again. A body that is not a topic is a 400 that
 * says where, and nothing is read. A fault of the store is a 503, and nothing is written.
 *
 * A topic can list up to 1,000 items, more than one DynamoDB transaction holds, so the items
 * are not in the write. The topics revision stands for them instead: it is read before the
 * checks, and the write is made only if it has not moved, and moves it on. Another topic
 * write in between moves it, so the publish reads and checks again, up to 3 times, and then
 * it is a 409 that says to try again, with nothing changed.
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
    for (let attempt = 0; attempt < publishTries; attempt++) {
      // The revision first: a write that comes after this read moves it, and the put fails.
      const revision = await store.topicsRevision();
      const problems = problemsWith(
        topic,
        await store.listAllItems(),
        await store.listAllTopics(),
      );
      if (problems.length > 0) {
        return problemsAnswer("the topic", problems);
      }
      const result = await store.putLiveTopic(topic, publishedAt, revision);
      if (result.result === "conflict") {
        return {
          status: 409,
          body: {
            error: `version ${String(topic.version)} of ${topic.id} is not above ${String(result.version)}, the version that is stored; publish a higher version`,
            version: result.version,
          },
        };
      }
      if (result.result === "live") {
        const body: PublishTopicAnswer = {
          id: topic.id,
          version: topic.version,
          publishedAt,
        };
        return { status: 200, body };
      }
      // Stale: a topic or an item changed after the checks. Read and check again.
    }
    return say(
      409,
      `the topics kept changing while ${topic.id} was being published, and nothing was changed; try again`,
    );
  }, log);
}

/**
 * POST /api/owner/topics/retire {id}: takes the topic out of the app's list and frees its
 * items for another topic. The items, their results and the feed do not change. Retiring a
 * topic that is already retired is a 200 and changes nothing. A topic that is not there is
 * a 404. A fault of the store is a 503. A version published later makes it live again. The
 * retire moves the topics revision on; when the topics keep changing under it, three tries in
 * a row, it is a 409 with nothing changed: ask again.
 */
export function postRetireTopic(
  request: Request,
  { store, now, log }: OwnerDeps,
): Promise<Answer> {
  return orUnavailable(async () => {
    const input = retireInputSchema.safeParse(request.body ?? {});
    if (!input.success) {
      return say(400, `send {"id": <topic>}; ${reasonOf(input.error)}`);
    }
    const { id } = input.data;
    const result = await store.retireTopic(id, now().toISOString());
    if (result === "not-found") {
      return say(404, `there is no topic ${id}`);
    }
    if (result === "conflict") {
      return say(
        409,
        `the topics kept changing while ${id} was being retired, and nothing was changed; try again`,
      );
    }
    const body: RetireAnswer = { id, retired: true };
    return { status: 200, body };
  }, log);
}
