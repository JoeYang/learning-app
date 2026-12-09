import type { CatalogItem } from "./types";
import type { HomeView } from "./views";

/** One topic of the list beside a session: its title, done of total, and whether it holds the item playing. */
export interface AsideTopic {
  readonly id: string;
  readonly title: string;
  readonly count: string;
  readonly playing: boolean;
}

/**
 * Home's list beside a session and Look again (the two-pane layout), from Home's view: every
 * topic in progress, this screen's and then the other screen's (the list has no fold: it holds
 * no control), each with its done of total. The topic that holds the item playing is marked:
 * `item` when the screen names one (Look again), else the half-finished item of the session.
 * Null while the catalog loads and when a route failed: the list then shows nothing. It reads
 * no clock and changes nothing it is given.
 */
export function homeAsideOf(
  view: HomeView,
  item?: string,
): readonly AsideTopic[] | null {
  if (view.status !== "ready") return null;
  const playing = (i: CatalogItem) =>
    item === undefined ? i.halfFinished : i.manifest.id === item;
  return [...view.topics, ...view.folded.topics].map(({ topic, count }) => ({
    id: topic.topic.id,
    title: topic.topic.title,
    count,
    playing: topic.phases.some((phase) => phase.items.some(playing)),
  }));
}
