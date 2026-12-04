import { z } from "zod";
import { utcTimestamp } from "./common";
import { studyEventSchema } from "./event";
import { feedSchema } from "./feed";

/**
 * The header that carries the owner token on every `/api/owner/*` request. The token is
 * a second secret behind the login cookies: the Lambda keeps only its SHA-256.
 */
export const OWNER_TOKEN_HEADER = "x-owner-token";

/** The most events in one page of results. */
export const RESULTS_PAGE_MAX = 500;

/** The most characters of text that one speech request may turn into audio. */
export const SPEECH_MAX_CHARS = 3000;

/**
 * The voices a speech request may name: neural English and Italian voices of Amazon
 * Polly. The first is the default. A voice outside this list is refused, so that a
 * request cannot ask Polly for a voice that costs more or is not in this region.
 */
export const SPEECH_VOICES = [
  "Olivia",
  "Joanna",
  "Matthew",
  "Amy",
  "Bianca",
  "Adriano",
] as const;

/**
 * The sort key of a stored event, which is what pages of results use as a cursor: the
 * server's time with its milliseconds, a `#`, and the event's id.
 */
export const resultsCursorSchema = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z#[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
    "must be the time and id of an event, as an earlier page gave it",
  );

/**
 * What `GET /api/owner/results` takes in its query string: `since` is the server's time
 * to read from (default: the start), and `after` is the cursor of the last page.
 */
export const resultsQuerySchema = z.strictObject({
  since: utcTimestamp.optional(),
  after: resultsCursorSchema.optional(),
});

/** One page of results: events by the server's time, and the cursor for the next page, or null at the end. */
export const resultsPageSchema = z.strictObject({
  events: z.array(studyEventSchema).max(RESULTS_PAGE_MAX),
  next: resultsCursorSchema.nullable(),
});

/**
 * What Claude POSTs to set the feed: the version it read last, and the new list. The
 * list has the rules of the feed. The version is the one it replaces: an older one is
 * refused, so that two writers cannot overwrite each other.
 */
export const setFeedInputSchema = feedSchema.pick({
  version: true,
  entries: true,
});

/** The answer to a set feed: its new version. */
export const setFeedAnswerSchema = z.strictObject({
  version: z.int().min(1),
});

export type ResultsQuery = z.infer<typeof resultsQuerySchema>;
export type ResultsPage = z.infer<typeof resultsPageSchema>;
export type SetFeedInput = z.infer<typeof setFeedInputSchema>;
export type SetFeedAnswer = z.infer<typeof setFeedAnswerSchema>;
