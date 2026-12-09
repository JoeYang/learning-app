import { ContentError, type CatalogSource } from "../content/source";
import type { SessionStore } from "../store/types";
import { buildCatalog } from "../topics/model";
import type { Catalog } from "../topics/types";

/** The three routes the catalog is loaded from: `GET /api/items`, `/api/topics` and `/api/progress`. */
export type CatalogRoute = "items" | "topics" | "progress";

/**
 * What the catalog hook gives. `ready`: the catalog, and whether it is the last fetched copy on
 * the phone (`fromCopy`: the network failed and a copy answered for the items, the topics or the
 * progress), which a screen must say, so that stale progress is never shown as fresh. `failed`:
 * one of the routes could not be had, not even from a copy; `route` names it (the first, when
 * several failed) and `error` says why. No part of the catalog is shown then.
 */
export type CatalogData =
  | { readonly status: "loading" }
  | {
      readonly status: "ready";
      readonly catalog: Catalog;
      readonly fromCopy: boolean;
    }
  | {
      readonly status: "failed";
      readonly route: CatalogRoute;
      readonly error: ContentError;
    };

/** What loading the catalog needs. */
export interface CatalogDeps {
  /**
   * The three routes, each answer with whether it was the copy: the saved source's `answers` on
   * the page, `fromNetwork` of a plain source elsewhere.
   */
  readonly source: CatalogSource;
  /** This phone's session store: the current session. */
  readonly store: Promise<Pick<SessionStore, "peekCurrent">>;
  /** The items whose `done` waits in this phone's outbox (`OutboxStore.waitingDone`). */
  readonly waitingDone: () => Promise<readonly string[]>;
}

/** The words of each route, for an error that is not a ContentError. */
const WHAT: Readonly<Record<CatalogRoute, string>> = {
  items: "The list of items",
  topics: "The list of topics",
  progress: "The progress",
};

type Got<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly ok: false;
      readonly route: CatalogRoute;
      readonly error: ContentError;
    };

/** The answer of one route, or its error as a ContentError. */
async function get<T>(
  route: CatalogRoute,
  call: () => Promise<T>,
): Promise<Got<T>> {
  try {
    return { ok: true, value: await call() };
  } catch (error) {
    return {
      ok: false,
      route,
      error:
        error instanceof ContentError
          ? error
          : new ContentError("status", `${WHAT[route]} could not be loaded.`, {
              cause: error,
            }),
    };
  }
}

const failed = ({
  route,
  error,
}: Extract<Got<unknown>, { ok: false }>): Extract<
  CatalogData,
  { status: "failed" }
> => ({
  status: "failed",
  route,
  error,
});

/**
 * Loads the catalog: the three routes, this phone's outbox (before the progress) and its current
 * session, then the topic model. A route that fails (after the copy, when the source has one) makes it `failed`, naming
 * the first of items, topics and progress that failed. The outbox and the session are not an
 * error: when they cannot be read, no done is waiting and nothing is half-finished. It never
 * rejects.
 */
export async function loadCatalog(
  deps: CatalogDeps,
): Promise<Exclude<CatalogData, { status: "loading" }>> {
  const { source, store } = deps;
  const items = get("items", () => source.items());
  const topics = get("topics", () => source.topics());
  const current = store.then((s) => s.peekCurrent()).catch(() => null);
  // The outbox is read before the progress is asked for: a done that the sender settles in
  // between is then in the outbox or in the progress, never in neither.
  const waitingDone = await deps
    .waitingDone()
    .catch((): readonly string[] => []);
  const progress = await get("progress", () => source.progress());
  const [itemsGot, topicsGot, currentGot] = await Promise.all([
    items,
    topics,
    current,
  ]);
  // In the order of the routes, so that the first that failed is named.
  if (!itemsGot.ok) return failed(itemsGot);
  if (!topicsGot.ok) return failed(topicsGot);
  if (!progress.ok) return failed(progress);
  return {
    status: "ready",
    catalog: buildCatalog({
      items: itemsGot.value.value,
      topics: topicsGot.value.value,
      progress: progress.value.value,
      waitingDone,
      current: currentGot,
    }),
    // Each answer says for itself whether it was the copy, so no other caller can change it.
    fromCopy:
      itemsGot.value.fromCopy ||
      topicsGot.value.fromCopy ||
      progress.value.fromCopy,
  };
}
