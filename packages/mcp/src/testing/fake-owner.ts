import { resultsQuerySchema } from "@joes-learning-app/schema";
import type { z } from "zod";
import type { FakeApi } from "./fake-api";
import { say, type Answer, type RecordedRequest } from "./fake-http";
import { eventKey, sortedEvents } from "./fake-store";

/** The owner routes over the fake's store. */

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

/** Adds the owner routes to the fake. */
export function installOwnerRoutes(fake: FakeApi): void {
  fake.routes.push((request) => {
    const route = `${request.method} ${request.path}`;
    switch (route) {
      case "GET /api/owner/results":
        return results(fake, request);
      default:
        return undefined;
    }
  });
}
