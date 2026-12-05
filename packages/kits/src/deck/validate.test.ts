import { SPEECH_MAX_CHARS } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import type { DeckSource, QuestionSlideSource, SlideSource } from "../types";
import { questionSlide, slide, table, titleSlide } from "./markup";
import { MAX_WORDS, validateDeck } from "./validate";

/** A question slide with options of one length, so that only what a test changes can be a fault. */
function ask(
  n: number,
  over: Partial<Parameters<typeof questionSlide>[0]> = {},
): QuestionSlideSource {
  return questionSlide({
    id: `obs-${String(n)}`,
    heading: `Question ${String(n)}`,
    stem: "Which one is the claim?",
    options: ["the cat", "the dog", "the emu"],
    answer: n % 3,
    why: "Because of the rule.",
    say: "Have a go at this one.",
    ...over,
  });
}

function deck(
  slides: SlideSource[],
  over: Partial<DeckSource> = {},
): DeckSource {
  return {
    id: "try-deck",
    version: 1,
    title: "Try the deck",
    track: "My track",
    slides,
    ...over,
  };
}

const sound = (): SlideSource[] => [
  titleSlide("A short deck.", "Welcome to the deck."),
  slide("An idea", "<p>Some words.</p>", "Here is an idea."),
  ask(1),
  ask(2),
  ask(3),
];

const messages = (source: DeckSource) =>
  validateDeck(source).map((p) => `${p.where}: ${p.message}`);
const wheres = (source: DeckSource) => validateDeck(source).map((p) => p.where);

/** `n` words, as markup. */
const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");

describe("validateDeck: a sound deck", () => {
  it("has no problem", () => {
    expect(validateDeck(deck(sound()))).toEqual([]);
  });

  it("has no problem with one slide, or with no question", () => {
    expect(validateDeck(deck([titleSlide("x", "Hello.")]))).toEqual([]);
  });

  it("does not change the source", () => {
    const source = deck(sound());
    const before = JSON.stringify(source);
    validateDeck(source);
    expect(JSON.stringify(source)).toBe(before);
  });
});

