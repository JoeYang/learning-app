import { SPEECH_MAX_CHARS, SPEECH_VOICES } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { narrationProblems, voiceProblems } from "./rules";

describe("narrationProblems", () => {
  it("accepts a plain sentence", () => {
    expect(narrationProblems("The subject keeps a list.", "slide 1")).toEqual(
      [],
    );
  });

  it.each([undefined, null, 5, "", "  \n\t"])(
    "refuses %j as no narration, and names the place",
    (say) => {
      const [problem] = narrationProblems(say, "slide 4");
      expect(problem?.where).toBe("slide 4");
      expect(problem?.message).toBe(
        "no narration. Every slide has a text that the voice reads.",
      );
    },
  );

  it("names what the text is for", () => {
    expect(narrationProblems("", "chapter 2", "text")[0]?.message).toBe(
      "no text. Every chapter has a text that the voice reads.",
    );
  });

  it("accepts the cap and refuses one character more", () => {
    expect(narrationProblems("a".repeat(SPEECH_MAX_CHARS), "slide 1")).toEqual(
      [],
    );
    expect(
      narrationProblems("a".repeat(SPEECH_MAX_CHARS + 1), "slide 1")[0]
        ?.message,
    ).toMatch(/is 3001 characters, and the voice takes at most 3000/);
  });

  it.each([
    "%",
    "@",
    "#",
    "$",
    "^",
    "&",
    "*",
    "=",
    "+",
    "/",
    "\\",
    "<",
    ">",
    "[",
    "]",
    "{",
    "}",
    "|",
    "~",
    "_",
    "`",
    "🎉",
    "©",
  ])("refuses the symbol %s", (symbol) => {
    const [problem] = narrationProblems(`Say ${symbol} now.`, "slide 1");
    expect(problem?.message).toContain(`has ${symbol},`);
  });

  it("accepts the marks that are allowed, numbers and letters of other languages", () => {
    const say =
      'It\'s ’quoted’ “fine”, (really); 12:30 — well-known – yes? No! "Ok".\nCiao, è una città. Ça va? Señor Müller. 日本語 text.';
    expect(narrationProblems(say, "slide 1")).toEqual([]);
  });

  it("lists a symbol once, in the order it first appears", () => {
    expect(narrationProblems("a % b @ c % d @", "slide 1")[0]?.message).toBe(
      "the narration has % @, which a voice reads badly. Write them as words.",
    );
  });

  it("reports both a text that is too long and a symbol", () => {
    const say = `${"a".repeat(SPEECH_MAX_CHARS)} %`;
    expect(narrationProblems(say, "slide 1")).toHaveLength(2);
  });
});

describe("voiceProblems", () => {
  it("accepts no voice, and each voice of the list", () => {
    expect(voiceProblems(undefined)).toEqual([]);
    for (const voice of SPEECH_VOICES) expect(voiceProblems(voice)).toEqual([]);
  });

  it.each(["Bob", "olivia", "", 5, null])("refuses the voice %j", (voice) => {
    const [problem] = voiceProblems(voice, "listen");
    expect(problem?.where).toBe("listen");
    expect(problem?.message).toContain(SPEECH_VOICES.join(", "));
  });

  it("names the deck by default", () => {
    expect(voiceProblems("Bob")[0]?.where).toBe("deck");
  });
});
