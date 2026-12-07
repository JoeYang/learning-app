import { randomUUID } from "node:crypto";
import type { ZodType } from "zod";
import { describe, expect, expectTypeOf, it } from "vitest";
import { LIMITS } from "./common";
import {
  studyEventInputSchema,
  studyEventSchema,
  type StudyEvent,
  type StudyEventInput,
} from "./event";

const types = ["progress", "answer", "done", "rating"] as const;
const dataOf = {
  progress: { at: 4, of: 12 },
  answer: {
    q: "obs-3",
    choice: 1,
    correct: true,
    firstTry: true,
    step: "main",
  },
  done: {},
  rating: { rating: "about-right" },
};
const input = (type: (typeof types)[number]) => ({
  id: randomUUID(),
  type,
  item: "java-observer-1",
  session: randomUUID(),
  at: "2026-12-04T09:30:00.000Z",
  data: dataOf[type],
});
const stored = (type: (typeof types)[number]) => ({
  ...input(type),
  received: "2026-12-04T10:15:00.000Z",
});

/** The dotted paths of every issue, or [] when the input is accepted. */
const pathsOf = (schema: ZodType, value: unknown) => {
  const r = schema.safeParse(value);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};
const inputPaths = (value: unknown) => pathsOf(studyEventInputSchema, value);
const storedPaths = (value: unknown) => pathsOf(studyEventSchema, value);

describe("studyEventInputSchema (what a phone sends)", () => {
  it.each(types)("accepts a %s event and keeps it unchanged", (type) => {
    const e = input(type);
    expect(studyEventInputSchema.parse(e)).toEqual(e);
  });

  it.each(types)("refuses a %s event that carries received", (type) => {
    const r = studyEventInputSchema.safeParse(stored(type));
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({
      code: "unrecognized_keys",
      keys: ["received"],
    });
  });

  it.each(["id", "type", "item", "session", "at", "data"])(
    "refuses an event with no %s",
    (key) => {
      expect(inputPaths({ ...input("done"), [key]: undefined })).toContain(key);
    },
  );

  it("types the input with no received", () => {
    expectTypeOf<StudyEventInput>().not.toHaveProperty("received");
  });
});

describe("studyEventSchema (what the server stores)", () => {
  it.each(types)("accepts a %s event and keeps it unchanged", (type) => {
    const e = stored(type);
    expect(studyEventSchema.parse(e)).toEqual(e);
  });

  it.each(types)("refuses a %s event with no received", (type) => {
    expect(storedPaths(input(type))).toEqual(["received"]);
  });

  it.each(["id", "type", "item", "session", "at", "received", "data"])(
    "refuses an event with no %s",
    (key) => {
      expect(storedPaths({ ...stored("done"), [key]: undefined })).toContain(
        key,
      );
    },
  );

  it.each([
    ["not ISO", "yesterday"],
    ["a date only", "2026-12-04"],
    ["an offset", "2026-12-04T10:15:00+10:00"],
    ["a number", 1796379300000],
    ["null", null],
  ])("refuses a received that is %s", (_name, received) => {
    expect(storedPaths({ ...stored("done"), received })).toEqual(["received"]);
  });

  it("types the stored event with received", () => {
    expectTypeOf<StudyEvent>().toHaveProperty("received");
  });
});

