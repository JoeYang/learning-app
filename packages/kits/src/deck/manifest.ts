import type { Question } from "@joes-learning-app/schema";
import type { DeckSource } from "../types";
import { asRecord, list, text } from "../lenient";
import { visibleText } from "./markup";

/** The file name of the entry of a deck. */
export const DECK_ENTRY = "index.html";

/**
 * The questions of a deck as the manifest has them: plain text, with the id, the key and the
 * reason. The questions of the slides come first, in the order of the slides (a slide that asks
 * no question adds none), and the check questions of the source follow, in their own order. A
 * check question comes after every slide, so any teaching slide of the deck can teach it.
 */
export function deckQuestions(source: DeckSource): Question[] {
  const out: Question[] = [];
  const slides = list(source.slides);
  slides.forEach((raw, index) => {
    const slide = asRecord(raw);
    if (slide.kind !== "question") return;
    const q = asRecord(slide.question);
    const teacher =
      q.teaches === undefined
        ? []
        : teachingSlides(slides, index, text(q.teaches));
    out.push(manifestQuestion(q, teacher));
  });
  for (const raw of list(source.check)) {
    const q = asRecord(raw);
    out.push(
      manifestQuestion(
        q,
        teachingSlides(slides, slides.length, text(q.teaches)),
      ),
    );
  }
  return out;
}

/** One question of the manifest from a question of the source, and the slides that teach it. */
function manifestQuestion(
  q: Record<string, unknown>,
  teacher: readonly number[],
): Question {
  return {
    id: q.id as string,
    prompt: visibleText(text(q.stem)),
    options: list(q.options).map((option) => visibleText(text(option))),
    answer: q.answer as number,
    why: visibleText(text(q.why)),
    ...(teacher.length === 1 ? { slide: teacher[0] } : {}),
  };
}

/** The place of check question `index` (from 0) in a problem message: `check question 1`. */
export function checkPlace(index: number): string {
  return `check question ${String(index + 1)}`;
}

/**
 * Where each question of `deckQuestions` is written, in the same order: `slide 3` for a question
 * on a slide, `check question 1` for a check question. A problem of the manifest that is about
 * its question number `i` is about `questionPlaces(source)[i]`.
 */
export function questionPlaces(source: DeckSource): string[] {
  const slides = list(source.slides).flatMap((raw, index) =>
    asRecord(raw).kind === "question" ? [`slide ${String(index + 1)}`] : [],
  );
  return [...slides, ...list(source.check).map((_q, i) => checkPlace(i))];
}

/**
 * The numbers, from 1 with the title slide, of the teaching slides before slide `before` (an
 * index from 0) whose heading is `heading`. A question that names its teacher must match exactly
 * one; `validateDeck` refuses none or several, and the manifest then gives no `slide`. A check
 * question comes after every slide, so it asks with `before` set to the number of slides.
 */
export function teachingSlides(
  slides: readonly unknown[],
  before: number,
  heading: string,
): number[] {
  const out: number[] = [];
  slides.slice(0, before).forEach((raw, index) => {
    const slide = asRecord(raw);
    if (slide.kind === "content" && text(slide.heading) === heading) {
      out.push(index + 1);
    }
  });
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
