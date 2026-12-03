import { z } from "zod";
import { LIMITS, boundedText, slugId, utcTimestamp } from "./common";

const unique = (values: readonly unknown[]) =>
  new Set(values).size === values.length;

/** One warm-up question: the question `q` of an earlier item. */
const warmupRefSchema = z.strictObject({ item: slugId, q: slugId });

/** One card of the feed: an item, its place, the reason, and the warm-up questions to ask first. */
export const feedEntrySchema = z
  .strictObject({
    item: slugId,
    rank: z.int().min(1),
    why: boundedText(LIMITS.feedWhy),
    warmup: z.array(warmupRefSchema).max(LIMITS.warmupMax),
  })
  .refine((e) => e.warmup.every((w) => w.item !== e.item), {
    error: "a warm-up question must come from another item",
    path: ["warmup"],
  });

/**
 * The feed: one list with a version. Claude replaces it with `set_feed`; the phone reads it.
 * `lastFetchedAt` is when a phone last fetched it, or null when none has.
 */
export const feedSchema = z.strictObject({
  version: z.int().min(0),
  entries: z
    .array(feedEntrySchema)
    .max(LIMITS.feedEntriesMax)
    .refine((es) => unique(es.map((e) => e.rank)), "ranks must be unique")
    .refine((es) => unique(es.map((e) => e.item)), "items must be unique"),
  lastFetchedAt: utcTimestamp.nullable(),
});

export type FeedEntry = z.infer<typeof feedEntrySchema>;
export type Feed = z.infer<typeof feedSchema>;
