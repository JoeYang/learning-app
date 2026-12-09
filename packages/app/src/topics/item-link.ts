import { sessionHash, startHash } from "../route";
import type { CatalogItem } from "./types";
import type { ItemLink } from "./views";

/**
 * How to open an item, wherever it is listed: the half-finished one goes back to its session
 * (`#/session`), which `#/start/` would replace; any other starts a new session, a done one too.
 */
export const linkOf = (item: CatalogItem): ItemLink =>
  item.halfFinished
    ? { item, action: "Resume", href: sessionHash() }
    : { item, action: "Start", href: startHash(item.manifest.id) };

/**
 * The tag of an item: `in progress` for the half-finished one (a done item studied again too),
 * else `done` or `new`.
 */
export function itemTag(item: CatalogItem): "in progress" | "done" | "new" {
  if (item.halfFinished) return "in progress";
  return item.done ? "done" : "new";
}
