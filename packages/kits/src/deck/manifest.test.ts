import { describe, expect, it } from "vitest";
import type { DeckSource, SlideSource } from "../types";
import { deckQuestions } from "./manifest";
import { questionSlide, slide, titleSlide } from "./markup";

function deck(slides: SlideSource[]): DeckSource {
  return { id: "try-deck", version: 1, title: "Try", track: "T", slides };
}

const ask = (id: string, teaches?: string) =>
  questionSlide({
    id,
    heading: `Question ${id}`,
    stem: "Which one?",
    options: ["the cat", "the dog", "the emu"],
    answer: 1,
    why: "Because of the rule.",
    say: "Have a go.",
    ...(teaches === undefined ? {} : { teaches }),
  });

describe("deckQuestions: the slide that teaches a question", () => {
  const slides: SlideSource[] = [
    titleSlide("A deck.", "Welcome."),
    slide("The principle", "<p>Why.</p>", "Why."),
    slide("The rule", "<p>How.</p>", "How."),
    ask("q-1", "The rule"),
    ask("q-2", "The principle"),
    ask("q-3"),
  ];

  it("gives the number of the slide it names, counting the title slide as 1", () => {
    const [first, second] = deckQuestions(deck(slides));
    expect(first?.slide).toBe(3);
    expect(second?.slide).toBe(2);
  });

  it("gives no slide to a question that names none", () => {
    const third = deckQuestions(deck(slides))[2];
    expect(third).toBeDefined();
    expect(third).not.toHaveProperty("slide");
  });

  it("gives no slide when the heading names no teaching slide before it", () => {
    const [q] = deckQuestions(
      deck([titleSlide("A.", "A."), ask("q-1", "Nowhere")]),
    );
    expect(q).not.toHaveProperty("slide");
  });
});
