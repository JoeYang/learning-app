import { SPEECH_MAX_CHARS } from "@joes-learning-app/schema";

/**
 * Cuts a text into pieces that the speech route takes, each at most `max` characters. It cuts
 * at the ends of sentences (`.`, `!` or `?`, with any closing quote or bracket), and packs as
 * many sentences into a piece as fit. A sentence that is longer than `max` is cut at word
 * breaks. A single word that is longer than `max` stays whole, as a piece that is too long;
 * `validateListen` reports it. The cut depends only on the text, so a rebuild finds its clips
 * in the cache.
 */
export function splitText(input: string, max = SPEECH_MAX_CHARS): string[] {
  const pieces: string[] = [];
  let current = "";
  const flush = () => {
    if (current !== "") pieces.push(current);
    current = "";
  };
  for (const sentence of input.trim().split(/(?<=[.!?]["'”’)]*)\s+/)) {
    if (sentence === "") continue;
    if (sentence.length > max) {
      flush();
      pieces.push(...splitWords(sentence, max));
    } else if (current === "") {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= max) {
      current += ` ${sentence}`;
    } else {
      flush();
      current = sentence;
    }
  }
  flush();
  return pieces;
}

/** A sentence cut at word breaks into pieces of at most `max` characters. */
function splitWords(sentence: string, max: number): string[] {
  const pieces: string[] = [];
  let current = "";
  for (const word of sentence.split(/\s+/)) {
    if (current === "") {
      current = word;
    } else if (current.length + 1 + word.length <= max) {
      current += ` ${word}`;
    } else {
      pieces.push(current);
      current = word;
    }
  }
  if (current !== "") pieces.push(current);
  return pieces;
}
