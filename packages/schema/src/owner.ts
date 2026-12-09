import { z } from "zod";
import { LIMITS, boundedText, slugId, utcTimestamp } from "./common";
import { ITEM_KINDS, manifestSchema } from "./manifest";
import { RATINGS, studyEventSchema } from "./event";
import { feedSchema } from "./feed";
import { topicSchema } from "./topic";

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

/**
 * What the answers of one item add up to since its latest reset. Counts of events, never of
 * people. `resets` counts every reset of the item, before the latest too.
 */
const scoresSchema = z
  .strictObject({
    answers: z.int().min(0),
    correct: z.int().min(0),
    firstTryCorrect: z.int().min(0),
    sessions: z.int().min(0),
    done: z.int().min(0),
    lastRating: z.enum(RATINGS).nullable(),
    resets: z.int().min(0),
  })
  .refine((s) => s.correct <= s.answers, {
    error: "must not be greater than answers",
    path: ["correct"],
  })
  .refine((s) => s.firstTryCorrect <= s.correct, {
    error: "must not be greater than correct",
    path: ["firstTryCorrect"],
  });

/**
 * One item as the owner sees it: what is published (the live version, retired or not),
 * its times and the scores. `publishedAt` is when the live version went live. The two
 * studied times are the server's time of the first and the last event of any version, but a
 * reset. `resetAt` is the server's time of the latest reset, or null when it was never reset.
 */
export const ownerItemSchema = z
  .strictObject({
    id: slugId,
    version: z.int().min(1),
    title: boundedText(LIMITS.title),
    track: boundedText(LIMITS.track),
    kind: z.enum(ITEM_KINDS),
    retired: z.boolean(),
    publishedAt: utcTimestamp,
    retiredAt: utcTimestamp.nullable(),
    firstStudiedAt: utcTimestamp.nullable(),
    lastStudiedAt: utcTimestamp.nullable(),
    resetAt: utcTimestamp.nullable(),
    scores: scoresSchema,
  })
  .refine((item) => item.retired === (item.retiredAt !== null), {
    error: "a retired item has a retiredAt, and a live one has none",
    path: ["retiredAt"],
  })
  .refine((item) => (item.scores.resets === 0) === (item.resetAt === null), {
    error:
      "an item that was reset has a resetAt, and one that never was has none",
    path: ["resetAt"],
  });

/** What `GET /api/owner/items` takes in its query string: a track, to list only its items. */
export const ownerItemsQuerySchema = z.strictObject({
  track: boundedText(LIMITS.track).optional(),
});

/** `GET /api/owner/items`: every item, retired ones too. */
export const ownerItemsSchema = z.strictObject({
  items: z.array(ownerItemSchema),
});

/** What Claude POSTs to publish: the manifest of the version. */
export const publishInputSchema = z.strictObject({ manifest: manifestSchema });

/** A short-lived form for one POST to S3: the address and the fields to send with the file. */
const uploadFormSchema = z.strictObject({
  url: z.url(),
  fields: z.record(z.string(), z.string()),
});

/**
 * The answer to a publish: the form to upload the entry file with, or null for a quiz,
 * which has no entry file; and when the form stops working.
 */
export const publishAnswerSchema = z.strictObject({
  upload: uploadFormSchema.nullable(),
  expiresAt: utcTimestamp,
});

/** What Claude POSTs when the upload is done: the item and version that it published. */
export const confirmInputSchema = z.strictObject({
  id: slugId,
  version: z.int().min(1),
});

/** The answer to a confirm: the version that is live now, and when it went live. */
export const confirmAnswerSchema = z.strictObject({
  id: slugId,
  version: z.int().min(1),
  publishedAt: utcTimestamp,
});

/** What Claude POSTs to retire an item. */
export const retireInputSchema = z.strictObject({ id: slugId });

/** The answer to a retire. Retiring an item again gives the same answer. */
export const retireAnswerSchema = z.strictObject({
  id: slugId,
  retired: z.literal(true),
});

/** What Claude POSTs to publish a topic: the whole topic, at its new version. */
export const publishTopicInputSchema = z.strictObject({ topic: topicSchema });

/** The answer to a topic publish: the version that is live now, and when it went live. */
export const publishTopicAnswerSchema = z.strictObject({
  id: slugId,
  version: z.int().min(1),
  publishedAt: utcTimestamp,
});

/** What Claude POSTs to turn text into speech: the text, and the voice (default: the first of the list). */
export const speechInputSchema = z.strictObject({
  text: z
    .string()
    .max(SPEECH_MAX_CHARS)
    .refine((text) => text.trim() !== "", "must not be blank"),
  voice: z.enum(SPEECH_VOICES).optional(),
});

/** The answer to a speech request: an MP3, as base64 text. */
export const speechAnswerSchema = z.strictObject({
  format: z.literal("mp3"),
  audio: z.base64().min(1),
});

export type ResultsQuery = z.infer<typeof resultsQuerySchema>;
export type ResultsPage = z.infer<typeof resultsPageSchema>;
export type SetFeedInput = z.infer<typeof setFeedInputSchema>;
export type SetFeedAnswer = z.infer<typeof setFeedAnswerSchema>;
export type OwnerItem = z.infer<typeof ownerItemSchema>;
export type OwnerItems = z.infer<typeof ownerItemsSchema>;
export type PublishInput = z.infer<typeof publishInputSchema>;
export type PublishAnswer = z.infer<typeof publishAnswerSchema>;
export type ConfirmInput = z.infer<typeof confirmInputSchema>;
export type ConfirmAnswer = z.infer<typeof confirmAnswerSchema>;
export type PublishTopicInput = z.infer<typeof publishTopicInputSchema>;
export type PublishTopicAnswer = z.infer<typeof publishTopicAnswerSchema>;
export type RetireInput = z.infer<typeof retireInputSchema>;
export type RetireAnswer = z.infer<typeof retireAnswerSchema>;
export type SpeechInput = z.infer<typeof speechInputSchema>;
export type SpeechAnswer = z.infer<typeof speechAnswerSchema>;
