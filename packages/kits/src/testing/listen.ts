import type { ListenSource } from "../types";

/** A sound listen for tests: three chapters, each short enough to be one clip, and no question. */
export function listen(over: Partial<ListenSource> = {}): ListenSource {
  return {
    id: "try-listen",
    version: 1,
    title: "The Observer pattern",
    track: "My track",
    chapters: [
      {
        title: "The subject",
        text: "A subject keeps a list of observers. It tells each one when it changes.",
      },
      {
        title: "The observers",
        text: "An observer reads the new state. Then it reacts to it.",
      },
      {
        title: "An example",
        text: "Think of a news feed. Each reader is told of a new story.",
      },
    ],
    ...over,
  };
}

/** A question of a listen, as the manifest has it: plain text. The key moves with `n`. */
export function question(n: number, over: object = {}) {
  return {
    id: `obs-${String(n)}`,
    prompt: "Who is told?",
    options: ["The observers", "The subject", "Nobody"],
    answer: n % 3,
    why: "The subject notifies every observer.",
    ...over,
  };
}
