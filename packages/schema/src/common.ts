import { z } from "zod";

/** Every size limit in one place. Text lengths count UTF-16 code units, as `String.length` does. */
export const LIMITS = {
  slug: 64,
  entry: 100,
  title: 120,
  track: 60,
  prompt: 500,
  option: 200,
  why: 500,
  optionsMin: 2,
  optionsMax: 6,
  questionsMax: 30,
  minutesMin: 1,
  minutesMax: 60,
  feedWhy: 280,
  warmupMax: 5,
  feedEntriesMax: 50,
  chaptersMax: 100,
  summary: 500,
  phasesMax: 20,
  phaseItemsMax: 50,
} as const;

/** The most bytes in one file of an item: its entry file. A narrated deck is 5 to 20 MB. */
export const ITEM_MAX_BYTES = 25 * 1024 * 1024;

/** The most bytes in `manifest.json`. A checker reads its size before it reads the file. */
export const MANIFEST_MAX_BYTES = 256 * 1024;

/**
 * The most bytes in a topic file, `content/topics/<id>.json`, and so in the body that publishes
 * it: one limit for `check-topic`, the MCP server and the API. The largest topic the schema
 * accepts is under 100 KB, even with two-space indents, so this leaves room for any layout.
 */
export const TOPIC_MAX_BYTES = 256 * 1024;

/** An id that is safe in a URL and in an S3 key: `java-observer-1`. */
export const slugId = z
  .string()
  .max(LIMITS.slug)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "must be lowercase letters and digits, joined by single hyphens",
  );

/** A UUID, as the phone makes for an event id. */
export const uuid = z.uuid();

/** An ISO 8601 time in UTC, such as `2026-12-04T09:30:00.000Z`. Offsets other than `Z` are refused. */
export const utcTimestamp = z.iso.datetime();

/** A text that is not empty, not blank and at most `max` long. */
export const boundedText = (max: number) =>
  z
    .string()
    .max(max)
    .refine((s) => s.trim() !== "", "must not be blank");
