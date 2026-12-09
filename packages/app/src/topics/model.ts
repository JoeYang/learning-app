import type { ItemsIndexEntry } from "@joes-learning-app/schema";
import type { SessionState } from "../session/types";
import type {
  Catalog,
  CatalogInput,
  CatalogItem,
  CatalogPhase,
  CatalogTopic,
  TopicState,
} from "./types";

/**
 * Whether the item is done (the done rule): the server counts a done of it since its latest
 * reset, or this phone finished a session of it after that reset. A session finished before the
 * reset, or in its millisecond, is ignored: the outbox may still hold its done, and the reset
 * was meant to start the item again. With no reset, any finished session counts, so that an item
 * finished in a tunnel is done before the outbox reaches the server.
 */
function isDone(
  serverDone: number,
  resetAt: string | null,
  finishedAt: readonly string[],
): boolean {
  if (serverDone > 0) {
    return true;
  }
  const after = resetAt === null ? null : Date.parse(resetAt);
  return finishedAt.some((at) => after === null || Date.parse(at) > after);
}

/** The finish times of the sessions finished on this phone, by item. */
function finishTimes(finished: readonly SessionState[]): Map<string, string[]> {
  const times = new Map<string, string[]>();
  for (const session of finished) {
    if (session.finishedAt === null) continue;
    const id = session.manifest.id;
    times.set(id, [...(times.get(id) ?? []), session.finishedAt]);
  }
  return times;
}

/** Nothing done and nothing half-finished; some of it; or every live item done (and at least one). */
function stateOf(items: readonly CatalogItem[]): TopicState {
  const done = items.filter((i) => i.done).length;
  if (items.length > 0 && done === items.length) return "finished";
  return done > 0 || items.some((i) => i.halfFinished) ? "in-progress" : "new";
}

/**
 * Groups the live items into the live topics, from the server's answers and this phone's own
 * sessions (see `types.ts`). The topics keep the server's order, and the phases and their items
 * the topic's. An id that a topic lists and that is not a live item (a retired one) is left out
 * and named in `missing`; a phase with no live item is left out, and a topic is kept even with
 * none. An item that two topics list (the server never answers that) goes to the first. The live
 * items in no topic are `other`, in the order of the index. Progress and sessions of an item that
 * is not live are ignored. It reads no clock and changes nothing it is given.
 */
export function buildCatalog(input: CatalogInput): Catalog {
  const progress = new Map(input.progress.progress.map((p) => [p.item, p]));
  const finished = finishTimes(input.finished);
  const current =
    input.current !== null && input.current.finishedAt === null
      ? input.current.manifest.id
      : null;

  const itemOf = ({ manifest, publishedAt }: ItemsIndexEntry): CatalogItem => {
    const server = progress.get(manifest.id);
    return {
      manifest,
      publishedAt,
      done: isDone(
        server?.done ?? 0,
        server?.resetAt ?? null,
        finished.get(manifest.id) ?? [],
      ),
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
