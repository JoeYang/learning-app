import type { Screen } from "@joes-learning-app/schema";
import type { CatalogData } from "../catalog/catalog";
import { linkOf } from "./item-link";
import { isFolded } from "./screen";
import type { CatalogTopic } from "./types";
import type { LibraryShelves, LibraryView } from "./views";

/** Where a topic goes in its list: something left to study, finished, or no live item at all. */
function rank(topic: CatalogTopic): number {
  if (topic.total === 0) return 2;
  return topic.state === "finished" ? 1 : 0;
}

/** The topics with something left to study in the given order, then the finished, then the empty. */
const ordered = (topics: readonly CatalogTopic[]): CatalogTopic[] =>
  // A stable sort: the server's order stays within each rank.
  [...topics].sort((a, b) => rank(a) - rank(b));

/**
 * What the Library shows on this screen, from the catalog hook's answer. `loading` and `failed`
 * pass through, so that no part of the catalog shows when a route failed. From a catalog that
 * loaded: the topics made for this screen, finished last (and a topic with no live item after
 * them); the other screen's topics in the same order, to fold; and the items in no topic, for
 * "Other", each with how it opens (`linkOf`: the half-finished one resumes its session). It
 * reads no clock and changes nothing it is given.
 */
export function libraryView(data: CatalogData, screen: Screen): LibraryView {
  if (data.status !== "ready") return data;
  const { topics, other } = data.catalog;
  const here = topics.filter((t) => !isFolded(t.topic, screen));
  const there = topics.filter((t) => isFolded(t.topic, screen));
  const shelves: LibraryShelves = {
    status: "ready",
    fromCopy: data.fromCopy,
    topics: ordered(here),
    folded: {
      screen: screen === "phone" ? "desktop" : "phone",
      topics: ordered(there),
    },
    other: other.map(linkOf),
    empty: topics.length === 0 && other.length === 0,
  };
  return shelves;
}

/** How much of a topic is done: "1 of 3 done", or that it has no live item to study. */
export function countOf(topic: CatalogTopic): string {
  if (topic.total === 0) return "No items to study";
  return `${String(topic.done)} of ${String(topic.total)} done`;
}

const TAG = { new: "new", "in-progress": "in progress", finished: "finished" };

/** The tag of a topic's state, or null for a topic with no live item (it is neither). */
export function tagOf(topic: CatalogTopic): string | null {
  return topic.total === 0 ? null : TAG[topic.state];
}

const SCREEN_NAME: Readonly<Record<Screen, string>> = {
  phone: "Phone",
  desktop: "Desktop",
};

/** The name of the topics made for a screen, "Desktop topics": the name of the list in the fold. */
export function foldName(screen: Screen): string {
  return `${SCREEN_NAME[screen]} topics`;
}

/** The words of the fold: its screen and how many topics it holds, "Desktop topics (2)". */
export function foldLabel(folded: LibraryShelves["folded"]): string {
  return `${foldName(folded.screen)} (${String(folded.topics.length)})`;
}
