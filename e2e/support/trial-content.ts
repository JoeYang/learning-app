import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { manifestSchema, type Manifest } from "@joes-learning-app/schema";
import type { Catalog, FixtureItem } from "./catalog";

/**
 * The five built sessions of the Java trial (`content/java-ll-<n>-<name>`), read from disk as
 * the site would serve them: the manifests at `/api/items`, and each deck at
 * `/items/<id>/<version>/<entry>`.
 */

const CONTENT = resolve(import.meta.dirname, "../../content");
const PUBLISHED = "2026-12-05T09:00:00.000Z";

export interface TrialSession {
  item: FixtureItem;
  manifest: Manifest;
}

/** The ids of the built sessions of the trial, in order (their folders sort by their number). */
export function trialIds(): string[] {
  const ids = readdirSync(CONTENT)
    .filter((name) => /^java-ll-\d+-/.test(name))
    .sort();
  if (ids.length !== 5) {
    throw new Error(
      `the trial has 5 built sessions, not ${String(ids.length)}`,
    );
  }
  return ids;
}

/** The built session of one id. A folder that is not built fails here, by name. */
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
  const items = trialIds().map((id) => trialSession(id).item);
  return {
    items,
    index: {
      items: items.map((i) => ({
        manifest: i.manifest,
        publishedAt: PUBLISHED,
      })),
    },
  };
}
