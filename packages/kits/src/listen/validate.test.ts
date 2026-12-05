import { SPEECH_MAX_CHARS, SPEECH_VOICES } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { listen, question } from "../testing/listen";
import type { ListenSource } from "../types";
import { validateListen } from "./validate";

const messages = (source: ListenSource) =>
  validateListen(source).map((p) => `${p.where}: ${p.message}`);
const wheres = (source: ListenSource) =>
  validateListen(source).map((p) => p.where);

describe("validateListen", () => {
  it("accepts a sound listen, with or without questions", () => {
    expect(validateListen(listen())).toEqual([]);
    expect(
      validateListen(
        listen({ questions: [question(0), question(1), question(2)] }),
      ),
    ).toEqual([]);
  });

  it("refuses a listen with no chapters", () => {
    expect(messages(listen({ chapters: [] }))).toEqual([
      "listen: the listen has no chapters. Give it at least one, with a title and a text.",
    ]);
  });

  it("refuses a chapter with no title or no text, and names the chapter", () => {
    const source = listen();
    source.chapters[1] = { title: " ", text: "Words." };
    source.chapters[2] = { title: "Three", text: "  " };
    expect(messages(source)).toEqual([
      "chapter 2: the chapter has no title.",
      "chapter 3: no text. Every chapter has a text that the voice reads.",
    ]);
  });

  it("refuses a chapter text with a symbol that a voice reads badly", () => {
    const source = listen();
    source.chapters[0] = { title: "One", text: "It rose 50% & more." };
    expect(messages(source)).toEqual([
      "chapter 1: the text has % &, which a voice reads badly. Write them as words.",
    ]);
  });

  it("accepts a chapter text that is longer than the cap, because it is cut into pieces", () => {
    const long = Array.from(
      { length: 300 },
      () => "This is a sentence of some length.",
    ).join(" ");
    expect(long.length).toBeGreaterThan(SPEECH_MAX_CHARS);
    expect(
      validateListen(listen({ chapters: [{ title: "Long", text: long }] })),
    ).toEqual([]);
  });

  it("refuses a single word over the cap, which cannot be cut", () => {
    const word = "a".repeat(SPEECH_MAX_CHARS + 1);
    expect(
      messages(
        listen({ chapters: [{ title: "One", text: `Hello ${word} there.` }] }),
      ),
    ).toEqual([
      `chapter 1: a word of ${String(SPEECH_MAX_CHARS + 1)} characters is longer than the 3000 that the voice takes, and it cannot be cut. Check the text.`,
    ]);
  });

  it("applies the question rules, and names the question", () => {
    const found = validateListen(
      listen({
        questions: [
          question(0),
          question(1, { options: ["a", "b"] }),
          question(2, { why: "" }),
        ],
      }),
    );
    expect(found.map((p) => p.where)).toEqual(["question 2", "question 3"]);
  });

  it("looks for a pattern in the key from 3 questions", () => {
    const same = [0, 1, 2].map((n) =>
      question(n, { answer: 1, options: ["aaaaaa", "bbbbbb", "cccccc"] }),
    );
    expect(wheres(listen({ questions: same }))).toEqual(["questions"]);
  });

  it.each(["Bob", "olivia"])("refuses the voice %j", (voice) => {
    expect(messages(listen({ voice }))).toEqual([
      `listen: the voice ${JSON.stringify(voice)} is not one of ${SPEECH_VOICES.join(", ")}.`,
    ]);
  });

  it("takes the voices of the engine: edge-tts voices pass, Polly voices do not", () => {
    expect(
      validateListen(
        listen({ engine: "edge-tts", voice: "en-GB-ThomasNeural" }),
      ),
    ).toEqual([]);
    expect(messages(listen({ engine: "edge-tts", voice: "Olivia" }))).toEqual([
      'listen: the voice "Olivia" is not one of en-GB-RyanNeural, en-GB-ThomasNeural, the voices of the edge-tts engine.',
    ]);
    expect(messages(listen({ voice: "en-GB-RyanNeural" }))).toEqual([
      `listen: the voice "en-GB-RyanNeural" is not one of ${SPEECH_VOICES.join(", ")}.`,
    ]);
  });

  it.each([
    ["an id that is not a slug", { id: "Try Listen" }, "id"],
    ["a title that is blank", { title: "" }, "title"],
    ["a track that is too long", { track: "t".repeat(61) }, "track"],
    ["a version of 0", { version: 0 }, "version"],
  ])("refuses %s, before anything is spoken", (_name, over, field) => {
    const found = validateListen(listen(over));
    expect(found).toHaveLength(1);
    expect(found[0]?.where).toBe("listen");
    expect(found[0]?.message.startsWith(`${field}:`)).toBe(true);
  });

  it("refuses a chapter title that is too long for the manifest, and names the chapter", () => {
    const source = listen();
    source.chapters[2] = { title: "t".repeat(121), text: "Words." };
    const found = validateListen(source);
    expect(found).toHaveLength(1);
    expect(found[0]?.where).toBe("chapter 3");
    expect(found[0]?.message).toMatch(/title is too long/);
  });

  it("refuses more than 100 chapters", () => {
    const many = Array.from({ length: 101 }, (_, i) => ({
      title: `Part ${String(i)}`,
      text: "Words.",
    }));
    expect(messages(listen({ chapters: many }))[0]).toMatch(
      /^listen: a listen has too many chapters/,
    );
  });

  it("refuses a question that is too long for the manifest, and names it", () => {
    const found = validateListen(
      listen({ questions: [question(0, { prompt: "w".repeat(501) })] }),
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.where).toBe("question 1");
    expect(found[0]?.message).toMatch(/prompt is too long/);
  });

  it("does not crash on a source that is not made of the right parts", () => {
    const broken = {
      id: 1,
      chapters: [null, 5, { title: 3, text: {} }],
      questions: "no",
    } as unknown as ListenSource;
    expect(() => validateListen(broken)).not.toThrow();
    expect(validateListen(broken).length).toBeGreaterThan(0);
  });
});
