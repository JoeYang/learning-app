import type { DeckSource, SlideSource } from "@joes-learning-app/kits";
import { describe, expect, it } from "vitest";
import { personalProblems } from "./guide-rules";

const content = (html: string, say = "Spoken."): SlideSource => ({
  kind: "content",
  heading: "A heading",
  html,
  say,
});

const question = (why: string): SlideSource => ({
  kind: "question",
  heading: "Q1",
  figure: "",
  question: {
    id: "q1",
    stem: "Which one?",
    options: ["This", "That"],
    answer: 0,
    why,
    layout: "stacked",
    beside: false,
  },
});

const deck = (...slides: SlideSource[]): DeckSource => ({
  id: "a-deck",
  version: 1,
  title: "A deck",
  track: "A track",
  slides: [
    { kind: "title", abstract: "An abstract.", say: "Hello." },
    ...slides,
  ],
});

describe("personalProblems", () => {
  it("finds nothing in a deck that only teaches", () => {
    const d = deck(
      content("<p>Cost grows with size.</p>"),
      question("It does."),
    );
    expect(personalProblems(d)).toEqual([]);
  });

  it("finds a phrase on a slide, and names the slide and the phrase", () => {
    const d = deck(content("<p>You build those for a living.</p>"));
    expect(personalProblems(d)).toEqual(['a-deck slide 2: "for a living"']);
  });

  it("finds a phrase in the narration, in any case", () => {
    const d = deck(content("<p>Fine.</p>", "You Already Know the algorithms."));
    expect(personalProblems(d)).toEqual(['a-deck slide 2: "You Already Know"']);
  });

  it("finds a phrase in the why of a question", () => {
    const d = deck(
      content("<p>Fine.</p>"),
      question("From where you sit, yes."),
    );
    expect(personalProblems(d)).toEqual([
      'a-deck slide 3: "From where you sit"',
    ]);
  });

  it("gives one line for each phrase of a slide", () => {
    const d = deck(
      content("<p>Infrastructure you already run.</p>", "In your day job."),
    );
    expect(personalProblems(d)).toEqual([
      'a-deck slide 2: "you already run"',
      'a-deck slide 2: "your day job"',
    ]);
  });

  it("finds a phrase in a check question, which no slide shows", () => {
    const d: DeckSource = {
      ...deck(content("<p>Fine.</p>")),
      check: [
        {
          id: "c1",
          stem: "The problem you know from work?",
          options: ["Yes", "No"],
          answer: 0,
          why: "Because.",
          teaches: "A heading",
        },
      ],
    };
    expect(personalProblems(d)).toEqual([
      'a-deck check questions: "you know from"',
    ]);
  });

  it("lets a deck say what the learner already holds or already did", () => {
    const d = deck(content("<p>A share you already own.</p>", "As you know."));
    expect(personalProblems(d)).toEqual([]);
  });
});
