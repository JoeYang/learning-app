import type { BrowserContext } from "@playwright/test";
import { buildCatalog, type Catalog } from "./catalog";

/** A request that the page made to the (mocked) site. */
export interface Seen {
  method: string;
  path: string;
  headers: Record<string, string>;
}

/**
 * What a test can steer. The numbers count down: `failEntry` is how many of the next entry
 * requests are answered 500, and `entryStatus` is the status of every entry request that
 * is not failed by count.
 */
export interface ApiControl {
  seen: Seen[];
  failEntry: number;
  entryStatus: number;
  feedStatus: number;
  /** Make a request for the feed fail as a network error (no answer at all). */
  feedAbort: boolean;
  /** Answer the feed with this body (status 200) in place of the feed, e.g. text that is not JSON. */
  feedBody: string | null;
  itemsStatus: number;
  /** The status of `GET /api/topics`; 200 answers the catalog's topics. */
  topicsStatus: number;
  /** Make a request for the topics fail as a network error (no answer at all). */
  topicsAbort: boolean;
  /** Answer the topics with this body (status 200) in place of the topics. */
  topicsBody: string | null;
  /** The status of `GET /api/progress`; 200 answers the catalog's progress. */
  progressStatus: number;
  /**
   * The feed, the index, the items, the topics and the progress that the site answers with. A
   * test may replace them.
   */
  catalog: Catalog;
  /** Make the page wait this long for an entry. */
  entryDelayMs: number;
  /** Replace the body of an entry, by item id. */
  entryBody: Map<string, { body: Buffer | string; contentType: string }>;
}

const json = (status: number, body: unknown) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

/**
 * Stands in for the site: `GET /api/feed`, `GET /api/items`, `GET /api/topics`, `GET /api/progress`
 * and `GET /items/<id>/<version>/<entry>`.
 * Everything else is left to the dev server. Dropped at the end of the test with the context.
 */
export async function mockApi(
  context: BrowserContext,
  catalog: Catalog = buildCatalog(),
): Promise<ApiControl> {
  const control: ApiControl = {
    seen: [],
    failEntry: 0,
    entryStatus: 200,
    feedStatus: 200,
    feedAbort: false,
    feedBody: null,
    itemsStatus: 200,
    topicsStatus: 200,
    topicsAbort: false,
    topicsBody: null,
    progressStatus: 200,
    catalog,
    entryDelayMs: 0,
    entryBody: new Map(),
  };
  await context.route(
    /\/(api\/(feed|items|topics|progress)|items\/[^/]+\/\d+\/[^/]+)$/,
    async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      control.seen.push({
        method: request.method(),
        path,
        headers: request.headers(),
      });
      if (path === "/api/feed") {
        if (control.feedAbort) {
          await route.abort();
          return;
        }
        if (control.feedBody !== null) {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: control.feedBody,
          });
          return;
        }
        await route.fulfill(
          control.feedStatus === 200
            ? json(200, control.catalog.feed)
            : { status: control.feedStatus, body: "no" },
        );
        return;
      }
      if (path === "/api/items") {
        await route.fulfill(
          control.itemsStatus === 200
            ? json(200, control.catalog.index)
            : { status: control.itemsStatus, body: "no" },
        );
        return;
      }
      if (path === "/api/topics") {
        if (control.topicsAbort) {
          await route.abort();
          return;
        }
        if (control.topicsBody !== null) {
          await route.fulfill({ status: 200, body: control.topicsBody });
          return;
        }
        await route.fulfill(
          control.topicsStatus === 200
            ? json(200, control.catalog.topics ?? { topics: [] })
            : { status: control.topicsStatus, body: "no" },
        );
        return;
      }
      if (path === "/api/progress") {
        await route.fulfill(
          control.progressStatus === 200
            ? json(200, control.catalog.progress ?? { progress: [] })
            : { status: control.progressStatus, body: "no" },
        );
        return;
      }
      const [, , id, , entry] = path.split("/");
      if (control.entryDelayMs > 0) {
        await new Promise((resolve) =>
          setTimeout(resolve, control.entryDelayMs),
        );
      }
      if (control.failEntry > 0) {
        control.failEntry -= 1;
        await route.fulfill({ status: 500, body: "broken" });
        return;
      }
      if (control.entryStatus !== 200) {
        await route.fulfill({ status: control.entryStatus, body: "no" });
        return;
      }
      const replaced = id === undefined ? undefined : control.entryBody.get(id);
      const item = control.catalog.items.find(
        (i) =>
          i.manifest.id === id &&
          "entry" in i.manifest &&
          i.manifest.entry === entry,
      );
      const file = replaced ?? item?.entry;
      if (file === undefined || file === null) {
        await route.fulfill({ status: 404, body: "not found" });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: file.contentType,
        body: file.body,
      });
    },
  );
  return control;
}
