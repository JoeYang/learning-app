import { ContentError, type ContentSource } from "../content/source";
import type { SessionState } from "../session/types";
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
  /** The content source: with the copies in front of the network on the page. */
  readonly source: Pick<ContentSource, CatalogRoute>;
  /** This phone's sessions: the finished ones and the current one. */
  readonly store: Promise<Pick<SessionStore, "listFinished" | "peekCurrent">>;
  /** Whether the last answers came from the copy (`catalogFromCopy`); false with no offline layer. */
  readonly fromCopy: () => boolean;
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
 * Loads the catalog: the three routes and this phone's sessions, all at once, then the topic
 * model. A route that fails (after the copy, when the source has one) makes it `failed`, naming
 * the first of items, topics and progress that failed. The sessions are not an error: when they
 * cannot be read, the history is empty and nothing is half-finished. It never rejects.
 */
export async function loadCatalog(
  deps: CatalogDeps,
): Promise<Exclude<CatalogData, { status: "loading" }>> {
  const { source, store } = deps;
  const [items, topics, progress, finished, current] = await Promise.all([
    get("items", () => source.items()),
    get("topics", () => source.topics()),
    get("progress", () => source.progress()),
    store
      .then((s) => s.listFinished())
      .catch((): readonly SessionState[] => []),
    store.then((s) => s.peekCurrent()).catch(() => null),
  ]);
  // In the order of the routes, so that the first that failed is named.
  if (!items.ok) return failed(items);
  if (!topics.ok) return failed(topics);
  if (!progress.ok) return failed(progress);
  return {
    status: "ready",
    catalog: buildCatalog({
      items: items.value,
      topics: topics.value,
      progress: progress.value,
      finished,
      current,
    }),
    fromCopy: deps.fromCopy(),
  };
}
