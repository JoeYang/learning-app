import { z } from "zod";
import { utcTimestamp, uuid } from "./common";
import { manifestSchema } from "./manifest";
import { topicSchema } from "./topic";

/** The most events in one POST to the events route. */
export const MAX_BATCH_EVENTS = 100;

/** The longest id the API repeats back for a refused event. A longer one is not repeated. */
export const REFUSED_ID_MAX = 64;

/** The longest reason the API gives for a refused event. */
export const REFUSED_REASON_MAX = 200;

/**
 * What the phone POSTs to send its outbox: 1 to 100 events. The envelope is checked
 * here; each event is left unchecked, because the server checks them one by one, so
 * that one bad event does not refuse the rest.
 */
export const eventBatchSchema = z.strictObject({
  events: z.array(z.unknown()).min(1).max(MAX_BATCH_EVENTS),
});

/** One event the server will never store: its place in the batch, its id when it had one, and why. */
export const refusedEventSchema = z.strictObject({
  index: z
    .int()
    .min(0)
    .max(MAX_BATCH_EVENTS - 1),
  id: z.string().max(REFUSED_ID_MAX).nullable(),
  reason: z.string().min(1).max(REFUSED_REASON_MAX),
});

/**
 * The answer to a batch. `stored` holds the id of every event that is now stored, those
 * stored earlier included, so that a resend is harmless. `refused` holds the events that
 * will never be stored: sending one again does not help.
 */
export const eventBatchAnswerSchema = z.strictObject({
  stored: z.array(uuid).max(MAX_BATCH_EVENTS),
  refused: z.array(refusedEventSchema).max(MAX_BATCH_EVENTS),
});

/** One published item in the index: its manifest and when it was published. */
export const itemsIndexEntrySchema = z.strictObject({
  manifest: manifestSchema,
  publishedAt: utcTimestamp,
});

/** The items index: every published item that is not retired. */
export const itemsIndexSchema = z.strictObject({
  items: z.array(itemsIndexEntrySchema),
});

/** One live topic as the app reads it: the topic and when its live version was published. */
export const topicsIndexEntrySchema = z.strictObject({
  topic: topicSchema,
  publishedAt: utcTimestamp,
});

export type EventBatch = z.infer<typeof eventBatchSchema>;
export type RefusedEvent = z.infer<typeof refusedEventSchema>;
export type EventBatchAnswer = z.infer<typeof eventBatchAnswerSchema>;
export type ItemsIndexEntry = z.infer<typeof itemsIndexEntrySchema>;
export type ItemsIndex = z.infer<typeof itemsIndexSchema>;
export type TopicsIndexEntry = z.infer<typeof topicsIndexEntrySchema>;
