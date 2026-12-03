import { describe, expect, it } from "vitest";
import {
  BRIDGE_VERSION,
  KNOWN_BRIDGE_VERSIONS,
  answerMessageSchema,
  bridgeMessageSchema,
  doneMessageSchema,
  progressMessageSchema,
} from "./bridge";
import { LIMITS } from "./common";

const progress = { bridge: 1, type: "progress", at: 4, of: 12 };
const answer = {
  bridge: 1,
  type: "answer",
  q: "obs-3",
  choice: 1,
  correct: true,
  firstTry: true,
};
const done = { bridge: 1, type: "done" };
const messages = [
  ["progress", progress],
  ["answer", answer],
  ["done", done],
] as const;

/** Every issue as "path: message", or [] when the input is accepted. */
function issuesOf(input: unknown): string[] {
  const result = bridgeMessageSchema.safeParse(input);
  return result.success
    ? []
    : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
}
const refusedAt = (input: unknown) =>
  issuesOf(input).map((issue) => issue.split(":")[0]);

describe("bridge version", () => {
  it("is 1, and it is the only known version", () => {
    expect(BRIDGE_VERSION).toBe(1);
    expect(KNOWN_BRIDGE_VERSIONS).toEqual([1]);
  });

  it.each(messages)(
    "an unknown version of a %s has its own message",
    (_t, m) => {
      expect(issuesOf({ ...m, bridge: 2 })).toEqual([
        "bridge: unknown bridge version; known versions: 1",
      ]);
    },
  );

  it.each([0, -1, 99])("refuses version %j", (bridge) => {
    expect(refusedAt({ ...done, bridge })).toEqual(["bridge"]);
  });

  it.each([1.5, "1", null, true])("refuses a version that is %j", (bridge) => {
    expect(refusedAt({ ...done, bridge })).toEqual(["bridge"]);
  });

  it.each(messages)("refuses a %s with no bridge version", (_t, m) => {
    expect(refusedAt({ ...m, bridge: undefined })).toEqual(["bridge"]);
  });
});

describe("bridgeMessageSchema: valid messages", () => {
  it.each(messages)("accepts a %s", (_type, m) => {
    expect(bridgeMessageSchema.parse(m)).toEqual(m);
  });

  it.each([
    ["at equal to of", { at: 12, of: 12 }],
    ["the first of one", { at: 1, of: 1 }],
  ])("accepts progress with %s", (_name, over) => {
    expect(refusedAt({ ...progress, ...over })).toEqual([]);
  });

  it.each([0, LIMITS.optionsMax - 1])("accepts the choice %j", (choice) => {
    expect(refusedAt({ ...answer, choice })).toEqual([]);
  });

  it("accepts a question id at its limit", () => {
    expect(refusedAt({ ...answer, q: "a".repeat(LIMITS.slug) })).toEqual([]);
  });

  it("types each message by its type", () => {
    const parsed = bridgeMessageSchema.parse(answer);
    if (parsed.type === "answer") {
      expect(parsed.choice).toBe(1);
    } else {
      expect.unreachable("an answer must parse as an answer");
    }
  });
});

describe("bridgeMessageSchema: refused messages", () => {
  it.each(["start", "Progress", "", 3, null, undefined])(
    "refuses the type %j",
    (type) => {
      expect(refusedAt({ ...done, type })).toEqual(["type"]);
    },
  );

  it.each([
    ["at greater than of", { at: 13 }],
    ["at 0", { at: 0 }],
    ["of 0", { at: 0, of: 0 }],
    ["a negative at", { at: -1 }],
    ["a fractional at", { at: 1.5 }],
    ["at as a string", { at: "4" }],
  ])("refuses progress with %s", (_name, over) => {
    expect(refusedAt({ ...progress, ...over })).toContain("at");
  });

  it("says why when at is greater than of", () => {
    expect(issuesOf({ ...progress, at: 13 })).toEqual([
      "at: must not be greater than of",
    ]);
  });

  it.each(["at", "of"])("refuses progress with no %s", (key) => {
    expect(refusedAt({ ...progress, [key]: undefined })).toContain(key);
  });

  it.each(["q", "choice", "correct", "firstTry"])(
    "refuses an answer with no %s",
    (key) => {
      expect(refusedAt({ ...answer, [key]: undefined })).toEqual([key]);
    },
  );

  it.each([
    ["q over its limit", { q: "a".repeat(LIMITS.slug + 1) }, "q"],
    ["q that is not a slug", { q: "Obs 3" }, "q"],
    ["a negative choice", { choice: -1 }, "choice"],
    ["a choice past the last option", { choice: LIMITS.optionsMax }, "choice"],
    ["a fractional choice", { choice: 0.5 }, "choice"],
    ["a choice as a string", { choice: "1" }, "choice"],
    ["correct as a string", { correct: "yes" }, "correct"],
    ["firstTry as a number", { firstTry: 1 }, "firstTry"],
  ])("refuses an answer with %s", (_name, over, path) => {
    expect(refusedAt({ ...answer, ...over })).toEqual([path]);
  });

  it.each(messages)("refuses an unknown key on a %s", (_type, m) => {
    expect(bridgeMessageSchema.safeParse({ ...m, extra: 1 }).success).toBe(
      false,
    );
  });

  it.each([null, undefined, "done", 5, true, []])(
    "refuses %j, which is not an object",
    (input) => {
      expect(bridgeMessageSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe("the three message schemas", () => {
  it("each accepts only its own type", () => {
    expect(progressMessageSchema.safeParse(progress).success).toBe(true);
    expect(answerMessageSchema.safeParse(answer).success).toBe(true);
    expect(doneMessageSchema.safeParse(done).success).toBe(true);
    expect(doneMessageSchema.safeParse(progress).success).toBe(false);
    expect(progressMessageSchema.safeParse(answer).success).toBe(false);
  });
});
