import type {
  Feed,
  ItemsIndex,
  Manifest,
  StudyEventInput,
} from "@joes-learning-app/schema";
import { eventN } from "./idb";

/** What the offline tests share: a feed, an index and events, built from plain lists. */

/** A feed of the given version, with one entry for each item, ranked in the order given. */
export function feedOf(version: number, items: readonly string[]): Feed {
  return {
    version,
    entries: items.map((item, place) => ({
      item,
      rank: place + 1,
      why: `Why ${item}.`,
      warmup: [],
    })),
    lastFetchedAt: null,
  };
}

/** An index of the manifests, each published one hour after the one before. */
export function indexOf(manifests: readonly Manifest[]): ItemsIndex {
  return {
    items: manifests.map((manifest, place) => ({
      manifest,
      publishedAt: new Date(
        Date.UTC(2026, 11, 4, 9 + place, 0, 0),
      ).toISOString(),
    })),
  };
}

/** The events 1 to `count`, in the order of their time. */
export function events(count: number): StudyEventInput[] {
  return Array.from({ length: count }, (_, i) => eventN(i + 1));
}

/** A file of `text`, as the entry of an item. */
export const blobOf = (text: string): Blob =>
  new Blob([text], { type: "text/html" });

/** The text of a blob. */
export const textOf = (blob: Blob | null): Promise<string | null> =>
  blob === null ? Promise.resolve(null) : blob.text();
