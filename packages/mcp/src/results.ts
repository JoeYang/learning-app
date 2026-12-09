import { relative } from "node:path";
import { resultsPageSchema, type StudyEvent } from "@joes-learning-app/schema";
import { appendEvents, exclusive, readLocal } from "./results-file";
import { summarize } from "./results-summary";
import {
  StudyError,
  SYNC_OVERLAP_MS,
  type OwnerClient,
  type Paths,
} from "./types";

/** The most pages one sync reads: 2,000 pages of 500 events. A site that never ends is a fault. */
const MOST_PAGES = 2000;

/** The newest `received` time of the events, as milliseconds; undefined when there are none. */
export function newestReceived(
  events: readonly StudyEvent[],
): number | undefined {
  let newest: number | undefined;
  for (const event of events) {
    const time = Date.parse(event.received);
    if (newest === undefined || time > newest) {
      newest = time;
    }
  }
  return newest;
}

/**
 * Reads every page of results from `since` (the server's time; the start when undefined), and
 * answers the events in the order of the pages. It sends `since` with every page and the
 * cursor of the page before, as the API takes them. Nothing is written here, so a fault on
 * any page leaves nothing behind.
 */
export async function fetchEvents(
  client: OwnerClient,
  since: string | undefined,
): Promise<StudyEvent[]> {
  const events: StudyEvent[] = [];
  let after: string | undefined;
  for (let pages = 0; pages < MOST_PAGES; pages += 1) {
    const query: Record<string, string> = {};
    if (since !== undefined) {
      query.since = since;
    }
    if (after !== undefined) {
      query.after = after;
    }
    const page = await client.get(
      "/api/owner/results",
      resultsPageSchema,
      query,
    );
    events.push(...page.events);
    if (page.next === null) {
      return events;
    }
    if (page.next === after) {
      throw new StudyError(
        "unexpected",
        "the site gave the same cursor twice, so the results would never end. Nothing was written.",
      );
    }
    after = page.next;
  }
  throw new StudyError(
    "unexpected",
    `the results did not end after ${String(MOST_PAGES)} pages. Nothing was written.`,
  );
}

/**
 * The events that are not known yet: those whose id is not in `known`, with an id that came
 * twice kept once (the first), sorted by the server's time and then by id, so that the order
 * does not depend on how the pages came.
 */
export function freshEvents(
  known: ReadonlySet<string>,
  fetched: readonly StudyEvent[],
): StudyEvent[] {
  const seen = new Set(known);
  const fresh: StudyEvent[] = [];
  for (const event of fetched) {
    if (!seen.has(event.id)) {
      seen.add(event.id);
      fresh.push(event);
    }
  }
  return fresh.sort(
    (a, b) =>
      Date.parse(a.received) - Date.parse(b.received) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/**
 * The `sync_results` tool: appends the events that the site has and the file has not, each
 * once, and answers a short summary.
 *
 * It reads the file first (a bad line stops it before any request), asks from 15 minutes before
 * the newest `received` time it has, so that an event that a slow Lambda stored late is still
 * found, reads every page, drops the ids it already has, and writes the old content plus the
 * new lines in one step. A fault on any page, or on the write, leaves the file as it was.
 * Syncs in one process take turns. The summary counts after each item's latest reset, of the
 * file or of the new events.
 */
export function syncResults(
  client: OwnerClient,
  paths: Paths,
): Promise<string> {
  return exclusive(paths.resultsFile, async () => {
    const local = await readLocal(paths.resultsFile);
    const newest = newestReceived(local.events);
    const since =
      newest === undefined
        ? undefined
        : new Date(newest - SYNC_OVERLAP_MS).toISOString();
    const fetched = await fetchEvents(client, since);
    const fresh = freshEvents(
      new Set(local.events.map((event) => event.id)),
      fetched,
    );
    if (fresh.length > 0) {
      await appendEvents(paths.resultsFile, local, fresh);
    }
    return summarize(
      fresh,
      local.events.length + fresh.length,
      relative(paths.repoRoot, paths.resultsFile),
      local.events,
    );
  });
}
