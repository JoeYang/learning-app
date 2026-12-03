import { LIMITS } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { checkManifest } from "./manifest-check";

const question = {
  id: "obs-3",
  prompt: "Who is told when the subject changes?",
  options: ["The observers", "The subject"],
  answer: 0,
  why: "The subject notifies every observer it holds.",
};
const deck = {
  id: "java-observer-1",
  version: 1,
  title: "The Observer pattern, part 1",
  track: "Java design patterns",
  kind: "deck",
  minutes: 10,
  entry: "index.html",
  questions: [question],
};

/** The messages for one manifest, each with its check name in front. */
function problems(manifest: unknown): string[] {
  const result = checkManifest(manifest);
  expect(result.manifest).toBeUndefined();
  return result.problems.map((p) => `${p.check}: ${p.message}`);
}

describe("a valid manifest", () => {
  it.each([
    ["deck", deck],
    ["html", { ...deck, kind: "html" }],
    ["listen", { ...deck, kind: "listen", entry: "talk.mp3" }],
    ["quiz", { ...deck, kind: "quiz", entry: undefined }],
    ["deck without questions", { ...deck, questions: undefined }],
  ])("passes: %s", (_name, manifest) => {
    const result = checkManifest(JSON.parse(JSON.stringify(manifest)));
    expect(result.problems).toEqual([]);
    expect(result.manifest?.id).toBe("java-observer-1");
  });
});

describe("a manifest that the schema refuses", () => {
  it.each([
    [
      "an array",
      [1],
      "manifest.json: (whole file): Invalid input: expected object, received array",
    ],
    [
      "null",
      null,
      "manifest.json: (whole file): Invalid input: expected object, received null",
    ],
    [
      "a missing field",
      { ...deck, title: undefined },
      "manifest.json: title: Invalid input: expected string, received undefined",
    ],
    [
      "a wrong kind",
      { ...deck, kind: "video" },
      "manifest.json: kind: Invalid discriminator value. Expected 'deck' | 'html' | 'listen' | 'quiz'",
    ],
    [
      "no kind",
      { ...deck, kind: undefined },
      "manifest.json: kind: Invalid discriminator value. Expected 'deck' | 'html' | 'listen' | 'quiz'",
    ],
    [
      "an unknown key",
      { ...deck, colour: "red" },
      'manifest.json: (whole file): Unrecognized key: "colour"',
    ],
    [
      "an entry on a quiz",
      { ...deck, kind: "quiz" },
      'manifest.json: (whole file): Unrecognized key: "entry"',
    ],
    [
      "a deck without an entry",
      { ...deck, entry: undefined },
      "manifest.json: entry: Invalid input: expected string, received undefined",
    ],
    [
      "an entry in a folder",
      { ...deck, entry: "slides/index.html" },
      "manifest.json: entry: must be a bare file name ending in .html",
    ],
    [
      "a listen with an html entry",
      { ...deck, kind: "listen" },
      "manifest.json: entry: must be a bare file name ending in .mp3 or .m4a",
    ],
    [
      "a bad id",
      { ...deck, id: "Java Observer" },
      "manifest.json: id: must be lowercase letters and digits, joined by single hyphens",
    ],
    [
      "an empty questions list",
      { ...deck, questions: [] },
      "manifest.json: questions: Too small: expected array to have >=1 items",
    ],
  ])("refuses %s", (_name, manifest, message) => {
    expect(problems(JSON.parse(JSON.stringify(manifest)))).toEqual([
      `manifest: ${message}`,
    ]);
  });

  it("lists every fault, not only the first", () => {
    expect(
      problems({ ...deck, title: undefined, minutes: 0, track: " " }),
    ).toEqual([
      "manifest: manifest.json: title: Invalid input: expected string, received undefined",
      "manifest: manifest.json: track: must not be blank",
      "manifest: manifest.json: minutes: Too small: expected number to be >=1",
    ]);
  });
});

describe("what a question needs", () => {
  const withQuestion = (change: Record<string, unknown>): unknown =>
    JSON.parse(
      JSON.stringify({ ...deck, questions: [{ ...question, ...change }] }),
    );

  it.each([
    [
      "no why",
      { why: undefined },
      'questions: manifest.json: question 1 ("obs-3") has no why. Add a "why": the reason that is shown after the answer.',
    ],
    [
      "a why that is not text",
      { why: 5 },
      'questions: manifest.json: question 1 ("obs-3") has a why that is not text. Make "why" a string.',
    ],
    [
      "a blank why",
      { why: "   " },
      'questions: manifest.json: question 1 ("obs-3") has a blank why. Say why the right answer is right.',
    ],
    [
      "no key",
      { answer: undefined },
      'questions: manifest.json: question 1 ("obs-3") has no key. Add an "answer": the index, from 0, of the right option.',
    ],
    [
      "a key that is not a whole number",
      { answer: "0" },
      'questions: manifest.json: question 1 ("obs-3") has a key that is not a whole number. "answer" is the index, from 0, of the right option.',
    ],
    [
      "a negative key",
      { answer: -1 },
      'questions: manifest.json: question 1 ("obs-3") has a key that is not a whole number. "answer" is the index, from 0, of the right option.',
    ],
    [
      "a key past the last option",
      { answer: 2 },
      'questions: manifest.json: question 1 ("obs-3") has the key 2, but it has 2 options, so the key must be from 0 to 1. "answer" is the index of the right option.',
    ],
  ])("refuses %s, and names the question once", (_name, change, message) => {
    expect(problems(withQuestion(change))).toEqual([message]);
  });

  it("names a question by its place when it has no id", () => {
    expect(problems(withQuestion({ id: undefined, why: undefined }))).toEqual([
      "manifest: manifest.json: questions.0.id: Invalid input: expected string, received undefined",
      'questions: manifest.json: question 1 has no why. Add a "why": the reason that is shown after the answer.',
    ]);
  });

  it("lists each question that is short of a key or a why", () => {
    const bad = {
      ...deck,
      questions: [
        question,
        { ...question, id: "obs-4", why: undefined },
        { ...question, id: "obs-5", answer: undefined, why: "" },
      ],
    };
    expect(problems(JSON.parse(JSON.stringify(bad)))).toEqual([
      'questions: manifest.json: question 2 ("obs-4") has no why. Add a "why": the reason that is shown after the answer.',
      'questions: manifest.json: question 3 ("obs-5") has no key. Add an "answer": the index, from 0, of the right option.',
      'questions: manifest.json: question 3 ("obs-5") has a blank why. Say why the right answer is right.',
    ]);
  });

  it("still lets the schema refuse a why that is too long", () => {
    expect(problems(withQuestion({ why: "w".repeat(LIMITS.why + 1) }))).toEqual(
      [
        `manifest: manifest.json: questions.0.why: Too big: expected string to have <=${String(LIMITS.why)} characters`,
      ],
    );
  });

  it("checks the questions even when another part of the manifest is wrong", () => {
    const bad = {
      ...deck,
      kind: "video",
      questions: [{ ...question, why: 1 }],
    };
    expect(problems(bad)).toEqual([
      "manifest: manifest.json: kind: Invalid discriminator value. Expected 'deck' | 'html' | 'listen' | 'quiz'",
      'questions: manifest.json: question 1 ("obs-3") has a why that is not text. Make "why" a string.',
    ]);
  });

  it("leaves a questions list that is not a list to the schema", () => {
    expect(problems({ ...deck, questions: "none" })).toEqual([
      "manifest: manifest.json: questions: Invalid input: expected array, received string",
    ]);
  });
});
