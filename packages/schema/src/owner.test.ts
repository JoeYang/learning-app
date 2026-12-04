import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  OWNER_TOKEN_HEADER,
  RESULTS_PAGE_MAX,
  SPEECH_MAX_CHARS,
  SPEECH_VOICES,
  ownerItemSchema,
  ownerItemsSchema,
  resultsCursorSchema,
  resultsPageSchema,
  resultsQuerySchema,
  setFeedAnswerSchema,
  setFeedInputSchema,
  type OwnerItem,
  type ResultsPage,
  type SetFeedInput,
} from "./owner";

const event = (over: object = {}) => ({
  id: randomUUID(),
  type: "done",
  item: "java-observer-1",
  session: randomUUID(),
  at: "2026-12-04T09:29:41.000Z",
  received: "2026-12-04T09:30:00.123Z",
  data: {},
  ...over,
});
const entry = (over: object = {}) => ({
  item: "java-observer-1",
  rank: 1,
  why: "You are due for it.",
  warmup: [],
  ...over,
});
const scores = (over: object = {}) => ({
  answers: 12,
  correct: 9,
  firstTryCorrect: 7,
  sessions: 3,
  done: 2,
  lastRating: "about-right",
  ...over,
});
const ownerItem = (over: object = {}) => ({
  id: "java-observer-1",
  version: 2,
  title: "The Observer pattern",
  track: "Java design patterns",
  kind: "deck",
  retired: false,
  publishedAt: "2026-12-04T08:00:00.000Z",
  retiredAt: null,
  firstStudiedAt: "2026-12-04T09:30:00.123Z",
  lastStudiedAt: "2026-12-05T09:30:00.123Z",
  scores: scores(),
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

describe("the owner constants", () => {
  it("names the header, the page size and the speech cap", () => {
    expect(OWNER_TOKEN_HEADER).toBe("x-owner-token");
    expect(RESULTS_PAGE_MAX).toBe(500);
    expect(SPEECH_MAX_CHARS).toBe(3000);
  });

  it("lists a short set of voices, with no duplicate, the first being the default", () => {
    expect(SPEECH_VOICES.length).toBeGreaterThanOrEqual(2);
    expect(SPEECH_VOICES.length).toBeLessThanOrEqual(10);
    expect(new Set(SPEECH_VOICES).size).toBe(SPEECH_VOICES.length);
    for (const voice of SPEECH_VOICES) {
      expect(voice).toMatch(/^[A-Z][a-z]+$/);
    }
  });
});

describe("resultsQuerySchema", () => {
  it("takes nothing, a since time, a cursor, or both", () => {
    const after = "2026-12-04T09:30:00.123Z#" + randomUUID();
    expect(resultsQuerySchema.safeParse({}).success).toBe(true);
    expect(
      resultsQuerySchema.safeParse({ since: "2026-12-04T00:00:00Z" }).success,
    ).toBe(true);
    expect(resultsQuerySchema.safeParse({ after }).success).toBe(true);
    expect(
      resultsQuerySchema.safeParse({ since: "2026-12-04T00:00:00Z", after })
        .success,
    ).toBe(true);
  });

  it("refuses a since that is not a UTC time, and a cursor that is not one", () => {
    expect(refusedAt(resultsQuerySchema, { since: "yesterday" })).toEqual([
      "since",
    ]);
    expect(
      refusedAt(resultsQuerySchema, { since: "2026-12-04T00:00:00+10:00" }),
    ).toEqual(["since"]);
    expect(refusedAt(resultsQuerySchema, { after: "abc" })).toEqual(["after"]);
    expect(refusedAt(resultsQuerySchema, { after: "" })).toEqual(["after"]);
  });

  it("refuses an unknown key", () => {
    expect(refusedAt(resultsQuerySchema, { limit: "5" })).toEqual([""]);
  });
});

describe("resultsCursorSchema", () => {
  it("is the sort key of an event: its received time, a #, and its id", () => {
    expect(
      resultsCursorSchema.safeParse(`2026-12-04T09:30:00.123Z#${randomUUID()}`)
        .success,
    ).toBe(true);
  });

  it.each([
    ["no id", "2026-12-04T09:30:00.123Z#"],
    ["no time", `#${randomUUID()}`],
    ["a time without milliseconds", `2026-12-04T09:30:00Z#${randomUUID()}`],
    ["an id that is not a UUID", "2026-12-04T09:30:00.123Z#abc"],
    ["a trailing line", `2026-12-04T09:30:00.123Z#${randomUUID()}\n`],
  ])("refuses %s", (_name, text) => {
    expect(resultsCursorSchema.safeParse(text).success).toBe(false);
  });
});

describe("resultsPageSchema", () => {
  it("takes events and a cursor for the next page", () => {
    const page: ResultsPage = resultsPageSchema.parse({
      events: [
        event(),
        event({ type: "rating", data: { rating: "too-easy" } }),
      ],
      next: `2026-12-04T09:30:00.123Z#${randomUUID()}`,
    });
    expect(page.events).toHaveLength(2);
  });

  it("takes an empty page whose next is null", () => {
    expect(
      resultsPageSchema.safeParse({ events: [], next: null }).success,
    ).toBe(true);
  });

  it("holds at most 500 events", () => {
    const events = (n: number) => Array.from({ length: n }, () => event());
    expect(
      resultsPageSchema.safeParse({
        events: events(RESULTS_PAGE_MAX),
        next: null,
      }).success,
    ).toBe(true);
    expect(
      refusedAt(resultsPageSchema, {
        events: events(RESULTS_PAGE_MAX + 1),
        next: null,
      }),
    ).toEqual(["events"]);
  });

  it("refuses an event with no received time, a missing next and an unknown key", () => {
    expect(
      refusedAt(resultsPageSchema, {
        events: [event({ received: undefined })],
        next: null,
      }),
    ).toEqual(["events.0.received"]);
    expect(refusedAt(resultsPageSchema, { events: [] })).toEqual(["next"]);
    expect(
      refusedAt(resultsPageSchema, { events: [], next: null, more: 1 }),
    ).toEqual([""]);
  });
});

describe("setFeedInputSchema", () => {
  it("takes a version and the entries, with the rules of the feed", () => {
    const input: SetFeedInput = setFeedInputSchema.parse({
      version: 4,
      entries: [entry(), entry({ item: "java-factory-1", rank: 2 })],
    });
    expect(input.version).toBe(4);
  });

  it("takes version 0 and no entries: the first feed, or an empty one", () => {
    expect(
      setFeedInputSchema.safeParse({ version: 0, entries: [] }).success,
    ).toBe(true);
  });

  it("keeps the feed's rules: unique ranks and items, a warm-up of another item", () => {
    expect(
      refusedAt(setFeedInputSchema, {
        version: 1,
        entries: [entry(), entry({ item: "b-1" })],
      }),
    ).toEqual(["entries"]);
    expect(
      refusedAt(setFeedInputSchema, {
        version: 1,
        entries: [entry(), entry({ rank: 2 })],
      }),
    ).toEqual(["entries"]);
    expect(
      refusedAt(setFeedInputSchema, {
        version: 1,
        entries: [entry({ warmup: [{ item: "java-observer-1", q: "obs-1" }] })],
      }),
    ).toEqual(["entries.0.warmup"]);
  });

  it("refuses a negative or fractional version, a missing key and lastFetchedAt", () => {
    expect(refusedAt(setFeedInputSchema, { version: -1, entries: [] })).toEqual(
      ["version"],
    );
    expect(
      refusedAt(setFeedInputSchema, { version: 1.5, entries: [] }),
    ).toEqual(["version"]);
    expect(refusedAt(setFeedInputSchema, { entries: [] })).toEqual(["version"]);
    expect(refusedAt(setFeedInputSchema, { version: 1 })).toEqual(["entries"]);
    expect(
      refusedAt(setFeedInputSchema, {
        version: 1,
        entries: [],
        lastFetchedAt: null,
      }),
    ).toEqual([""]);
  });
});

describe("setFeedAnswerSchema", () => {
  it("answers the new version, which is 1 or more", () => {
    expect(setFeedAnswerSchema.safeParse({ version: 5 }).success).toBe(true);
    expect(refusedAt(setFeedAnswerSchema, { version: 0 })).toEqual(["version"]);
    expect(refusedAt(setFeedAnswerSchema, { version: 5, x: 1 })).toEqual([""]);
  });
});

describe("ownerItemSchema and ownerItemsSchema", () => {
  it("takes an item with its four times and its scores", () => {
    const item: OwnerItem = ownerItemSchema.parse(ownerItem());
    expect(item.scores.answers).toBe(12);
    expect(item.scores.lastRating).toBe("about-right");
  });

  it("takes an item that nobody has studied: its times and its rating are null", () => {
    expect(
      ownerItemSchema.safeParse(
        ownerItem({
          firstStudiedAt: null,
          lastStudiedAt: null,
          scores: scores({
            answers: 0,
            correct: 0,
            firstTryCorrect: 0,
            sessions: 0,
            done: 0,
            lastRating: null,
          }),
        }),
      ).success,
    ).toBe(true);
  });

  it("marks a retired item, and its time", () => {
    const retired = ownerItem({
      retired: true,
      retiredAt: "2026-12-06T01:00:00.000Z",
    });
    expect(ownerItemSchema.parse(retired).retired).toBe(true);
  });

  it("refuses a retired item with no retiredAt, and a live one that has it", () => {
    expect(refusedAt(ownerItemSchema, ownerItem({ retired: true }))).toEqual([
      "retiredAt",
    ]);
    expect(
      refusedAt(
        ownerItemSchema,
        ownerItem({ retiredAt: "2026-12-06T01:00:00.000Z" }),
      ),
    ).toEqual(["retiredAt"]);
  });

  it("refuses more answers than correct, a bad kind, a missing time and an unknown key", () => {
    expect(
      refusedAt(
        ownerItemSchema,
        ownerItem({ scores: scores({ correct: 13 }) }),
      ),
    ).toEqual(["scores.correct"]);
    expect(
      refusedAt(
        ownerItemSchema,
        ownerItem({ scores: scores({ firstTryCorrect: 10 }) }),
      ),
    ).toEqual(["scores.firstTryCorrect"]);
    expect(refusedAt(ownerItemSchema, ownerItem({ kind: "video" }))).toEqual([
      "kind",
    ]);
    expect(
      refusedAt(ownerItemSchema, ownerItem({ publishedAt: undefined })),
    ).toEqual(["publishedAt"]);
    expect(refusedAt(ownerItemSchema, ownerItem({ extra: 1 }))).toEqual([""]);
    expect(
      refusedAt(
        ownerItemSchema,
        ownerItem({ scores: scores({ lastRating: "ok" }) }),
      ),
    ).toEqual(["scores.lastRating"]);
  });

  it("lists items, possibly none", () => {
    expect(ownerItemsSchema.safeParse({ items: [] }).success).toBe(true);
    expect(
      ownerItemsSchema.safeParse({
        items: [ownerItem(), ownerItem({ id: "b-1" })],
      }).success,
    ).toBe(true);
    expect(refusedAt(ownerItemsSchema, {})).toEqual(["items"]);
  });
});
