import {
  publishTopicInputSchema,
  retireInputSchema,
} from "@joes-learning-app/schema";
import type { FakeApi } from "./fake-api";
import { say, type Answer, type RecordedRequest } from "./fake-http";
import { reasonOf } from "./fake-owner";
import type { FakeStore } from "./fake-store";

/**
 * The owner routes of topics, over the fake's store, with the rules of the API (api.md). Each
 * route reads, checks and writes with no await in between, so calls at the same moment are
 * taken one after the other: one wins and the other sees it, as the topics revision makes the
 * API do.
 */

/** The ids of the live topics that list an item, other than `except`. */
export function liveTopicsListing(
  store: FakeStore,
  item: string,
  except?: string,
): string[] {
  return [...store.topics.values()]
    .filter(
      ({ topic, retiredAt }) =>
        retiredAt === null &&
        topic.id !== except &&
        topic.phases.some((phase) => phase.items.includes(item)),
    )
    .map(({ topic }) => topic.id);
}

function list(store: FakeStore): Answer {
  const topics = [...store.topics.values()]
    .filter((stored) => stored.retiredAt === null)
    .sort(
      (a, b) =>
        a.publishedAt.localeCompare(b.publishedAt) ||
        a.topic.id.localeCompare(b.topic.id),
    )
    .map(({ topic, publishedAt }) => ({ topic, publishedAt }));
  return { status: 200, body: { topics } };
}

function publish(fake: FakeApi, request: RecordedRequest): Answer {
  const input = publishTopicInputSchema.safeParse(JSON.parse(request.body));
  if (!input.success) {
    return say(400, `send {"topic": {...}}; ${reasonOf(input.error)}`);
  }
  const { topic } = input.data;
  const problems: string[] = [];
  topic.phases.forEach((phase, p) => {
    phase.items.forEach((id, i) => {
      const where = `phases.${String(p)}.items.${String(i)}`;
      const item = fake.store.items.get(id);
      const holder = liveTopicsListing(fake.store, id, topic.id)[0];
      if (item === undefined) {
        problems.push(`${where}: no published item "${id}"`);
      } else if (item.retiredAt !== null) {
        problems.push(`${where}: the item "${id}" is retired`);
      } else if (holder !== undefined) {
        problems.push(
          `${where}: the item "${id}" is in the live topic "${holder}"`,
        );
      }
    });
  });
  if (problems.length > 0) {
    return {
      status: 400,
      body: {
        error: `the topic has ${String(problems.length)} problem(s); the first is ${problems[0] ?? ""}`,
        problems,
      },
    };
  }
  const stored = fake.store.topics.get(topic.id);
  if (stored !== undefined && stored.topic.version >= topic.version) {
    return {
      status: 409,
      body: {
        error: `version ${String(topic.version)} of ${topic.id} is not above ${String(stored.topic.version)}, the version that is stored; publish a higher version`,
        version: stored.topic.version,
      },
    };
  }
  const publishedAt = fake.now().toISOString();
  fake.store.topics.set(topic.id, { topic, publishedAt, retiredAt: null });
  return {
    status: 200,
    body: { id: topic.id, version: topic.version, publishedAt },
  };
}

function retire(fake: FakeApi, request: RecordedRequest): Answer {
  const input = retireInputSchema.safeParse(JSON.parse(request.body));
  if (!input.success) {
    return say(400, `send {"id": <topic>}; ${reasonOf(input.error)}`);
  }
  const { id } = input.data;
  const stored = fake.store.topics.get(id);
  if (stored === undefined) {
    return say(404, `there is no topic ${id}`);
  }
  stored.retiredAt ??= fake.now().toISOString();
  return { status: 200, body: { id, retired: true } };
}

/** Adds the topics list, publish and retire routes to the fake. */
export function installTopicRoutes(fake: FakeApi): void {
  fake.routes.push((request) => {
    switch (`${request.method} ${request.path}`) {
      case "GET /api/owner/topics":
        return list(fake.store);
      case "POST /api/owner/topics/publish":
        return publish(fake, request);
      case "POST /api/owner/topics/retire":
        return retire(fake, request);
      default:
        return undefined;
    }
  });
}
