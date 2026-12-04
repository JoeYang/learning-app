import type { Manifest } from "@joes-learning-app/schema";

/** Manifests for the tests. Each is valid, so that `manifestSchema` accepts it. */

const questions = [
  {
    id: "obs-3",
    prompt: "Who is told when the subject changes?",
    options: ["The observers", "The subject"],
    answer: 0,
    why: "The subject notifies every observer it holds.",
  },
  {
    id: "obs-4",
    prompt: "Who holds the list of observers?",
    options: ["The subject", "Each observer"],
    answer: 0,
    why: "The subject keeps the list, so that it can tell them all.",
  },
];

interface Fields {
  readonly id?: string;
  readonly version?: number;
  readonly title?: string;
  readonly track?: string;
}

/** A quiz: questions and no entry file. */
export function quizManifest(fields: Fields = {}): Manifest {
  return {
    id: fields.id ?? "java-observer-1",
    version: fields.version ?? 1,
    title: fields.title ?? "The Observer pattern, part 1",
    track: fields.track ?? "Java design patterns",
    kind: "quiz",
    minutes: 5,
    questions,
  };
}

/** A deck: an entry file of HTML, and the same questions. */
export function deckManifest(fields: Fields = {}): Manifest {
  return {
    id: fields.id ?? "java-observer-deck",
    version: fields.version ?? 1,
    title: fields.title ?? "The Observer pattern, as slides",
    track: fields.track ?? "Java design patterns",
    kind: "deck",
    minutes: 8,
    entry: "deck.html",
    questions,
  };
}
