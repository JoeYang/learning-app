import type { Question } from "@joes-learning-app/schema";
import type { DeckSource } from "../types";
import { asRecord, list, text } from "../lenient";
import { visibleText } from "./markup";

/** The file name of the entry of a deck. */
export const DECK_ENTRY = "index.html";

/**
 * The questions of a deck as the manifest has them, in the order of the slides: plain text, with
 * the id, the key and the reason. A slide that asks no question adds none.
 */
export function deckQuestions(source: DeckSource): Question[] {
  const out: Question[] = [];
  for (const raw of list(source.slides)) {
    const slide = asRecord(raw);
    if (slide.kind !== "question") continue;
    const q = asRecord(slide.question);
    out.push({
      id: q.id as string,
      prompt: visibleText(text(q.stem)),
      options: list(q.options).map((option) => visibleText(text(option))),
      answer: q.answer as number,
      why: visibleText(text(q.why)),
    });
  }
  return out;
}

/**
 * The manifest of a deck, before the schema has looked at it. `minutes` is a number that the
 * caller makes from the clips. The checker reads this as the one truth of the item.
 */
export function deckManifest(
  source: DeckSource,
  minutes: number,
): Record<string, unknown> {
  const questions = deckQuestions(source);
  return {
    id: source.id,
    version: source.version,
    title: source.title,
    track: source.track,
    kind: "deck",
    minutes,
    entry: DECK_ENTRY,
    ...(questions.length > 0 ? { questions } : {}),
  };
}
