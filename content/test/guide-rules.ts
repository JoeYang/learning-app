import type { DeckSource } from "@joes-learning-app/kits";
import { describe, expect, it } from "vitest";

/**
 * Phrases of a study guide that speak to its reader about the reader's own work. A guide is
 * private and its decks are public, so no slide, narration or question may carry one.
 */
export const PERSONAL: readonly RegExp[] = [
  /for a living/i,
  /you already (know|run|build|half know)/i,
  /from where you sit/i,
  /you know (the algorithms|from)/i,
  /your (day job|employer|own firm)/i,
];

/** Every phrase of `PERSONAL` in some text, in the order of the text. */
function phrasesIn(text: string): string[] {
  const hits: { at: number; phrase: string }[] = [];
  for (const pattern of PERSONAL) {
    const hit = pattern.exec(text);
    if (hit !== null) hits.push({ at: hit.index, phrase: hit[0] });
  }
  return hits.sort((a, b) => a.at - b.at).map((hit) => hit.phrase);
}

/**
 * Where a deck speaks to the reader about their own work: one line for each phrase, and none
 * when it does not. It reads every string of the deck: slides, narration, questions and the
 * check questions that no slide shows.
 */
export function personalProblems(deck: DeckSource): string[] {
  const problems: string[] = [];
  for (const [i, slide] of deck.slides.entries()) {
    for (const phrase of phrasesIn(JSON.stringify(slide))) {
      problems.push(`${deck.id} slide ${String(i + 1)}: "${phrase}"`);
    }
  }
  for (const phrase of phrasesIn(JSON.stringify(deck.check ?? []))) {
    problems.push(`${deck.id} check questions: "${phrase}"`);
  }
  return problems;
}

/** The tests that every course made from a study guide runs on its decks. */
export function describeGuideRules(decks: readonly DeckSource[]): void {
  describe("the rules of a course made from a study guide", () => {
    it.each(decks.map((deck) => [deck.id, deck] as const))(
      "%s does not speak to the reader about their own work",
      (_id, deck) => {
        expect(personalProblems(deck)).toEqual([]);
      },
    );
  });
}
