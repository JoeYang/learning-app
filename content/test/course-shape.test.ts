import type { DeckSource } from "@joes-learning-app/kits";
import { questionSlide, slide, titleSlide } from "@joes-learning-app/kits";
import { describe, expect, it } from "vitest";
import { limitsOf, manifestQuestionsOf } from "./course-shape";

const ask = (id: string) =>
  questionSlide({
    id,
    heading: `Question ${id}`,
    stem: `Stem of ${id}`,
    options: ["a", "b", "c"],
    answer: 0,
    why: "Because.",
    say: "Have a go.",
    teaches: "The rule",
  });

const source = (over: Partial<DeckSource> = {}): DeckSource => ({
  id: "try-deck",
  version: 1,
  title: "Try",
  track: "Track",
  slides: [
    titleSlide("A deck.", "Welcome."),
    slide("The rule", "<p>How.</p>", "How."),
    ask("q-1"),
    ask("q-2"),
  ],
  ...over,
});

describe("manifestQuestionsOf: the questions that the manifest of a built deck holds", () => {
  it("is the questions of the slides, in the order of the slides", () => {
    expect(manifestQuestionsOf(source()).map((q) => q.id)).toEqual([
      "q-1",
      "q-2",
    ]);
  });

  it("adds the check questions after them, so a built deck with check questions is not stale", () => {
    const check = [
      {
        id: "c-1",
        stem: "Stem of c-1",
        options: ["a", "b", "c"],
        answer: 1,
        why: "Because.",
        teaches: "The rule",
      },
    ];
    expect(manifestQuestionsOf(source({ check }))).toEqual([
      expect.objectContaining({ id: "q-1", stem: "Stem of q-1" }),
      expect.objectContaining({ id: "q-2", stem: "Stem of q-2" }),
      expect.objectContaining({ id: "c-1", stem: "Stem of c-1" }),
    ]);
  });

  it("is the questions of the slides for an empty check, or none", () => {
    expect(manifestQuestionsOf(source({ check: [] }))).toHaveLength(2);
    expect(
      manifestQuestionsOf(source({ slides: [titleSlide("A.", "A.")] })),
    ).toEqual([]);
  });
});

describe("limitsOf: the screen of a course, and the longest a session of it may be", () => {
  it("is a phone topic of 10 minutes when the course names no screen", () => {
    expect(limitsOf({})).toEqual({ screen: "phone", minutes: 10 });
    expect(limitsOf({ screen: "phone" })).toEqual({
      screen: "phone",
      minutes: 10,
    });
  });

  it("is a desktop topic of 45 minutes when the course names the desktop", () => {
    expect(limitsOf({ screen: "desktop" })).toEqual({
      screen: "desktop",
      minutes: 45,
    });
  });
});
