import { describe, expect, it } from "vitest";
import { checkMessage, isDone, show } from "./messages";
import type { CheckProblem } from "./types";

const IDS = ["obs-3", "obs-4"];

const USE =
  "Call study.progress({ at, of }), study.answer({ q, choice, correct, firstTry }) or study.done(), and send nothing else.";

/** The problems for one message, given as the value the item posted. */
function check(message: unknown, ids: readonly string[] = IDS): CheckProblem[] {
  const problems: CheckProblem[] = [];
  checkMessage(JSON.stringify(message), ids, (check, text) => {
    problems.push({ check, message: text });
  });
  return problems;
}

const messages = (problems: CheckProblem[]) =>
  problems.map((p) => `${p.check}: ${p.message}`);

describe("a valid message", () => {
  it("passes progress, answer and done", () => {
    expect(check({ bridge: 1, type: "progress", at: 1, of: 3 })).toEqual([]);
    expect(
      check({
        bridge: 1,
        type: "answer",
        q: "obs-3",
        choice: 0,
        correct: true,
        firstTry: true,
      }),
    ).toEqual([]);
    expect(check({ bridge: 1, type: "done" })).toEqual([]);
  });

  it("passes progress at the end of the item", () => {
    expect(check({ bridge: 1, type: "progress", at: 3, of: 3 })).toEqual([]);
  });
});

describe("the bridge version", () => {
  const advice =
    "Embed the bridge script from a template (npm run new-item) and do not write the message by hand.";

  it("refuses an unknown version, and names the known ones", () => {
    expect(messages(check({ bridge: 2, type: "done" }))).toEqual([
      `bridge: a "done" message has bridge version 2. The known versions are 1. ${advice}`,
    ]);
  });

  it("refuses a message with no version", () => {
    expect(messages(check({ type: "done" }))).toEqual([
      `bridge: a "done" message has no bridge version. The known versions are 1. ${advice}`,
    ]);
  });

  it("refuses a version that is not a number", () => {
    expect(messages(check({ bridge: "1", type: "done" }))).toEqual([
      `bridge: a "done" message has bridge version "1". The known versions are 1. ${advice}`,
    ]);
  });

  it("refuses a version of 0 and a fraction", () => {
    expect(check({ bridge: 0, type: "done" })).toHaveLength(1);
    expect(check({ bridge: 1.5, type: "done" })).toHaveLength(1);
  });

  it("names no type when the message has none", () => {
    expect(messages(check({ bridge: 9 }))).toEqual([
      `bridge: a message has bridge version 9. The known versions are 1. ${advice}`,
    ]);
  });

  it("cuts a very long version", () => {
    const [problem] = check({ bridge: "x".repeat(500), type: "done" });
    expect(problem?.message.length).toBeLessThan(400);
    expect(problem?.message).toContain("...");
  });
});

describe("a malformed message", () => {
  it("refuses a message that is not an object", () => {
    for (const value of ["hello", 7, true, [1, 2], null]) {
      expect(check(value)).toHaveLength(1);
    }
    expect(messages(check("hello"))).toEqual([
      `bridge: a message is malformed: "hello". It must be an object. ${USE}`,
    ]);
  });

  it("refuses a message that could not be written as JSON", () => {
    const problems: CheckProblem[] = [];
    checkMessage(null, IDS, (check, message) => {
      problems.push({ check, message });
    });
    expect(messages(problems)).toEqual([
      `bridge: a message is malformed: it cannot be written as JSON. ${USE}`,
    ]);
  });

  it("names the field that is wrong", () => {
    expect(
      messages(check({ bridge: 1, type: "progress", at: 6, of: 5 })),
    ).toEqual([
      `bridge: a message is malformed: {"bridge":1,"type":"progress","at":6,"of":5}. at: must not be greater than of. ${USE}`,
    ]);
  });

  it("lists every wrong field", () => {
    const [problem] = check({ bridge: 1, type: "progress", at: "x" });
    expect(problem?.message).toContain("at: ");
    expect(problem?.message).toContain("of: ");
    expect(problem?.message).toContain("; ");
  });

  it("refuses a field that does not belong", () => {
    const [problem] = check({ bridge: 1, type: "done", extra: 1 });
    expect(problem?.check).toBe("bridge");
    expect(problem?.message).toContain("extra");
  });

  it("refuses a type that does not exist, and says which exist", () => {
    expect(messages(check({ bridge: 1, type: "finish" }))).toEqual([
      `bridge: a message is malformed: {"bridge":1,"type":"finish"}. type: must be "progress", "answer" or "done". ${USE}`,
    ]);
    expect(check({ bridge: 1 })[0]?.message).toContain(
      'type: must be "progress", "answer" or "done"',
    );
  });

  it("refuses an answer with a choice outside 0 to 5, or a flag that is not true or false", () => {
    const base = {
      bridge: 1,
      type: "answer",
      q: "obs-3",
      choice: 0,
      correct: true,
      firstTry: true,
    };
    expect(check({ ...base, choice: 6 })[0]?.message).toContain("choice: ");
    expect(check({ ...base, correct: "yes" })[0]?.message).toContain(
      "correct: ",
    );
  });

  it("cuts a long message to 100 characters in the text", () => {
    const [problem] = check({
      bridge: 1,
      type: "progress",
      at: "x".repeat(500),
    });
    expect(problem?.message).toContain("...");
    expect(problem?.message.length).toBeLessThan(600);
  });
});

describe("an answer", () => {
  const answer = (q: string) => ({
    bridge: 1,
    type: "answer",
    q,
    choice: 1,
    correct: false,
    firstTry: true,
  });

  it("is refused for a question that is not in the manifest, and lists the questions", () => {
    expect(messages(check(answer("nope")))).toEqual([
      'bridge: study.answer was called for "nope", which is not a question in manifest.json. Its questions are: obs-3, obs-4.',
    ]);
  });

  it("says so when the manifest has no questions", () => {
    expect(messages(check(answer("obs-3"), []))).toEqual([
      'bridge: study.answer was called for "obs-3", which is not a question in manifest.json. The manifest has no questions.',
    ]);
  });

  it("passes for each question of the manifest", () => {
    expect(check(answer("obs-3"))).toEqual([]);
    expect(check(answer("obs-4"))).toEqual([]);
  });
});

describe("isDone", () => {
  it("is true for a message of type done, with any version", () => {
    expect(isDone('{"bridge":1,"type":"done"}')).toBe(true);
    expect(isDone('{"bridge":2,"type":"done"}')).toBe(true);
    expect(isDone('{"type":"done","extra":1}')).toBe(true);
  });

  it("is false for other messages", () => {
    expect(isDone('{"bridge":1,"type":"progress","at":1,"of":1}')).toBe(false);
    expect(isDone('{"type":"DONE"}')).toBe(false);
    expect(isDone('"done"')).toBe(false);
    expect(isDone("[]")).toBe(false);
    expect(isDone("null")).toBe(false);
    expect(isDone("not json")).toBe(false);
  });
});

describe("show", () => {
  it("keeps a short text and cuts a long one", () => {
    expect(show("abc", 3)).toBe("abc");
    expect(show("abcd", 3)).toBe("abc...");
    expect(show("", 3)).toBe("");
  });
});
