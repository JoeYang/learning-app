import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  manifestSchema,
  topicSchema,
  type Manifest,
} from "@joes-learning-app/schema";
import type { Catalog, FixtureItem } from "./catalog";

/**
 * The built sessions of the Java course (`content/java-low-latency-<nn>-<name>`), read from disk
 * as the site would serve them: the manifests at `/api/items`, and each deck at
 * `/items/<id>/<version>/<entry>`.
 */

const CONTENT = resolve(import.meta.dirname, "../../content");
const PUBLISHED = "2026-12-05T09:00:00.000Z";

/** The ids of the sessions, in order, from the topic: so a session that is added runs too. */
export const COURSE_IDS: readonly string[] = topicSchema
  .parse(
    JSON.parse(
      readFileSync(join(CONTENT, "topics/java-low-latency.json"), "utf8"),
    ),
  )
  .phases.flatMap((phase) => phase.items);

export interface CourseSession {
  item: FixtureItem;
  manifest: Manifest;
}

/** The built session of one id. A folder that is not built fails here, by name. */
export function courseSession(id: string): CourseSession {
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

export function courseCatalog(): Catalog {
  const items = COURSE_IDS.map((id) => courseSession(id).item);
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
