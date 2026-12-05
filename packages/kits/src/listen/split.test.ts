import { SPEECH_MAX_CHARS } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { splitText } from "./split";

describe("splitText", () => {
  it("keeps a text that fits as one piece", () => {
    expect(splitText("One. Two. Three.")).toEqual(["One. Two. Three."]);
  });

  it("packs sentences into pieces of at most the cap", () => {
    expect(splitText("Aaa. Bbb. Ccc.", 9)).toEqual(["Aaa. Bbb.", "Ccc."]);
    expect(splitText("Aaa. Bbb. Ccc. Ddd.", 9)).toEqual([
      "Aaa. Bbb.",
      "Ccc. Ddd.",
    ]);
  });

  it("allows a piece of exactly the cap, and cuts one character over", () => {
    expect(splitText("Aaa. Bbb.", 9)).toEqual(["Aaa. Bbb."]);
    expect(splitText("Aaa. Bbb.", 8)).toEqual(["Aaa.", "Bbb."]);
  });

  it("cuts at ! and ? and after a closing quote or bracket", () => {
    expect(splitText("He asked “why?” Then (he said so.) Done!", 20)).toEqual([
      "He asked “why?”",
      "Then (he said so.)",
      "Done!",
    ]);
  });

  it("cuts a sentence that is longer than the cap at word breaks", () => {
    expect(splitText("aaa bbb ccc ddd eee fff", 11)).toEqual([
      "aaa bbb ccc",
      "ddd eee fff",
    ]);
  });

  it("flushes what came before a long sentence, so that sentences stay in order", () => {
    expect(splitText("Hi. aaa bbb ccc ddd eee. End.", 11)).toEqual([
      "Hi.",
      "aaa bbb ccc",
      "ddd eee.",
      "End.",
    ]);
  });

  it("keeps a single word that is over the cap whole", () => {
    expect(splitText("a bbbbbbbbbbbbbbb c", 5)).toEqual([
      "a",
      "bbbbbbbbbbbbbbb",
      "c",
    ]);
  });

  it("makes no piece of white space, and trims the text", () => {
    expect(splitText("  One.\n\n  Two.  ")).toEqual(["One. Two."]);
    expect(splitText("   ")).toEqual([]);
    expect(splitText("")).toEqual([]);
  });

  it("makes the same pieces from the same text, so that a rebuild finds them in the cache", () => {
    const long = Array.from(
      { length: 400 },
      (_, i) => `Sentence number ${String(i)} says something.`,
    ).join(" ");
    expect(splitText(long)).toEqual(splitText(long));
    expect(splitText(long).every((p) => p.length <= SPEECH_MAX_CHARS)).toBe(
      true,
    );
    expect(splitText(long).join(" ")).toBe(long);
  });
});
