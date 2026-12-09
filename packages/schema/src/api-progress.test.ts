import { describe, expect, it } from "vitest";
import { LIMITS } from "./common";
import {
  RESET_ITEMS_MAX,
  progressIndexSchema,
  resetTopicAnswerSchema,
  resetTopicInputSchema,
  type ProgressIndex,
  type ResetTopicAnswer,
  type ResetTopicInput,
} from "./api";

const progress = (over: object = {}) => ({
  item: "java-observer-1",
  done: 2,
  lastDoneAt: "2026-12-05T08:00:00.000Z",
  resetAt: "2026-12-04T09:00:00.000Z",
  ...over,
});

const answer = (over: object = {}) => ({
  id: "java-patterns",
  items: ["java-observer-1", "java-quiz-1"],
  resetAt: "2026-12-04T09:00:00.000Z",
  ...over,
});

/** The dotted paths of every issue, or [] when the input is accepted. */
function refusedAt(
  schema: {
    safeParse(input: unknown): {
      success: boolean;
      error?: { issues: { path: PropertyKey[] }[] };
    };
  },
  input: unknown,
): string[] {
  const result = schema.safeParse(input);
  return result.success
    ? []
    : (result.error?.issues.map((i) => i.path.join(".")) ?? []);
}

describe("progressIndexSchema", () => {
  it("accepts a list of progress entries, and an empty one", () => {
    const two = {
      progress: [
        progress(),
        progress({ item: "java-quiz-1", done: 0, lastDoneAt: null }),
      ],
    };
    expect(progressIndexSchema.parse(two)).toEqual(two);
    expect(progressIndexSchema.parse({ progress: [] })).toEqual({
      progress: [],
    });
  });

  it("types the list", () => {
    const parsed: ProgressIndex = progressIndexSchema.parse({
      progress: [progress()],
    });
    expect(parsed.progress[0]?.done).toBe(2);
  });

  it("names a bad entry by its place in the list, with the entry's own rules", () => {
    expect(
      refusedAt(progressIndexSchema, {
        progress: [progress(), progress({ done: 0 })],
      }),
    ).toEqual(["progress.1.lastDoneAt"]);
  });

  it.each([
    ["no progress key", {}],
    ["progress that is not a list", { progress: {} }],
  ])("refuses a list with %s", (_name, input) => {
    expect(refusedAt(progressIndexSchema, input)).toEqual(["progress"]);
  });

  it("refuses an unknown key", () => {
    expect(refusedAt(progressIndexSchema, { progress: [], total: 0 })).toEqual([
      "",
    ]);
  });
});

describe("RESET_ITEMS_MAX", () => {
  it("is what one DynamoDB transaction of 100 actions holds: 3 for each item and 1 for the topics revision", () => {
    expect(RESET_ITEMS_MAX).toBe(33);
    expect(RESET_ITEMS_MAX * 3 + 1).toBeLessThanOrEqual(100);
    expect((RESET_ITEMS_MAX + 1) * 3 + 1).toBeGreaterThan(100);
  });
});

describe("resetTopicInputSchema", () => {
  it("accepts a topic id and types it", () => {
    const parsed: ResetTopicInput = resetTopicInputSchema.parse({
      id: "java-patterns",
    });
    expect(parsed.id).toBe("java-patterns");
  });

  it.each(["Has Space", "", "-lead", "a".repeat(LIMITS.slug + 1), 5, null])(
    "refuses the id %j, which is not a slug",
    (id) => {
      expect(refusedAt(resetTopicInputSchema, { id })).toEqual(["id"]);
    },
  );

  it("refuses a body with no id, and one with another key", () => {
    expect(refusedAt(resetTopicInputSchema, {})).toEqual(["id"]);
    expect(
      refusedAt(resetTopicInputSchema, { id: "java-patterns", items: [] }),
    ).toEqual([""]);
  });
});

describe("resetTopicAnswerSchema", () => {
  it("accepts the topic, its items and the time of the reset, and types them", () => {
    const parsed: ResetTopicAnswer = resetTopicAnswerSchema.parse(answer());
    expect(parsed).toEqual(answer());
  });

  it("takes from 1 to RESET_ITEMS_MAX items", () => {
    const items = (n: number) =>
      Array.from({ length: n }, (_, i) => `item-${String(i)}`);
    expect(refusedAt(resetTopicAnswerSchema, answer({ items: [] }))).toEqual([
      "items",
    ]);
    expect(
      refusedAt(
        resetTopicAnswerSchema,
        answer({ items: items(RESET_ITEMS_MAX) }),
      ),
    ).toEqual([]);
    expect(
      refusedAt(
        resetTopicAnswerSchema,
        answer({ items: items(RESET_ITEMS_MAX + 1) }),
      ),
    ).toEqual(["items"]);
  });

  it.each([
    ["an id that is not a slug", { id: "No" }, "id"],
    ["an item that is not a slug", { items: ["ok", "Not OK"] }, "items.1"],
    ["a time that is not a UTC time", { resetAt: "today" }, "resetAt"],
    [
      "a time with an offset",
      { resetAt: "2026-12-04T09:00:00+10:00" },
      "resetAt",
    ],
  ])("refuses %s", (_name, over, path) => {
    expect(refusedAt(resetTopicAnswerSchema, answer(over))).toEqual([path]);
  });

  it("refuses an unknown key", () => {
    expect(refusedAt(resetTopicAnswerSchema, answer({ reset: true }))).toEqual([
      "",
    ]);
  });
});
