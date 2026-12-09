import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { LIMITS } from "./common";
import {
  MAX_BATCH_EVENTS,
  REFUSED_ID_MAX,
  REFUSED_REASON_MAX,
  eventBatchAnswerSchema,
  eventBatchSchema,
  itemsIndexEntrySchema,
  itemsIndexSchema,
  progressEntrySchema,
  topicsIndexEntrySchema,
  topicsIndexSchema,
  type EventBatch,
  type EventBatchAnswer,
  type ItemsIndex,
  type ItemsIndexEntry,
  type ProgressEntry,
  type RefusedEvent,
  type TopicsIndex,
  type TopicsIndexEntry,
} from "./api";

const manifest = (over: object = {}) => ({
  id: "java-observer-1",
  version: 1,
  title: "The Observer pattern",
  track: "Java design patterns",
  kind: "deck",
  minutes: 10,
  entry: "index.html",
  ...over,
});
const entry = (over: object = {}) => ({
  manifest: manifest(),
  publishedAt: "2026-12-04T08:00:00.000Z",
  ...over,
});
const topic = (over: object = {}) => ({
  id: "java-design-patterns",
  version: 2,
  title: "Java design patterns",
  summary: "The patterns that show up in most Java code, one at a time.",
  screen: "phone",
  phases: [{ title: "Behaviour", items: ["java-observer-1"] }],
  ...over,
});
const topicEntry = (over: object = {}) => ({
  topic: topic(),
  publishedAt: "2026-12-04T08:00:00.000Z",
  ...over,
});
const progress = (over: object = {}) => ({
  item: "java-observer-1",
  done: 2,
  lastDoneAt: "2026-12-05T08:00:00.000Z",
  resetAt: "2026-12-04T09:00:00.000Z",
  ...over,
});
const refused = (over: object = {}) => ({
  index: 0,
  id: randomUUID(),
  reason: "data.choice: Too big: expected number to be <=5",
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

describe("MAX_BATCH_EVENTS", () => {
  it("is 100", () => {
    expect(MAX_BATCH_EVENTS).toBe(100);
  });
});

describe("eventBatchSchema", () => {
  const batch = (n: number) => ({
    events: Array.from({ length: n }, (_, i) => ({ n: i })),
  });

  it.each([1, 2, MAX_BATCH_EVENTS])("accepts %i events", (n) => {
    expect(eventBatchSchema.safeParse(batch(n)).success).toBe(true);
  });

  it("leaves each event unchecked: anything may be in the list", () => {
    const events = [null, 7, "text", [], {}, { id: "x" }];
    expect(eventBatchSchema.parse({ events })).toEqual({ events });
  });

  it("types the batch", () => {
    const parsed: EventBatch = eventBatchSchema.parse(batch(2));
    expect(parsed.events).toHaveLength(2);
  });

  it("refuses no events, and one event over the limit", () => {
    expect(refusedAt(eventBatchSchema, batch(0))).toEqual(["events"]);
    expect(refusedAt(eventBatchSchema, batch(MAX_BATCH_EVENTS + 1))).toEqual([
      "events",
    ]);
  });

  it.each([
    ["no events key", {}],
    ["events that is not a list", { events: {} }],
    ["events that is null", { events: null }],
    ["events that is a string", { events: "abc" }],
  ])("refuses %s", (_name, input) => {
    expect(refusedAt(eventBatchSchema, input)).toEqual(["events"]);
  });

  it("refuses an unknown key", () => {
    expect(
      refusedAt(eventBatchSchema, { ...batch(1), received: "2026" }),
    ).toEqual([""]);
  });

  it.each([null, undefined, 7, "text", []])(
    "refuses %j as the whole batch",
    (input) => {
      expect(eventBatchSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe("eventBatchAnswerSchema", () => {
  const answer = (over: object = {}) => ({
    stored: [randomUUID(), randomUUID()],
    refused: [refused({ index: 2 })],
    ...over,
  });

  it.each([
    ["stored and refused ids", answer()],
    ["nothing stored and nothing refused", answer({ stored: [], refused: [] })],
    [
      "a refused event with no id",
      answer({ refused: [refused({ id: null })] }),
    ],
  ])("accepts %s", (_name, input) => {
    expect(eventBatchAnswerSchema.parse(input)).toEqual(input);
  });

  it("types the answer and its refusals", () => {
    const parsed: EventBatchAnswer = eventBatchAnswerSchema.parse(answer());
    const first: RefusedEvent | undefined = parsed.refused[0];
    expect(first?.index).toBe(2);
    expect(parsed.stored).toHaveLength(2);
  });

  it("accepts a full batch of stored ids and a full batch of refusals", () => {
    const ids = Array.from({ length: MAX_BATCH_EVENTS }, () => randomUUID());
    expect(
      eventBatchAnswerSchema.safeParse(answer({ stored: ids, refused: [] }))
        .success,
    ).toBe(true);
    const all = ids.map((id, index) => refused({ id, index }));
    expect(
      eventBatchAnswerSchema.safeParse(answer({ stored: [], refused: all }))
        .success,
    ).toBe(true);
  });

  it.each(["stored", "refused"])("refuses an answer with no %s", (key) => {
    expect(
      refusedAt(eventBatchAnswerSchema, answer({ [key]: undefined })),
    ).toEqual([key]);
  });

  it("refuses a stored id that is not a UUID", () => {
    expect(
      refusedAt(eventBatchAnswerSchema, answer({ stored: ["not-a-uuid"] })),
    ).toEqual(["stored.0"]);
  });

  it("refuses more stored ids, or more refusals, than a batch can hold", () => {
    const ids = Array.from({ length: MAX_BATCH_EVENTS + 1 }, () =>
      randomUUID(),
    );
    expect(refusedAt(eventBatchAnswerSchema, answer({ stored: ids }))).toEqual([
      "stored",
    ]);
    const many = ids.map((id) => refused({ id }));
    expect(
      refusedAt(eventBatchAnswerSchema, answer({ refused: many })),
    ).toEqual(["refused"]);
  });

  it.each([
    ["a negative index", { index: -1 }, "refused.0.index"],
    ["a fractional index", { index: 1.5 }, "refused.0.index"],
    ["an index past the batch", { index: MAX_BATCH_EVENTS }, "refused.0.index"],
    ["an id that is a number", { id: 7 }, "refused.0.id"],
    [
      "an id that is too long",
      { id: "x".repeat(REFUSED_ID_MAX + 1) },
      "refused.0.id",
    ],
    ["an empty reason", { reason: "" }, "refused.0.reason"],
    [
      "a reason that is too long",
      { reason: "x".repeat(REFUSED_REASON_MAX + 1) },
      "refused.0.reason",
    ],
    ["a reason that is a number", { reason: 5 }, "refused.0.reason"],
  ])("refuses %s", (_name, over, path) => {
    expect(
      refusedAt(eventBatchAnswerSchema, answer({ refused: [refused(over)] })),
    ).toEqual([path]);
  });

  it("accepts an id and a reason of exactly the limit", () => {
    const limit = refused({
      id: "x".repeat(REFUSED_ID_MAX),
      reason: "x".repeat(REFUSED_REASON_MAX),
    });
    expect(
      eventBatchAnswerSchema.safeParse(answer({ refused: [limit] })).success,
    ).toBe(true);
  });

  it("refuses a refusal with no id key, and an unknown key at any level", () => {
    const noId = { ...refused(), id: undefined };
    expect(
      refusedAt(eventBatchAnswerSchema, answer({ refused: [noId] })),
    ).toEqual(["refused.0.id"]);
    expect(refusedAt(eventBatchAnswerSchema, answer({ extra: 1 }))).toEqual([
      "",
    ]);
    expect(
      refusedAt(
        eventBatchAnswerSchema,
        answer({ refused: [refused({ value: "secret" })] }),
      ),
    ).toEqual(["refused.0"]);
  });
});

describe("itemsIndexEntrySchema and itemsIndexSchema", () => {
  it("accepts an entry: a manifest and the time it was published", () => {
    expect(itemsIndexEntrySchema.parse(entry())).toEqual(entry());
  });

  it("accepts a manifest of any kind", () => {
    const quiz = {
      id: "obs-quiz",
      version: 2,
      title: "Observer quiz",
      track: "Java design patterns",
      kind: "quiz",
      minutes: 5,
      questions: [
        {
          id: "obs-3",
          prompt: "Who is told?",
          options: ["The observers", "The subject"],
          answer: 0,
          why: "The subject notifies every observer.",
        },
      ],
    };
    expect(
      itemsIndexEntrySchema.safeParse(entry({ manifest: quiz })).success,
    ).toBe(true);
  });

  it("types the index", () => {
    const parsed: ItemsIndex = itemsIndexSchema.parse({ items: [entry()] });
    const first: ItemsIndexEntry | undefined = parsed.items[0];
    expect(first?.manifest.id).toBe("java-observer-1");
  });

  it("accepts an index with no items", () => {
    expect(itemsIndexSchema.parse({ items: [] })).toEqual({ items: [] });
  });

  it.each([
    ["no manifest", entry({ manifest: undefined }), "manifest"],
    ["no publishedAt", entry({ publishedAt: undefined }), "publishedAt"],
    [
      "a manifest that is not valid",
      entry({ manifest: manifest({ minutes: 0 }) }),
      "manifest.minutes",
    ],
    [
      "a publishedAt with an offset",
      entry({ publishedAt: "2026-12-04T08:00:00+10:00" }),
      "publishedAt",
    ],
    [
      "a publishedAt that is a number",
      entry({ publishedAt: 5 }),
      "publishedAt",
    ],
    ["an unknown key", entry({ retired: true }), ""],
  ])("refuses an entry with %s", (_name, input, path) => {
    expect(refusedAt(itemsIndexEntrySchema, input)).toEqual([path]);
  });

  it("names the bad entry by its place in the list", () => {
    expect(
      refusedAt(itemsIndexSchema, {
        items: [entry(), entry({ publishedAt: "yesterday" })],
      }),
    ).toEqual(["items.1.publishedAt"]);
  });

  it.each([
    ["no items key", {}],
    ["items that is not a list", { items: {} }],
  ])("refuses an index with %s", (_name, input) => {
    expect(refusedAt(itemsIndexSchema, input)).toEqual(["items"]);
  });

  it("refuses an unknown key in the index", () => {
    expect(refusedAt(itemsIndexSchema, { items: [], total: 0 })).toEqual([""]);
  });
});

describe("topicsIndexEntrySchema", () => {
  it("accepts an entry: a topic and the time it was published", () => {
    expect(topicsIndexEntrySchema.parse(topicEntry())).toEqual(topicEntry());
  });

  it("types the entry", () => {
    const parsed: TopicsIndexEntry = topicsIndexEntrySchema.parse(topicEntry());
    expect(parsed.topic.phases[0]?.items[0]).toBe("java-observer-1");
    expect(parsed.publishedAt).toBe("2026-12-04T08:00:00.000Z");
  });

  it("accepts a desktop topic", () => {
    const desktop = topicEntry({ topic: topic({ screen: "desktop" }) });
    expect(topicsIndexEntrySchema.parse(desktop)).toEqual(desktop);
  });

  it.each([
    ["no topic", topicEntry({ topic: undefined }), "topic"],
    ["no publishedAt", topicEntry({ publishedAt: undefined }), "publishedAt"],
    [
      "a topic that is not valid: version 0",
      topicEntry({ topic: topic({ version: 0 }) }),
      "topic.version",
    ],
    [
      "a topic that is not valid: a bad screen",
      topicEntry({ topic: topic({ screen: "tablet" }) }),
      "topic.screen",
    ],
    [
      "a topic that is not valid: an empty phase",
      topicEntry({
        topic: topic({ phases: [{ title: "Empty", items: [] }] }),
      }),
      "topic.phases.0.items",
    ],
    [
      "a topic that is not valid: a repeated id",
      topicEntry({
        topic: topic({
          phases: [{ title: "Twice", items: ["a-1", "a-1"] }],
        }),
      }),
      "topic.phases.0.items.1",
    ],
    [
      "a publishedAt with an offset",
      topicEntry({ publishedAt: "2026-12-04T08:00:00+10:00" }),
      "publishedAt",
    ],
    [
      "a publishedAt that is a number",
      topicEntry({ publishedAt: 5 }),
      "publishedAt",
    ],
    ["an unknown key", topicEntry({ retired: true }), ""],
  ])("refuses an entry with %s", (_name, input, path) => {
    expect(refusedAt(topicsIndexEntrySchema, input)).toEqual([path]);
  });

  it.each([null, undefined, "entry", 5, true, []])(
    "refuses %j, which is not an object",
    (input) => {
      expect(topicsIndexEntrySchema.safeParse(input).success).toBe(false);
    },
  );
});

describe("topicsIndexSchema", () => {
  it("accepts a list of live topics, and an empty one", () => {
    const two = {
      topics: [
        topicEntry(),
        topicEntry({ topic: topic({ id: "italian", screen: "desktop" }) }),
      ],
    };
    expect(topicsIndexSchema.parse(two)).toEqual(two);
    expect(topicsIndexSchema.parse({ topics: [] })).toEqual({ topics: [] });
  });

  it("types the list", () => {
    const parsed: TopicsIndex = topicsIndexSchema.parse({
      topics: [topicEntry()],
    });
    const first: TopicsIndexEntry | undefined = parsed.topics[0];
    expect(first?.topic.id).toBe("java-design-patterns");
  });

  it("names the bad entry by its place in the list", () => {
    expect(
      refusedAt(topicsIndexSchema, {
        topics: [topicEntry(), topicEntry({ publishedAt: "yesterday" })],
      }),
    ).toEqual(["topics.1.publishedAt"]);
  });

  it.each([
    ["no topics key", {}],
    ["topics that is not a list", { topics: {} }],
  ])("refuses a list with %s", (_name, input) => {
    expect(refusedAt(topicsIndexSchema, input)).toEqual(["topics"]);
  });

  it("refuses an unknown key", () => {
    expect(refusedAt(topicsIndexSchema, { topics: [], total: 0 })).toEqual([
      "",
    ]);
  });
});

describe("progressEntrySchema", () => {
  it.each([
    [
      "an item with no events",
      progress({ done: 0, lastDoneAt: null, resetAt: null }),
    ],
    ["an item done and never reset", progress({ resetAt: null })],
    ["an item done after a reset", progress()],
    [
      "an item reset and not done since",
      progress({ done: 0, lastDoneAt: null }),
    ],
    [
      "a done at the very time of the reset",
      progress({ lastDoneAt: "2026-12-04T09:00:00.000Z" }),
    ],
    [
      "times with no fraction of a second",
      progress({
        lastDoneAt: "2026-12-05T08:00:00Z",
        resetAt: "2026-12-04T09:00:00Z",
      }),
    ],
  ])("accepts %s and keeps it unchanged", (_name, input) => {
    expect(progressEntrySchema.parse(input)).toEqual(input);
  });

  it("types the entry", () => {
    const parsed: ProgressEntry = progressEntrySchema.parse(progress());
    expect(parsed.done).toBe(2);
    expect(parsed.resetAt).toBe("2026-12-04T09:00:00.000Z");
  });

  it.each(["item", "done", "lastDoneAt", "resetAt"])(
    "refuses an entry with no %s, even a time that could be null",
    (key) => {
      expect(
        refusedAt(progressEntrySchema, progress({ [key]: undefined })),
      ).toContain(key);
    },
  );

  it.each([0, 1, 7, 1000])("accepts the done count %j", (done) => {
    const input =
      done === 0 ? progress({ done, lastDoneAt: null }) : progress({ done });
    expect(refusedAt(progressEntrySchema, input)).toEqual([]);
  });

  it.each([
    -1,
    1.5,
    "2",
    null,
    true,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
  ])("refuses the done count %j", (done) => {
    expect(refusedAt(progressEntrySchema, progress({ done }))).toEqual([
      "done",
    ]);
  });

  it.each(["lastDoneAt", "resetAt"])(
    "refuses a %s that is not a UTC time",
    (key) => {
      for (const bad of [
        "yesterday",
        "2026-12-04",
        "2026-12-04T08:00:00+10:00",
        1796371200000,
        "",
      ]) {
        expect(
          refusedAt(progressEntrySchema, progress({ [key]: bad })),
        ).toEqual([key]);
      }
    },
  );

  it("refuses a done count of 0 with a done time", () => {
    expect(refusedAt(progressEntrySchema, progress({ done: 0 }))).toEqual([
      "lastDoneAt",
    ]);
  });

  it("refuses a done count above 0 with no done time", () => {
    expect(
      refusedAt(progressEntrySchema, progress({ lastDoneAt: null })),
    ).toEqual(["lastDoneAt"]);
  });

  it("refuses a done time before the reset, even a millisecond before", () => {
    const early = progress({ lastDoneAt: "2026-12-04T08:59:59.999Z" });
    expect(refusedAt(progressEntrySchema, early)).toEqual(["lastDoneAt"]);
  });

  it("compares times, not strings, when the fractions differ", () => {
    const early = progress({
      lastDoneAt: "2026-12-04T08:59:59Z",
      resetAt: "2026-12-04T09:00:00.000Z",
    });
    expect(refusedAt(progressEntrySchema, early)).toEqual(["lastDoneAt"]);
  });

  it("accepts an item id at its limit and refuses one over", () => {
    const at = progress({ item: "a".repeat(LIMITS.slug) });
    expect(refusedAt(progressEntrySchema, at)).toEqual([]);
    const over = progress({ item: "a".repeat(LIMITS.slug + 1) });
    expect(refusedAt(progressEntrySchema, over)).toEqual(["item"]);
  });

  it.each(["Has Space", "", "-lead", 5, null])(
    "refuses the item %j, which is not a slug",
    (item) => {
      expect(refusedAt(progressEntrySchema, progress({ item }))).toEqual([
        "item",
      ]);
    },
  );

  it("refuses an unknown key", () => {
    expect(refusedAt(progressEntrySchema, progress({ total: 3 }))).toEqual([
      "",
    ]);
  });

  it.each([null, undefined, "entry", 5, true, []])(
    "refuses %j, which is not an object",
    (input) => {
      expect(progressEntrySchema.safeParse(input).success).toBe(false);
    },
  );
});
