import { describe, expect, it } from "vitest";
import { validateDeck } from "../deck/validate";
import { validateListen } from "../listen/validate";
import deck from "./observer-deck";
import listen from "./observer-listen";

describe("the samples are sound", () => {
  it("has no problem in the deck or the listen", () => {
    expect(validateDeck(deck)).toEqual([]);
    expect(validateListen(listen)).toEqual([]);
  });

  it("uses every helper of a deck: 7 slides, with a figure, a table, steps, columns and code, and 2 questions", () => {
    expect(deck.slides).toHaveLength(7);
    const markup = deck.slides
      .map((s) => (s.kind === "content" ? s.html : ""))
      .join("\n");
    for (const part of [
      "pp-env--definition",
      "pp-env--note",
      "pp-env--example",
      "<svg",
      "pp-fig",
      "pp-table",
      "<ol>",
      'class="cols"',
      "<pre><code>",
      "pp-hl",
    ]) {
      expect(markup).toContain(part);
    }
    expect(deck.slides.filter((s) => s.kind === "question")).toHaveLength(2);
  });

  it("has a listen of 3 chapters and 2 questions", () => {
    expect(listen.chapters).toHaveLength(3);
    expect(listen.questions).toHaveLength(2);
  });
});
