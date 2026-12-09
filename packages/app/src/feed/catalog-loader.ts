import {
  fromNetwork,
  type CatalogSource,
  type ContentSource,
} from "../content/source";
import type { SessionStore } from "../store/types";
import type { CatalogData, CatalogDeps } from "./catalog";

/** The parts of the services that the catalog reads. The page's `Services` is one. */
export interface CatalogServices {
  readonly source: ContentSource;
  readonly store: Promise<Pick<SessionStore, "peekCurrent">>;
  readonly offline?:
    | {
        readonly source: { readonly answers: CatalogSource };
        waitingDone(): Promise<readonly string[]>;
      }
    | undefined;
}

/**
 * What `loadCatalog` reads, from the services: with the offline layer, the saved source's
 * `answers` (each marked when it was the copy) and the items whose `done` waits in the outbox;
 * without it (the unit tests), the plain source, all fresh, and no done waiting.
 */
export function catalogDeps(services: CatalogServices): CatalogDeps {
  const { offline } = services;
  return {
    source: offline?.source.answers ?? fromNetwork(services.source),
    store: services.store,
    waitingDone: () => offline?.waitingDone() ?? Promise.resolve([]),
  };
}

/** The state of the catalog for a screen, and the ways to load it. */
export interface CatalogLoader {
  readonly snapshot: () => CatalogData;
  /** Calls `listener` at each change of the state. Returns the function that stops it. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Loads, the first time it is called; later calls do nothing. */
  readonly start: () => void;
  /** Goes back to `loading` and loads again. The answer of an earlier load is not heard. */
  readonly retry: () => void;
}

/**
 * Holds the state of the catalog (`loading`, then the answer of `load`) for `useCatalog`, so
 * that the hook is a thin wrapper and its rules are tested without a page. `load` never rejects
 * (`loadCatalog` does not).
 */
export function createCatalogLoader(
  load: () => Promise<Exclude<CatalogData, { status: "loading" }>>,
): CatalogLoader {
  let state: CatalogData = { status: "loading" };
  let attempt = 0;
  const listeners = new Set<() => void>();
  const publish = (next: CatalogData) => {
    state = next;
    for (const listener of listeners) listener();
  };
  const run = () => {
    attempt += 1;
    const mine = attempt;
    void load().then((answer) => {
      if (mine === attempt) publish(answer);
    });
  };
  return {
    snapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (attempt === 0) run();
    },
    retry() {
      publish({ status: "loading" });
      run();
    },
  };
}
