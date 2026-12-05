import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  feedSchema,
  manifestSchema,
  type Feed,
  type Manifest,
} from "@joes-learning-app/schema";
import type { Catalog, FixtureItem } from "./catalog";

/**
 * The five built sessions of the Java trial (`content/<id>`) and their feed
 * (`content/src/java-ll.feed.json`), read from disk as the site would serve them: the feed at
 * `/api/feed`, the manifests at `/api/items`, and each deck at `/items/<id>/<version>/<entry>`.
 */

const CONTENT = resolve(import.meta.dirname, "../../content");
const PUBLISHED = "2026-12-05T09:00:00.000Z";

export interface TrialSession {
  item: FixtureItem;
  manifest: Manifest;
}

export function trialFeed(): Feed {
  return feedSchema.parse(
    JSON.parse(readFileSync(join(CONTENT, "src/java-ll.feed.json"), "utf8")),
  );
}

/** The built session of one feed entry. A folder that is not built fails here, by name. */
export function trialSession(id: string): TrialSession {
  const folder = join(CONTENT, id);
  const manifest = manifestSchema.parse(
    JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8")),
  );
  if (!("entry" in manifest)) throw new Error(`${id} has no entry file`);
  return {
    manifest,
    item: {
      manifest,
      entry: {
        body: readFileSync(join(folder, manifest.entry)),
        contentType: "text/html; charset=utf-8",
      },
    },
  };
}

export function trialCatalog(): Catalog {
  const feed = trialFeed();
  const items = feed.entries.map((e) => trialSession(e.item).item);
  return {
    items,
    feed,
    index: {
      items: items.map((i) => ({
        manifest: i.manifest,
        publishedAt: PUBLISHED,
      })),
    },
  };
}