describe("both schemas: shared fields", () => {
  it.each([
    ["an id that is not a UUID", { id: "not-a-uuid" }, "id"],
    ["an empty id", { id: "" }, "id"],
    ["a session that is not a UUID", { session: "s-1" }, "session"],
    ["an item that is not a slug", { item: "Has Space" }, "item"],
    ["an item over its limit", { item: "a".repeat(LIMITS.slug + 1) }, "item"],
    ["an at that is not ISO", { at: "yesterday" }, "at"],
    ["an at with an offset", { at: "2026-12-04T09:30:00+10:00" }, "at"],
    ["an at as a number", { at: 1796377800000 }, "at"],
    ["an unknown type", { type: "start" }, "type"],
    ["a type in the wrong case", { type: "Done" }, "type"],
    ["an unknown key", { extra: 1 }, ""],
  ])("refuses %s", (_name, over, path) => {
    expect(inputPaths({ ...input("done"), ...over })).toContain(path);
    expect(storedPaths({ ...stored("done"), ...over })).toContain(path);
  });

  it("accepts an item at its limit", () => {
    expect(
      inputPaths({ ...input("done"), item: "a".repeat(LIMITS.slug) }),
    ).toEqual([]);
  });

  it.each([null, undefined, "done", 5, true, []])(
    "refuses %j, which is not an object",
    (value) => {
      expect(studyEventInputSchema.safeParse(value).success).toBe(false);
      expect(studyEventSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe("both schemas: data must match the type", () => {
  const withData = (type: (typeof types)[number], data: unknown) => ({
    ...input(type),
    data,
  });

  it.each([
    ["progress carrying answer data", "progress", dataOf.answer],
    ["answer carrying progress data", "answer", dataOf.progress],
    ["done carrying rating data", "done", dataOf.rating],
    ["rating carrying done data", "rating", {}],
    ["progress with at greater than of", "progress", { at: 13, of: 12 }],
    ["progress with at 0", "progress", { at: 0, of: 12 }],
    ["answer with no step", "answer", { ...dataOf.answer, step: undefined }],
    [
      "answer with an unknown step",
      "answer",
      { ...dataOf.answer, step: "late" },
    ],
    [
      "answer with a choice out of range",
      "answer",
      { ...dataOf.answer, choice: 6 },
    ],
    [
      "answer with correct as a string",
      "answer",
      { ...dataOf.answer, correct: "yes" },
    ],
    ["rating with an unknown value", "rating", { rating: "easy" }],
    ["rating with extra data", "rating", { rating: "too-hard", note: "x" }],
    ["done with extra data", "done", { at: 1 }],
    ["data that is null", "done", null],
    ["data that is a string", "done", "x"],
    ["data that is an array", "done", []],
  ] as const)("refuses %s", (_name, type, data) => {
    const refused = inputPaths(withData(type, data));
    expect(refused.length).toBeGreaterThan(0);
    expect(refused.every((p) => p === "data" || p.startsWith("data."))).toBe(
      true,
    );
    expect(
      storedPaths({ ...withData(type, data), received: stored(type).received })
        .length,
    ).toBeGreaterThan(0);
  });

  it("says where a progress event goes past its total", () => {
    expect(inputPaths(withData("progress", { at: 13, of: 12 }))).toEqual([
      "data.at",
    ]);
  });

  it.each(["warmup", "main", "check"])("accepts the step %s", (step) => {
    expect(inputPaths(withData("answer", { ...dataOf.answer, step }))).toEqual(
      [],
    );
  });

  it.each(["too-easy", "about-right", "too-hard"])(
    "accepts the rating %s",
    (rating) => {
      expect(inputPaths(withData("rating", { rating }))).toEqual([]);
    },
  );
});

describe("reset events (stored only)", () => {
  const reset = (over: object = {}) => ({
    id: randomUUID(),
    type: "reset",
    item: "java-observer-1",
    session: randomUUID(),
    at: "2026-12-04T10:15:00.000Z",
    data: {},
    received: "2026-12-04T10:15:00.000Z",
    ...over,
  });
  const resetInput = () => reset({ received: undefined });

  it("is accepted as a stored event and kept unchanged", () => {
    const e = reset();
    expect(studyEventSchema.parse(e)).toEqual(e);
  });

  it("is refused as phone input, so that an outbox can never send one", () => {
    expect(inputPaths(resetInput())).toEqual(["type"]);
  });

  it("is refused as phone input even in its stored shape", () => {
    expect(inputPaths(reset())).toContain("type");
  });

  it("is in the type of a stored event and not in the type of the phone's input", () => {
    expectTypeOf<StudyEventInput["type"]>().toEqualTypeOf<
      "progress" | "answer" | "done" | "rating"
    >();
    expectTypeOf<StudyEvent["type"]>().toEqualTypeOf<
      "progress" | "answer" | "done" | "rating" | "reset"
    >();
  });

  it("is refused when stored with no received", () => {
    expect(storedPaths(resetInput())).toEqual(["received"]);
  });

  it.each(["id", "type", "item", "session", "at", "received", "data"])(
    "is refused with no %s",
    (key) => {
      expect(storedPaths(reset({ [key]: undefined }))).toContain(key);
    },
  );

  it.each([
    ["an id that is not a UUID", { id: "not-a-uuid" }, "id"],
    ["a session that is not a UUID", { session: "s-1" }, "session"],
    ["an item that is not a slug", { item: "Has Space" }, "item"],
    ["an at with an offset", { at: "2026-12-04T10:15:00+10:00" }, "at"],
    ["a received that is a number", { received: 5 }, "received"],
    ["an unknown key", { extra: 1 }, ""],
  ])("is refused with %s", (_name, over, path) => {
    expect(storedPaths(reset(over))).toEqual([path]);
  });

  it.each([
    ["a key", { topic: "java-design-patterns" }],
    ["null", null],
    ["a string", "x"],
    ["an array", []],
  ])("is refused with data that is %s", (_name, data) => {
    const refused = storedPaths(reset({ data }));
    expect(refused.length).toBeGreaterThan(0);
    expect(refused.every((p) => p === "data" || p.startsWith("data."))).toBe(
      true,
    );
  });

  it("is refused with a type in the wrong case", () => {
    expect(storedPaths(reset({ type: "Reset" }))).toContain("type");
  });
});
