import type { CatalogData } from "../catalog/catalog";
import { linkOf } from "./item-link";
import { countOf } from "./library";
import { continueTarget } from "./model";
import type { TopicPage, TopicPageView } from "./views";

/** In place of Continue, for a topic whose every item is done. */
const ALL_DONE = "Every item is done.";
/** In place of Continue, for a topic with no live item (its items were retired). */
const NOTHING = "This topic has no items to study now.";

/**
 * The title of the page, in its top bar and its heading: the topic's once it loaded, else
 * "Topic" (while it loads, when a route failed, and for a topic the catalog has not got).
 */
export function pageTitle(view: TopicPageView): string {
  return view.status === "ready" ? view.topic.topic.title : "Topic";
}

/** How many of the ids the topic lists are not live items, in words, or null when none. */
function missingWords(count: number): string | null {
  if (count === 0) return null;
  return count === 1
    ? "1 of its items is not in the Library now."
    : `${String(count)} of its items are not in the Library now.`;
}

/**
 * What the topic page of `id` shows, from the catalog hook's answer. `loading` and `failed`
 * pass through; a catalog with no live topic of that id is `unknown`. Otherwise: the topic, with
 * its summary and done of total; Continue (`continueTarget`: the half-finished item, else the
 * first item not done, in phase order), or the words that say why there is none; the phases
 * with their done counts and their items, each of which can be opened; and how many listed
 * items are not live. A topic with no live item says so once, in place of Continue: no count
 * and no line of missing items beside it. It reads no clock and changes nothing it is given.
 */
export function topicPageView(data: CatalogData, id: string): TopicPageView {
  if (data.status !== "ready") return data;
  const topic = data.catalog.topics.find((t) => t.topic.id === id);
  if (topic === undefined) return { status: "unknown", id };
  const target = continueTarget(topic);
  const empty = topic.total === 0;
  const shown: TopicPage = {
    status: "ready",
    fromCopy: data.fromCopy,
    topic,
    count: empty ? null : countOf(topic),
    next: target === null ? null : linkOf(target),
    instead: target !== null ? null : empty ? NOTHING : ALL_DONE,
    phases: topic.phases.map((phase) => ({
      title: phase.title,
      done: phase.items.filter((i) => i.done).length,
      total: phase.items.length,
      items: phase.items.map(linkOf),
    })),
    missing: empty ? null : missingWords(topic.missing.length),
  };
  return shown;
}