describe("validateDeck: slides and narration", () => {
  it("refuses a deck with no slides", () => {
    expect(messages(deck([]))).toEqual([
      "deck: the deck has no slides. Add a title slide and some slides.",
    ]);
  });

  it.each([
    ["an empty text", ""],
    ["spaces and a new line", "  \n "],
  ])("refuses %s as narration, and names the slide", (_name, say) => {
    const slides = sound();
    slides[1] = slide("An idea", "<p>Some words.</p>", say);
    expect(messages(deck(slides))).toEqual([
      "slide 2: no narration. Every slide has a text that the voice reads.",
    ]);
  });

  it("refuses narration that is missing", () => {
    const slides = sound();
    slides[2] = { ...ask(1), say: undefined } as unknown as SlideSource;
    expect(wheres(deck(slides))).toEqual(["slide 3"]);
  });

  it("accepts narration of exactly the cap, and refuses one character more", () => {
    const at = (n: number) => {
      const slides = sound();
      slides[1] = slide("An idea", "<p>Words.</p>", "a".repeat(n));
      return slides;
    };
    expect(validateDeck(deck(at(SPEECH_MAX_CHARS)))).toEqual([]);
    expect(messages(deck(at(SPEECH_MAX_CHARS + 1)))).toEqual([
      `slide 2: the narration is ${String(SPEECH_MAX_CHARS + 1)} characters, and the voice takes at most ${String(SPEECH_MAX_CHARS)}. Shorten it.`,
    ]);
  });

  it.each([
    ["a percent sign", "It was 50% of them.", "%"],
    ["an at sign", "Write to me@home.", "@"],
    ["a less-than sign", "If a < b then c.", "<"],
    ["an ampersand", "Salt & pepper.", "&"],
    ["an emoji", "Well done 🎉 today.", "🎉"],
    ["a slash", "He and/or she.", "/"],
    ["an equals sign", "One plus one = two.", "="],
    ["a star", "A *key* idea.", "*"],
  ])("refuses narration with %s", (_name, say, symbol) => {
    const slides = sound();
    slides[1] = slide("An idea", "<p>Words.</p>", say);
    expect(messages(deck(slides))).toEqual([
      `slide 2: the narration has ${symbol}, which a voice reads badly. Write them as words.`,
    ]);
  });

  it("lists each odd symbol once, and says when there are more", () => {
    const slides = sound();
    slides[1] = slide("An idea", "<p>x</p>", "50% 50% @ # $ ^ * = + / ~ |");
    const [problem] = validateDeck(deck(slides));
    expect(problem?.message).toMatch(/has % @ # \$ \^ \* = \+ and more,/);
  });

  it("accepts every mark that is allowed, digits, accented letters and new lines", () => {
    const slides = sound();
    slides[1] = slide(
      "An idea",
      "<p>Words.</p>",
      "Lesson 12, part 3: it's (really) well-known; what? Yes! “Quoted” 'no' – and — fine.\nCiao, è una città. Ça va?",
    );
    expect(validateDeck(deck(slides))).toEqual([]);
  });

  it("refuses a slide that has a kind that does not exist", () => {
    const slides = sound();
    slides[1] = { kind: "poster", say: "Hi." } as unknown as SlideSource;
    expect(messages(deck(slides))[0]).toMatch(
      /^slide 2: the slide kind "poster" is not title, content or question/,
    );
  });

  it("reports every fault of every slide, in the order of the slides", () => {
    const slides = sound();
    slides[0] = titleSlide("x", "");
    slides[1] = slide("An idea", "<p>x</p>", "50%");
    expect(wheres(deck(slides))).toEqual(["slide 1", "slide 2"]);
  });
});

describe("validateDeck: the words on a slide", () => {
  const withBody = (html: string) => {
    const slides = sound();
    slides[1] = slide("An idea", html, "Here is an idea.");
    return deck(slides);
  };

  it(`accepts ${String(MAX_WORDS)} visible words and refuses one more`, () => {
    // the heading, An idea, is two words of the slide, so the body holds the rest
    expect(validateDeck(withBody(`<p>${words(MAX_WORDS - 2)}</p>`))).toEqual(
      [],
    );
    expect(messages(withBody(`<p>${words(MAX_WORDS - 1)}</p>`))).toEqual([
      "slide 2: 91 words on the slide, and the most is 90. The voice can carry the rest: move words into the narration.",
    ]);
  });

  it("does not count tags or a drawing", () => {
    const svg = `<svg viewBox="0 0 1 1"><text>${words(200)}</text></svg>`;
    expect(validateDeck(withBody(`<p>${words(10)}</p>${svg}`))).toEqual([]);
    expect(
      validateDeck(withBody(`<p><b>${words(10)}</b></p>`.repeat(5))),
    ).toEqual([]);
  });

  it("counts the cells of a table as words", () => {
    const cells = Array.from({ length: 50 }, () => ["one", "two"]);
    expect(
      messages(withBody(table(1, "A table.", ["A", "B"], cells)))[0],
    ).toMatch(/^slide 2: 10\d words on the slide/);
  });

  it("counts the abstract of the title slide", () => {
    const slides = sound();
    slides[0] = titleSlide(words(91), "Welcome.");
    expect(wheres(deck(slides))).toEqual(["slide 1"]);
  });

  it("counts the stem and the options of a question, and the figure", () => {
    const slides = sound();
    slides[2] = ask(1, {
      stem: words(40),
      figure: `<p>${words(30)}</p>`,
      options: [words(15), words(5) + "!", words(6) + "?"],
    });
    expect(wheres(deck(slides))).toEqual(["slide 3"]);
  });

  it("does not count the why of a question, which shows only after the answer", () => {
    const slides = sound();
    slides[2] = ask(1, { why: words(95) });
    expect(validateDeck(deck(slides))).toEqual([]);
  });
});
