import { randomUUID } from "node:crypto";
import {
  feedEntrySchema,
  manifestSchema,
  studyEventSchema,
  topicSchema,
  type FeedEntry,
  type Manifest,
  type StudyEvent,
  type Topic,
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

/**
 * A `done` event as the server stores it, checked against the schema: the end of an item. Every
 * call makes a new event id and session id.
 */
export function doneEvent(over: Record<string, unknown> = {}): StudyEvent {
  return studyEventSchema.parse({
    ...answerInput(),
    type: "done",
    data: {},
    received,
    ...over,
  });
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

/** A quiz manifest: it has questions and no entry file. */
export function sampleQuiz(over: Record<string, unknown> = {}): Manifest {
  return manifestSchema.parse({
    id: "java-quiz-1",
    version: 1,
    title: "A quiz on patterns",
    track: "Java design patterns",
    kind: "quiz",
    minutes: 5,
    questions: [
      {
        id: "q-1",
        prompt: "Which pattern notifies its observers?",
        options: ["Observer", "Singleton"],
        answer: 0,
        why: "It is the one that publishes to subscribers.",
      },
    ],
    ...over,
  });
}

/** A listen manifest: its entry file is audio. */
export function sampleListen(over: Record<string, unknown> = {}): Manifest {
  return manifestSchema.parse({
    id: "italian-listen-1",
    version: 1,
    title: "Al ristorante",
    track: "Italian",
    kind: "listen",
    minutes: 8,
    entry: "talk.mp3",
    ...over,
  });
}

/** A phone topic of two phases, checked against the schema. */
export function sampleTopic(over: Record<string, unknown> = {}): Topic {
  return topicSchema.parse({
    id: "java-patterns",
    version: 1,
    title: "Java design patterns",
    summary: "The patterns that show up in most Java code, one at a time.",
    screen: "phone",
    phases: [
      { title: "Behaviour", items: ["java-observer-1"] },
      { title: "A check", items: ["java-quiz-1"] },
    ],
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
