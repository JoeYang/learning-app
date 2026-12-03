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
} as const;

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
