import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { manifestSchema, type Manifest } from "@joes-learning-app/schema";
import type { Catalog, FixtureItem } from "./catalog";

/**
 * The built sessions of the Java trial (`content/java-ll-<n>-<name>`), read from disk as
 * the site would serve them: the manifests at `/api/items`, and each deck at
 * `/items/<id>/<version>/<entry>`.
 */

const CONTENT = resolve(import.meta.dirname, "../../content");
const PUBLISHED = "2026-12-05T09:00:00.000Z";

export interface TrialSession {
  item: FixtureItem;
  manifest: Manifest;
}

/** The number of a session of the trial, from its folder name `java-ll-<n>-<name>`, or null. */
function sessionNumber(name: string): number | null {
  const found = /^java-ll-(\d+)-/.exec(name)?.[1];
  return found === undefined ? null : Number(found);
}

/**
 * The ids of the built sessions of the trial, in the order of their numbers (so 10 comes after
 * 2). They must be numbered 1, 2, 3 and on, with no gap and no number twice.
 */
export function trialIds(): string[] {
  const sessions = readdirSync(CONTENT).flatMap((name) => {
    const n = sessionNumber(name);
    return n === null ? [] : [{ name, n }];
  });
  sessions.sort((a, b) => a.n - b.n);
  const numbers = sessions.map((s) => s.n);
  if (numbers.length === 0 || numbers.some((n, place) => n !== place + 1)) {
    throw new Error(
      `the trial's sessions must be numbered 1 to n, not: ${numbers.join(", ")}`,
    );
  }
  return sessions.map((s) => s.name);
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
