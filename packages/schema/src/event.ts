import { z } from "zod";
import {
  answerFields,
  atMostOf,
  atMostOfError,
  progressFields,
} from "./bridge";
import { slugId, utcTimestamp, uuid } from "./common";

export const ANSWER_STEPS = ["warmup", "main", "check"] as const;
export const RATINGS = ["too-easy", "about-right", "too-hard"] as const;

/** What each type of event carries in `data`. */
const progressData = z
  .strictObject(progressFields)
  .refine(atMostOf, atMostOfError);
const answerData = z.strictObject({
  ...answerFields,
  step: z.enum(ANSWER_STEPS),
});
const doneData = z.strictObject({});
const ratingData = z.strictObject({ rating: z.enum(RATINGS) });
const resetData = z.strictObject({});

/** The fields the phone sets. `at` is the phone's time when the thing happened. */
const fields = { id: uuid, item: slugId, session: uuid, at: utcTimestamp };

/** The same event twice: as the phone sends it, and as the server stores it with `received`. */
function eventOf<T extends string, D extends z.ZodType>(type: T, data: D) {
  const shape = { ...fields, type: z.literal(type), data };
  return {
    sent: z.strictObject(shape),
    stored: z.strictObject({ ...shape, received: utcTimestamp }),
  };
}

const progress = eventOf("progress", progressData);
const answer = eventOf("answer", answerData);
const done = eventOf("done", doneData);
const rating = eventOf("rating", ratingData);
/** The server writes a reset when the person discards a topic: one per item, so the item's progress starts again. */
const reset = eventOf("reset", resetData);

/**
 * An event as a phone sends it. It has no `received`: only the server sets that. It has no
 * `reset` either (only `reset.stored` is used), so an outbox can never send one.
 */
export const studyEventInputSchema = z.discriminatedUnion("type", [
  progress.sent,
  answer.sent,
  done.sent,
  rating.sent,
]);

/** An event as the server stores it: the input plus `received`, the server's time. */
export const studyEventSchema = z.discriminatedUnion("type", [
  progress.stored,
  answer.stored,
  done.stored,
  rating.stored,
  reset.stored,
]);

export type StudyEventInput = z.infer<typeof studyEventInputSchema>;
export type StudyEvent = z.infer<typeof studyEventSchema>;
