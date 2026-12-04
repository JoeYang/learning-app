import {
  RESULTS_PAGE_MAX,
  ownerItemsQuerySchema,
  type OwnerItems,
  type StudyEvent,
} from "@joes-learning-app/schema";
import { reasonOf } from "../events";
import { say } from "../respond";
import type { ItemRecord, OwnerStore } from "../store";
import type { Answer, Request } from "../types";
import { orUnavailable } from "../unavailable";
import type { OwnerDeps } from "./deps";
import { itemStats } from "./stats";

/** Before every event: the time to read the results from. */
const start = "1970-01-01T00:00:00.000Z";

/** Every event there is, page by page. A page whose cursor does not advance is a bug, not an endless loop. */
async function allEvents(store: OwnerStore): Promise<StudyEvent[]> {
  const events: StudyEvent[] = [];
  let after: string | undefined;
  do {
    const page = await store.eventsSince(start, after, RESULTS_PAGE_MAX);
    if (page.next !== null && after !== undefined && page.next <= after) {
      throw new Error("the results did not advance");
    }
    events.push(...page.events);
    after = page.next ?? undefined;
  } while (after !== undefined);
  return events;
}

/** The earlier publication first, then the smaller id. Times are compared as moments, not as text. */
function byPublishedThenId(a: ItemRecord, b: ItemRecord): number {
  const byTime = Date.parse(a.publishedAt) - Date.parse(b.publishedAt);
  if (byTime !== 0) {
    return byTime;
  }
  if (a.manifest.id === b.manifest.id) {
    return 0;
  }
  return a.manifest.id < b.manifest.id ? -1 : 1;
}

/**
 * GET /api/owner/items[?track=<name>]: every item, retired ones too and marked, each with
 * the live version, its four times and its scores, which are added up from all the
 * events (stats.ts). The earliest published comes first. `track` keeps the items of that
 * track, named exactly. A bad parameter is a 400 that says where. A fault of the store is
 * a 503.
 */
export function getOwnerItems(
  request: Request,
  { store, log }: OwnerDeps,
): Promise<Answer> {
  return orUnavailable(async () => {
    const query = ownerItemsQuerySchema.safeParse(request.query);
    if (!query.success) {
      return say(
        400,
        `send ?track=<name of a track>; ${reasonOf(query.error)}`,
      );
    }
    const { track } = query.data;
    const listed = (await store.listAllItems())
      .filter((item) => track === undefined || item.manifest.track === track)
      .sort(byPublishedThenId);
    const events = listed.length === 0 ? [] : await allEvents(store);
    const body: OwnerItems = { items: itemStats(listed, events) };
    return { status: 200, body };
  }, log);
}
