import { describe, expect, it } from "vitest";
import {
  questionProblems,
  type QuestionEntry,
  type QuestionFacts,
} from "./questions";

const q = (n: number, over: Partial<QuestionFacts> = {}): QuestionFacts => ({
  id: `q-${String(n)}`,
  text: "Which one is it?",
  options: ["short", "a medium one", "the longest option here"],
  answer: 0,
  why: "Because of the rule.",
  ...over,
});

/** Entries in the places `question 1`, `question 2` and so on. */
const entries = (...list: QuestionFacts[]): QuestionEntry[] =>
  list.map((question, i) => ({ where: `question ${String(i + 1)}`, question }));

const plain = { markup: false };
const markup = { markup: true };
const messages = (list: QuestionEntry[], rules = plain) =>
  questionProblems(list, rules).map((p) => `${p.where}: ${p.message}`);

describe("questionProblems: one question", () => {
  it("accepts a sound question", () => {
    expect(questionProblems(entries(q(1)), plain)).toEqual([]);
  });

  it.each([
    [2, false],
    [3, true],
    [4, true],
    [5, true],
    [6, false],
  ])("with %s options: sound is %s", (count, sound) => {
    const options = Array.from(
      { length: count },
      (_, i) => `option ${String(i)}`,
    );
    expect(questionProblems(entries(q(1, { options })), plain)).toHaveLength(
      sound ? 0 : 1,
    );
  });

  it("says how many options there are, and where", () => {
    expect(messages(entries(q(1, { options: ["a", "b"] })))).toEqual([
      "question 1: a question needs 3 to 5 different options, and this one has 2.",
    ]);
  });

  it("refuses options that are not all different", () => {
    const [problem] = questionProblems(
      entries(q(1, { options: ["same", "other", "same"] })),
      plain,
    );
    expect(problem?.message).toMatch(
      /3 to 5 different options.*not all different/,
    );
  });

  it("refuses an empty option", () => {
    const [problem] = questionProblems(
      entries(q(1, { options: ["a", "b", "  "] })),
      plain,
    );
    expect(problem?.message).toMatch(/one is empty/);
  });

  it("takes options that look alike in markup as the same", () => {
    const list = entries(q(1, { options: ["<b>yes</b>", "yes", "no"] }));
    expect(questionProblems(list, markup)).toHaveLength(1);
    expect(questionProblems(list, plain)).toEqual([]);
  });

  it.each([
    ["past the last option", 3],
    ["negative", -1],
    ["not a whole number", 1.5],
    ["not a number", Number.NaN],
    ["a string", "0" as unknown as number],
    ["missing", undefined as unknown as number],
  ])("refuses an answer that is %s", (_name, answer) => {
    const [problem] = questionProblems(entries(q(1, { answer })), plain);
    expect(problem?.message).toMatch(/is not the index of an option/);
  });

  it.each([0, 1, 2])("accepts the answer %s of 3 options", (answer) => {
    expect(questionProblems(entries(q(1, { answer })), plain)).toEqual([]);
  });

  it.each(["", "   ", "<p> </p>"])("refuses a blank why %j", (why) => {
    expect(messages(entries(q(1, { why })), markup)).toEqual([
      'question 1: the question has no "why". Add the reason that is shown after the answer.',
    ]);
  });

  it("refuses a question with no text", () => {
    expect(messages(entries(q(1, { text: "" })))[0]).toMatch(/no text/);
  });

  it.each(["Obs 4", "obs--4", "-obs", "OBS", "", "a_b"])(
    "refuses the id %j, which is not a slug",
    (id) => {
      expect(messages(entries(q(1, { id })))[0]).toMatch(/is not a slug/);
    },
  );

  it("refuses an id that is used twice, and says where it was used first", () => {
    expect(
      messages(entries(q(1, { id: "obs-1" }), q(2, { id: "obs-1" }))),
    ).toEqual([
      'question 2: the question id "obs-1" is already used by question 1. Ids are unique.',
    ]);
  });

  it("reports every problem of a question, not only the first", () => {
    const list = entries(
      q(1, { id: "Bad id", options: ["a"], answer: 5, why: "" }),
    );
    expect(questionProblems(list, plain)).toHaveLength(4);
  });

  it("does not crash on a question that is not made of the right parts", () => {
    const broken = {
      id: 7,
      text: undefined,
      options: "not a list",
      answer: null,
      why: {},
    } as unknown as QuestionFacts;
    expect(() => questionProblems(entries(broken), plain)).not.toThrow();
    expect(questionProblems(entries(broken), plain).length).toBeGreaterThan(0);
  });
});

describe("questionProblems: the key must not show", () => {
  /** Questions whose options are all as long as each other, so that only the places differ. */
  const spread = (answers: number[]) =>
    entries(
      ...answers.map((answer, i) =>
        q(i + 1, { answer, options: ["aaaaaa", "bbbbbb", "cccccc"] }),
      ),
    );

  it("accepts answers in different places", () => {
    expect(questionProblems(spread([0, 1, 2]), plain)).toEqual([]);
  });

  it("refuses the right answer in the same place in every question, from 3 questions", () => {
    expect(messages(spread([1, 1, 1]))).toEqual([
      "questions: the right answer is always the option at index 1. Mix them, so that the key cannot be guessed.",
    ]);
  });

  it("does not look for a pattern in 2 questions", () => {
    expect(questionProblems(spread([1, 1]), plain)).toEqual([]);
  });

  it("accepts a single answer that is different", () => {
    expect(questionProblems(spread([1, 1, 0]), plain)).toEqual([]);
  });

  const withLongest = (flags: boolean[]) =>
    entries(
      ...flags.map((isLongest, i) =>
        q(i + 1, {
          answer: i % 3,
          options: ["x1", "x2", "x3"].map((o, j) =>
            j === i % 3 && isLongest ? `${o} and quite a lot more words` : o,
          ),
        }),
      ),
    );

  it("refuses a right answer that is the longest in most of the questions", () => {
    expect(messages(withLongest([true, true, false]))).toEqual([
      "questions: the right answer is the longest option in 2 of 3 questions. Make the wrong options as long as the right one.",
    ]);
  });

  it("accepts a right answer that is the longest in exactly half", () => {
    expect(
      questionProblems(withLongest([true, false, true, false]), plain),
    ).toEqual([]);
  });

  it("does not count a right answer that ties for the longest", () => {
    const tied = entries(
      ...[0, 1, 2].map((answer, i) =>
        q(i + 1, {
          answer,
          options: ["same size", "same size!", "same size?"].map((o) =>
            o.padEnd(12),
          ),
        }),
      ),
    );
    expect(questionProblems(tied, plain)).toEqual([]);
  });

  it("measures an option by its visible text in markup", () => {
    const list = entries(
      ...[0, 1, 2].map((answer, i) =>
        q(i + 1, {
          answer,
          options: ["<em>aa</em>", "bb", "cc"].map((o, j) =>
            j === answer ? `<span class="x">${o}</span>` : o,
          ),
        }),
      ),
    );
    expect(questionProblems(list, markup)).toEqual([]);
  });

  it("does not look for a pattern while a question is unsound", () => {
    const list = entries(
      q(1, { answer: 1 }),
      q(2, { answer: 1 }),
      q(3, { answer: 1, why: "" }),
    );
    const found = questionProblems(list, plain);
    expect(found).toHaveLength(1);
    expect(found[0]?.where).toBe("question 3");
  });
});
