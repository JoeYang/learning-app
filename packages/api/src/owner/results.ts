import {
  RESULTS_PAGE_MAX,
  resultsQuerySchema,
  type ResultsPage,
} from "@joes-learning-app/schema";
import { reasonOf } from "../events";
import { say } from "../respond";
import type { Answer, Request } from "../types";
import { orUnavailable } from "../unavailable";
import type { OwnerDeps } from "./deps";

/** The server's time to read from when `since` is not given: before every event. */
const start = "1970-01-01T00:00:00.000Z";

/**
 * GET /api/owner/results?since=<UTC time>&after=<cursor>: the events that arrived since a
 * time, as the server stored them, oldest first, at most 500 in a page. `since` is the
 * server's time (`received`, never the phone's `at`) and defaults to the start. When
 * `next` is not null, the page was not the last: send it as `after` for the next page.
 * The cursor is the key of the last event of a page, so no event is lost or repeated
 * between pages, also when several arrived in the same millisecond. A bad `since` or
 * `after`, or any other parameter, is a 400 that says where and never repeats the value.
 * A fault of the store is a 503.
 */
export function getResults(
  request: Request,
  { store, log }: OwnerDeps,
): Promise<Answer> {
  return orUnavailable(async () => {
    const query = resultsQuerySchema.safeParse(request.query);
    if (!query.success) {
      return say(
        400,
        `send ?since=<UTC time>&after=<cursor of the last page>; ${reasonOf(query.error)}`,
      );
    }
    const since =
      query.data.since === undefined
        ? start
        : new Date(query.data.since).toISOString();
    const page = await store.eventsSince(
      since,
      query.data.after,
      RESULTS_PAGE_MAX,
    );
    const body: ResultsPage = { events: page.events, next: page.next };
    return { status: 200, body };
  }, log);
}
