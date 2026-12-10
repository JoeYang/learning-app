import type {
  ProgressEntry,
  Screen,
  TopicsIndexEntry,
} from "@joes-learning-app/schema";
import type { CatalogData } from "../catalog/catalog";
import { buildCatalog } from "../topics/model";
import type { CatalogInput } from "../topics/types";
import { deckManifest, sessionState } from "./fixtures";

/** What the tests of the Library and the topic page share: a catalog made by the model. */

const PUBLISHED = "2026-12-01T00:00:00.000Z";

/** The items index of a deck for each id, titled `Item <id>`, in the order given. */
export const itemsOf = (...ids: string[]): CatalogInput["items"] => ({
  items: ids.map((id) => ({
    manifest: deckManifest({ id, title: `Item ${id}` }),
    publishedAt: PUBLISHED,
  })),
});

/** A live topic made for `screen`, titled `Topic <id>`, of `phases`, each `[title, ids]`. */
export const topicOf = (
  id: string,
  phases: [string, string[]][],
  screen: Screen = "phone",
): TopicsIndexEntry => ({
  topic: {
    id,
    version: 1,
    title: `Topic ${id}`,
    summary: `What ${id} is about.`,
    screen,
    phases: phases.map(([title, items]) => ({ title, items })),
  },
  publishedAt: PUBLISHED,
});

/** The server counts one done of `item` since its latest reset. */
export const doneOnServer = (item: string): ProgressEntry => ({
  item,
  done: 1,
  lastDoneAt: "2026-12-06T12:00:00.000Z",
  resetAt: null,
});

/** This phone's current session, of `item`, not finished: the item is half-finished. */
export const halfFinished = (item: string) =>
  sessionState({ manifest: deckManifest({ id: item }), finishedAt: null });

/**
 * The hook's answer for a catalog of `topics` over `items`. Nothing is done and nothing is
 * half-finished unless `over` says so.
 */
export function readyCatalog(
  items: CatalogInput["items"],
  topics: TopicsIndexEntry[],
  over: Partial<CatalogInput> & { fromCopy?: boolean } = {},
): CatalogData {
  const { fromCopy = false, ...input } = over;
  return {
    status: "ready",
    fromCopy,
    catalog: buildCatalog({
      items,
      topics: { topics },
      progress: { progress: [] },
      waitingDone: [],
      current: null,
      ...input,
    }),
  };
}
