import type { CatalogData } from "../catalog/catalog";
import type { CatalogItem } from "./types";

/**
 * The items that Home lists under "Saved on this device": the downloaded items (`downloaded`, the
 * sync's list of ids) that the catalog has, whether a topic lists them or not, in the order of
 * `downloaded`. Pure.
 *
 * Nothing while the catalog loads or when a route failed: no part of the catalog is shown then, and
 * the manifests that name the items come from it. An id that is not a live item is left out.
 */
export function savedOnDevice(
  data: CatalogData,
  downloaded: readonly string[],
): CatalogItem[] {
  if (data.status !== "ready") return [];
  const live = new Map<string, CatalogItem>();
  const { topics, other } = data.catalog;
  for (const item of [
    ...topics.flatMap((t) => t.phases.flatMap((p) => p.items)),
    ...other,
  ]) {
    live.set(item.manifest.id, item);
  }
  const listed = new Set<string>();
  const found: CatalogItem[] = [];
  for (const id of downloaded) {
    const item = live.get(id);
    if (item === undefined || listed.has(id)) continue;
    listed.add(id);
    found.push(item);
  }
  return found;
}
