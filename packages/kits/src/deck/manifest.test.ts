import { describe, expect, it } from "vitest";
import type { CheckQuestionSource, DeckSource, SlideSource } from "../types";
import { deckQuestions, questionPlaces } from "./manifest";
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

describe("deckQuestions: the check questions, which no slide shows", () => {
  const check = (
    id: string,
    teaches: string,
    over: Partial<CheckQuestionSource> = {},
  ): CheckQuestionSource => ({
    id,
    stem: "<p>Which <em>one</em>?</p>",
    options: ["<b>the cat</b>", "the dog", "the emu"],
    answer: 2,
    why: "Because of <code>the rule</code>.",
    teaches,
    ...over,
  });
  const slides: SlideSource[] = [
    titleSlide("A deck.", "Welcome."),
    slide("The principle", "<p>Why.</p>", "Why."),
    ask("q-1", "The principle"),
    slide("The rule", "<p>How.</p>", "How."),
    ask("q-2"),
  ];
  const withCheck = (...list: CheckQuestionSource[]) => ({
    ...deck(slides),
    check: list,
  });

  it("appends them after the slide questions, in their own order", () => {
    const ids = deckQuestions(
      withCheck(check("c-1", "The rule"), check("c-2", "The principle")),
    ).map((q) => q.id);
    expect(ids).toEqual(["q-1", "q-2", "c-1", "c-2"]);
  });

  it("gives each the number of the slide it names: any teaching slide of the deck, the title slide counting as 1", () => {
    const made = deckQuestions(
      withCheck(check("c-1", "The rule"), check("c-2", "The principle")),
    );
    expect(made.map((q) => q.slide)).toEqual([2, undefined, 4, 2]);
  });

  it("gives the same fields as a slide question, as plain text", () => {
    const made = deckQuestions(withCheck(check("c-1", "The rule")));
    expect(made[2]).toEqual({
      id: "c-1",
      prompt: "Which one?",
      options: ["the cat", "the dog", "the emu"],
      answer: 2,
      why: "Because of the rule.",
      slide: 4,
    });
  });

  it("gives no slide when the heading names no teaching slide, or the heading of a question slide", () => {
    const made = deckQuestions(
      withCheck(check("c-1", "Nowhere"), check("c-2", "Question q-1")),
    );
    expect(made[2]).not.toHaveProperty("slide");
    expect(made[3]).not.toHaveProperty("slide");
  });

  it("gives no slide when two teaching slides share the heading, since the link would be a guess", () => {
    const twice = {
      ...deck([...slides, slide("The rule", "<p>Again.</p>", "Again.")]),
      check: [check("c-1", "The rule")],
    };
    expect(deckQuestions(twice).at(-1)).not.toHaveProperty("slide");
  });

  it("adds none, and does not throw, for a check that is missing or not a list", () => {
    expect(deckQuestions(deck(slides)).map((q) => q.id)).toEqual([
      "q-1",
      "q-2",
    ]);
    const odd = {
      ...deck(slides),
      check: "oops",
    } as unknown as DeckSource;
    expect(deckQuestions(odd).map((q) => q.id)).toEqual(["q-1", "q-2"]);
  });
});

describe("questionPlaces: where each manifest question is written", () => {
  it("names the slides of the slide questions, then the check questions from 1", () => {
    const source = {
      ...deck([
        titleSlide("A.", "A."),
        slide("The rule", "<p>How.</p>", "How."),
        ask("q-1"),
        slide("More", "<p>More.</p>", "More."),
        ask("q-2"),
      ]),
      check: [
        {
          id: "c-1",
          stem: "?",
          options: ["a", "b", "c"],
          answer: 0,
          why: "w",
          teaches: "More",
        },
      ],
    };
    expect(questionPlaces(source)).toEqual([
      "slide 3",
      "slide 5",
      "check question 1",
    ]);
    expect(deckQuestions(source)).toHaveLength(3);
  });

  it("has none for a deck with no question", () => {
    expect(questionPlaces(deck([titleSlide("A.", "A.")]))).toEqual([]);
  });
});
