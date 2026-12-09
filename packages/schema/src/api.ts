import { z } from "zod";
import { slugId, utcTimestamp, uuid } from "./common";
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

/** The topics list: every live topic, as `GET /api/topics` answers it. */
export const topicsIndexSchema = z.strictObject({
  topics: z.array(topicsIndexEntrySchema),
});

/**
 * The progress of one item, as the server keeps it. It counts only what came after the latest
 * reset: `done` is the number of `done` events received since, `lastDoneAt` is the server's time
 * of the last of them (null when `done` is 0), and `resetAt` is the server's time of the latest
 * reset (null when the item was never reset). An item with no events has 0 and two nulls.
 */
export const progressEntrySchema = z
  .strictObject({
    item: slugId,
    done: z.int().min(0),
    lastDoneAt: utcTimestamp.nullable(),
    resetAt: utcTimestamp.nullable(),
  })
  .refine((p) => (p.done === 0) === (p.lastDoneAt === null), {
    error: "a done time goes with a done count above 0, and with nothing else",
    path: ["lastDoneAt"],
  })
  .refine(
    (p) => {
      if (p.lastDoneAt === null || p.resetAt === null) return true;
      // A time that is not a UTC time is refused on its own path already: say nothing twice.
      if (!utcTimestamp.safeParse(p.lastDoneAt).success) return true;
      if (!utcTimestamp.safeParse(p.resetAt).success) return true;
      return Date.parse(p.lastDoneAt) >= Date.parse(p.resetAt);
    },
    { error: "must not be before the reset", path: ["lastDoneAt"] },
  );

/**
 * The progress list, as `GET /api/progress` answers it: one entry for each item that has a
 * progress row on the server. An item with no `done` and no reset has none: the app takes it
 * as not done.
 */
export const progressIndexSchema = z.strictObject({
  progress: z.array(progressEntrySchema),
});

/** The most actions that one DynamoDB transaction holds. */
const TRANSACTION_ACTIONS_MAX = 100;

/** What a reset writes for each item of the topic: the reset event, its id marker and the progress row. */
const RESET_ACTIONS_PER_ITEM = 3;

/** What a reset writes once: the topics revision, which it moves on, as every write of the topics does. */
const RESET_ACTIONS_ONCE = 1;

/**
 * The most items a topic may have for a reset. A reset is one transaction, so that a topic is
 * never half reset, and all its actions must fit in one: (100 - 1) / 3 = 33, rounded down.
 * A topic with more items is refused, and nothing is written.
 */
export const RESET_ITEMS_MAX = Math.floor(
  (TRANSACTION_ACTIONS_MAX - RESET_ACTIONS_ONCE) / RESET_ACTIONS_PER_ITEM,
);

/** What the app POSTs to reset a topic: the topic's id. */
export const resetTopicInputSchema = z.strictObject({ id: slugId });

/**
 * The answer to a reset: the topic, the items whose progress starts again (in the topic's
 * order), and the server's time of the reset, which is now their `resetAt`.
 */
export const resetTopicAnswerSchema = z.strictObject({
  id: slugId,
  items: z.array(slugId).min(1).max(RESET_ITEMS_MAX),
  resetAt: utcTimestamp,
});

export type EventBatch = z.infer<typeof eventBatchSchema>;
export type RefusedEvent = z.infer<typeof refusedEventSchema>;
export type EventBatchAnswer = z.infer<typeof eventBatchAnswerSchema>;
export type ItemsIndexEntry = z.infer<typeof itemsIndexEntrySchema>;
export type ItemsIndex = z.infer<typeof itemsIndexSchema>;
export type TopicsIndexEntry = z.infer<typeof topicsIndexEntrySchema>;
export type TopicsIndex = z.infer<typeof topicsIndexSchema>;
export type ProgressEntry = z.infer<typeof progressEntrySchema>;
export type ProgressIndex = z.infer<typeof progressIndexSchema>;
export type ResetTopicInput = z.infer<typeof resetTopicInputSchema>;
export type ResetTopicAnswer = z.infer<typeof resetTopicAnswerSchema>;
