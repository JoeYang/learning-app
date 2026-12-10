import type { CatalogData } from "../catalog/catalog";
import { continueTarget } from "./model";
import type { CatalogItem } from "./types";

/**
 * What Start next on the done screen opens, from the catalog hook's answer and the item of the
 * session just finished: the Continue target of the topic that holds that item. The item's
 * `done` waits in the outbox (or the server has it), so the model counts it as done and the
 * target is another item. The item just finished is never offered: one finished with no `done`
 * (Finish) is the target of its own topic, and then there is none. None too while the catalog
 * loads, when a route failed, for an item in no topic or not live, and for a topic with every
 * item done: the done screen then shows only Home. It reads no clock and changes nothing.
 */
export function startNextOf(
  data: CatalogData,
  itemId: string,
): CatalogItem | null {
  if (data.status !== "ready") return null;
  const topic = data.catalog.topics.find((t) =>
    t.phases.some((p) => p.items.some((i) => i.manifest.id === itemId)),
  );
  if (topic === undefined) return null;
  const target = continueTarget(topic);
  return target === null || target.manifest.id === itemId ? null : target;
}
