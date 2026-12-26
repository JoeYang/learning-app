import type { ItemsIndexEntry } from "@joes-learning-app/schema";
import type {
  Catalog,
  CatalogInput,
  CatalogItem,
  CatalogPhase,
  CatalogTopic,
  TopicState,
} from "./types";

/** Nothing done and nothing half-finished; some of it; or every live item done (and at least one). */
function stateOf(items: readonly CatalogItem[]): TopicState {
  const done = items.filter((i) => i.done).length;
  if (items.length > 0 && done === items.length) return "finished";
  return done > 0 || items.some((i) => i.halfFinished) ? "in-progress" : "new";
}

/**
 * Groups the live items into the live topics, from the server's answers and this phone's
 * outbox and current session (see `types.ts`). The done rule: an item is done when the server
 * counts a done of it since its latest reset, or when a `done` event of it still waits in the
 * outbox. Nothing is compared by time: the server orders by when it gets an event, so a waiting
 * done will count there too, and a session that sent no done (it was left with Close, or the
 * server refused its done) never does. The topics keep the server's order, and the phases and their items
 * the topic's. An id that a topic lists and that is not a live item (a retired one) is left out
 * and named in `missing`; a phase with no live item is left out, and a topic is kept even with
 * none. An item that two topics list (the server never answers that) goes to the first. The live
 * items in no topic are `other`, in the order of the index. Progress and sessions of an item that
 * is not live are ignored. It reads no clock and changes nothing it is given.
 */
export function buildCatalog(input: CatalogInput): Catalog {
  const progress = new Map(input.progress.progress.map((p) => [p.item, p]));
  const waiting = new Set(input.waitingDone);
  const current =
    input.current !== null && input.current.finishedAt === null
      ? input.current.manifest.id
      : null;

  const itemOf = ({ manifest, publishedAt }: ItemsIndexEntry): CatalogItem => {
    const server = progress.get(manifest.id);
    return {
      manifest,
      publishedAt,
      done: (server?.done ?? 0) > 0 || waiting.has(manifest.id),
      resetAt: server?.resetAt ?? null,
      halfFinished: manifest.id === current,
    };
  };

  const live = new Map(input.items.items.map((i) => [i.manifest.id, i]));
  const placed = new Set<string>();
  const topics = input.topics.topics.map(({ topic, publishedAt }) => {
    const missing: string[] = [];
    const phases: CatalogPhase[] = [];
    for (const phase of topic.phases) {
      const items: CatalogItem[] = [];
      for (const id of phase.items) {
        const entry = live.get(id);
        if (entry === undefined) {
          missing.push(id);
        } else if (!placed.has(id)) {
          placed.add(id);
          items.push(itemOf(entry));
        }
      }
      if (items.length > 0) phases.push({ title: phase.title, items });
    }
    const all = phases.flatMap((p) => p.items);
    const result: CatalogTopic = {
      topic,
      publishedAt,
      phases,
      missing,
      done: all.filter((i) => i.done).length,
      total: all.length,
      state: stateOf(all),
    };
    return result;
  });
  const other = input.items.items
    .filter((i) => !placed.has(i.manifest.id))
    .map(itemOf);
  return { topics, other };
}

/**
 * The Continue target of a topic: its half-finished item, else its first item that is not done,
 * in phase order; none for a topic with every item done (or with no live item). Nothing is based
 * on dates. A half-finished item wins even when it is done (a done item studied again), so that
 * Continue goes back to the session in progress.
 */
export function continueTarget(topic: CatalogTopic): CatalogItem | null {
  const items = topic.phases.flatMap((p) => p.items);
  return (
    items.find((i) => i.halfFinished) ?? items.find((i) => !i.done) ?? null
  );
}
