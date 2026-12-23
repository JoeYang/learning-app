import { describe, expect, it } from "vitest";
import { validateDeck } from "../deck/validate";
import { mp3Info } from "../narration/mp3";
import { clipsFor, smallDeck } from "./deck";

describe("smallDeck", () => {
  it("is a sound deck", () => {
    expect(validateDeck(smallDeck())).toEqual([]);
  });

  it("has every kind of slide, and the three ways to place a figure", () => {
    const deck = smallDeck();
    expect(deck.slides.map((s) => s.kind)).toEqual([
      "title",
      "content",
      "question",
      "content",
      "question",
      "content",
      "question",
    ]);
    const beside = deck.slides.flatMap((s) =>
      s.kind === "question" ? [s.question.beside] : [],
    );
    expect(beside).toEqual([true, "wide", false]);
  });

  it("can be changed in what a test needs", () => {
    expect(smallDeck({ title: "Other" }).title).toBe("Other");
  });
});

describe("clipsFor", () => {
  it("gives each slide but a question a clip of silent sound, each longer than the one before", () => {
    const deck = smallDeck();
    const clips = clipsFor(deck);
    expect(clips).toHaveLength(deck.slides.length);
    let before = 0;
    clips.forEach((clip, i) => {
      if (deck.slides[i]?.kind === "question") {
        expect(clip).toBeNull();
        return;
      }
      expect(clip).not.toBeNull();
      if (clip === null) return;
      expect(clip.seconds).toBeCloseTo(mp3Info(clip.bytes).seconds, 9);
      expect(clip.seconds).toBeGreaterThan(before);
      before = clip.seconds;
    });
  });

  it("can make every clip longer", () => {
    const deck = smallDeck();
    expect(clipsFor(deck, 60)[0]?.seconds).toBeGreaterThan(60);
  });

  it("has question slides with no say, as a deck is written now", () => {
    const questions = smallDeck().slides.filter((s) => s.kind === "question");
    expect(questions).toHaveLength(3);
    for (const q of questions) expect(q.say).toBeUndefined();
  });
});
