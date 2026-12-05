import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (name: string) =>
  readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

describe("deck.css", () => {
  const css = read("deck.css");

  it("has no import and no address, so that the deck stays one file", () => {
    expect(css).not.toMatch(/@import|url\(|https?:|\/\/[a-z]/i);
  });

  it("takes its colours from the Preprint tokens, not from its own values", () => {
    const colours = css.match(/#[0-9a-f]{3,8}\b/gi) ?? [];
    // the only plain colour is the white of a printed page
    expect(colours.every((c) => c.toLowerCase() === "#fff")).toBe(true);
  });

  it("can be read as the text of a style element", () => {
    expect(css.toLowerCase()).not.toContain("</style");
  });
});
