import { randomUUID } from "node:crypto";
import {
  feedEntrySchema,
  manifestSchema,
  studyEventSchema,
  type FeedEntry,
  type Manifest,
  type StudyEvent,
} from "@joes-learning-app/schema";

/** The server's time on every sample event. */
export const received = "2026-12-04T09:30:00.123Z";

/**
 * An answer event as the phone sends it: no `received`. It is loose on purpose, so that
 * a test can break any field. Every call makes a new event id and session id.
 */
export function answerInput(
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: randomUUID(),
    type: "answer",
    item: "java-observer-1",
    session: randomUUID(),
    at: "2026-12-04T09:29:41.000Z",
    data: {
      q: "obs-3",
      choice: 0,
      correct: true,
      firstTry: true,
      step: "main",
    },
    ...over,
  };
}

/** The same event as the server stores it, checked against the schema. */
export function answerEvent(over: Record<string, unknown> = {}): StudyEvent {
  return studyEventSchema.parse({ ...answerInput(), received, ...over });
}

/** A deck manifest, checked against the schema. */
export function sampleManifest(over: Record<string, unknown> = {}): Manifest {
  return manifestSchema.parse({
    id: "java-observer-1",
    version: 1,
    title: "The Observer pattern",
    track: "Java design patterns",
    kind: "deck",
    minutes: 10,
    entry: "index.html",
    ...over,
  });
}

/** One feed card, checked against the schema. */
export function sampleEntry(item: string, rank: number): FeedEntry {
  return feedEntrySchema.parse({
    item,
    rank,
    why: `You are due for ${item}.`,
    warmup: [],
  });
}
