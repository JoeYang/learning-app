import type { ContentError, ContentSource } from "../content/source";
import type { SessionStore } from "../store/types";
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
