import {
  ownerItemsQuerySchema,
  resultsQuerySchema,
  setFeedInputSchema,
  type FeedEntry,
  type Manifest,
} from "@joes-learning-app/schema";
import type { z } from "zod";
import type { FakeApi } from "./fake-api";
import { say, type Answer, type RecordedRequest } from "./fake-http";
import {
  eventKey,
  ownerItem,
  sortedEvents,
  type FakeStore,
} from "./fake-store";

/** The owner routes that read, and the one that sets the feed, over the fake's store. */

/** Where the first problem of a parse is, and what it is: the way the API words a 400. */
export function reasonOf(error: z.ZodError): string {
  const issue = error.issues[0];
  const where = issue?.path.join(".") ?? "";
  return `${where === "" ? "the body" : where}: ${issue?.message ?? "is not valid"}`;
}

const START = "1970-01-01T00:00:00.000Z";

function results(fake: FakeApi, request: RecordedRequest): Answer {
  const query = resultsQuerySchema.safeParse(request.query);
  if (!query.success) {
    return say(
      400,
      `send ?since=<UTC time>&after=<cursor>; ${reasonOf(query.error)}`,
    );
  }
  const since =
    query.data.since === undefined
      ? START
      : new Date(query.data.since).toISOString();
  const after = query.data.after;
  const resume = after !== undefined && after >= since;
  const pool = sortedEvents(fake.store).filter((event) =>
    resume ? eventKey(event) > after : eventKey(event) >= since,
  );
  const events = pool.slice(0, fake.pageSize);
  const last = events.at(-1);
  const next =
    pool.length > fake.pageSize && last !== undefined ? eventKey(last) : null;
  return { status: 200, body: { events, next } };
}

function getFeed(store: FakeStore): Answer {
  return {
    status: 200,
    body: {
      version: store.feed.version,
      entries: store.feed.entries,
      lastFetchedAt: store.fetchedAt,
    },
  };
}

/** What is wrong with the items and questions that a feed names: one line for each. */
function feedProblems(store: FakeStore, entries: FeedEntry[]): string[] {
  const live = (id: string): Manifest | undefined => {
    const item = store.items.get(id);
    return item?.retiredAt === null ? item.manifest : undefined;
  };
  const problems: string[] = [];
  entries.forEach((entry, index) => {
    if (live(entry.item) === undefined) {
      problems.push(
        `entries.${String(index)}.item: no live item ${entry.item}`,
      );
    }
    entry.warmup.forEach((warmup, w) => {
      const manifest = live(warmup.item);
      const where = `entries.${String(index)}.warmup.${String(w)}`;
      if (manifest === undefined) {
        problems.push(`${where}.item: no live item ${warmup.item}`);
      } else if (!manifest.questions?.some((q) => q.id === warmup.q)) {
        problems.push(`${where}.q: ${warmup.item} has no question ${warmup.q}`);
      }
    });
  });
  return problems;
}

function setFeed(store: FakeStore, request: RecordedRequest): Answer {
  const input = setFeedInputSchema.safeParse(JSON.parse(request.body));
  if (!input.success) {
    return say(
      400,
      `send {"version": <the version you read>, "entries": [...]}; ${reasonOf(input.error)}`,
    );
  }
  const { version, entries } = input.data;
  const problems = feedProblems(store, entries);
  if (problems.length > 0) {
    return {
      status: 400,
      body: {
        error: `the feed has ${String(problems.length)} problem(s); the first is ${problems[0] ?? ""}`,
        problems,
      },
    };
  }
  if (version !== store.feed.version) {
    return {
      status: 409,
      body: {
        error: `the feed is at version ${String(store.feed.version)}, not ${String(version)}; read the feed again and set it again`,
        version: store.feed.version,
      },
    };
  }
  store.feed = { version: version + 1, entries };
  return { status: 200, body: { version: version + 1 } };
}

function items(store: FakeStore, request: RecordedRequest): Answer {
  const query = ownerItemsQuerySchema.safeParse(request.query);
  if (!query.success) {
    return say(400, `send ?track=<name>; ${reasonOf(query.error)}`);
  }
  const wanted = [...store.items.values()]
    .filter(
      (item) =>
        query.data.track === undefined ||
        item.manifest.track === query.data.track,
    )
    .sort(
      (a, b) =>
        a.publishedAt.localeCompare(b.publishedAt) ||
        a.manifest.id.localeCompare(b.manifest.id),
    );
  return {
    status: 200,
    body: { items: wanted.map((item) => ownerItem(store, item)) },
  };
}

/** Adds the results, feed and items routes to the fake. */
export function installOwnerRoutes(fake: FakeApi): void {
  fake.routes.push((request) => {
    const route = `${request.method} ${request.path}`;
    switch (route) {
      case "GET /api/owner/results":
        return results(fake, request);
      case "GET /api/owner/feed":
        return getFeed(fake.store);
      case "POST /api/owner/feed":
        return setFeed(fake.store, request);
      case "GET /api/owner/items":
        return items(fake.store, request);
      default:
        return undefined;
    }
  });
}
