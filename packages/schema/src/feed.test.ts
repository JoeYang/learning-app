import { describe, expect, it } from "vitest";
import { LIMITS } from "./common";
import { feedEntrySchema, feedSchema, type Feed, type FeedEntry } from "./feed";

const entry = (over: object = {}) => ({
  item: "java-observer-1",
  rank: 1,
  why: "You missed two questions on the Observer pattern yesterday.",
  warmup: [
    { item: "java-strategy-1", q: "str-2" },
    { item: "java-strategy-1", q: "str-3" },
  ],
  ...over,
});
const feed = (over: object = {}) => ({
  version: 41,
  entries: [entry(), entry({ item: "sql-joins-2", rank: 2, warmup: [] })],
  lastFetchedAt: "2026-12-04T08:00:00.000Z",
  ...over,
});
/** Entries that differ in item and rank, so that only their count matters. */
const entries = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    entry({ item: `item-${String(i)}`, rank: i + 1, warmup: [] }),
  );

/** The dotted paths of every issue, or [] when the input is accepted. */
function refusedAt(input: unknown): string[] {
  const r = feedSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
}

describe("feedSchema: valid feeds", () => {
  it.each([
    ["a feed with entries", feed()],
    [
      "an empty feed that nobody has fetched",
      feed({ version: 0, entries: [], lastFetchedAt: null }),
    ],
    [
      "a feed fetched at a time",
      feed({ lastFetchedAt: "2026-12-04T08:00:00Z" }),
    ],
  ])("accepts %s", (_name, input) => {
    expect(feedSchema.parse(input)).toEqual(input);
  });

  it("types the feed and its entries", () => {
    const parsed: Feed = feedSchema.parse(feed());
    const first: FeedEntry | undefined = parsed.entries[0];
    expect(first?.warmup[0]?.q).toBe("str-2");
    expect(parsed.lastFetchedAt).not.toBeNull();
  });
});

describe("feedSchema: required fields", () => {
  it.each(["version", "entries", "lastFetchedAt"])(
    "refuses a feed with no %s",
    (key) => {
      expect(refusedAt({ ...feed(), [key]: undefined })).toEqual([key]);
    },
  );

  it.each(["item", "rank", "why", "warmup"])(
    "refuses an entry with no %s",
    (key) => {
      expect(
        refusedAt(feed({ entries: [entry({ [key]: undefined })] })),
      ).toEqual([`entries.0.${key}`]);
    },
  );

  it.each(["item", "q"])("refuses a warm-up with no %s", (key) => {
    const warmup = [{ item: "java-strategy-1", q: "str-2", [key]: undefined }];
    expect(refusedAt(feed({ entries: [entry({ warmup })] }))).toEqual([
      `entries.0.warmup.0.${key}`,
    ]);
  });

  it.each([
    ["not ISO", "yesterday"],
    ["a date only", "2026-12-04"],
    ["an offset", "2026-12-04T08:00:00+10:00"],
    ["a number", 1796371200000],
  ])("refuses a lastFetchedAt that is %s", (_name, lastFetchedAt) => {
    expect(refusedAt(feed({ lastFetchedAt }))).toEqual(["lastFetchedAt"]);
  });
});

describe("feedSchema: version and rank", () => {
  it.each([0, 1, 41])("accepts the version %j", (version) => {
    expect(refusedAt(feed({ version }))).toEqual([]);
  });

  it.each([-1, 1.5, "41", null])("refuses the version %j", (version) => {
    expect(refusedAt(feed({ version }))).toEqual(["version"]);
  });

  it.each([0, -1, 1.5, "1", null])("refuses the rank %j", (rank) => {
    expect(refusedAt(feed({ entries: [entry({ rank })] }))).toEqual([
      "entries.0.rank",
    ]);
  });
});

describe("feedSchema: edge rules", () => {
  it("refuses a duplicate rank", () => {
    const dup = [entry(), entry({ item: "sql-joins-2", rank: 1 })];
    expect(refusedAt(feed({ entries: dup }))).toEqual(["entries"]);
  });

  it("refuses a duplicate item", () => {
    const dup = [entry(), entry({ rank: 2 })];
    expect(refusedAt(feed({ entries: dup }))).toEqual(["entries"]);
  });

  it("accepts ranks that are not next to each other", () => {
    const gap = [entry({ rank: 3 }), entry({ item: "sql-joins-2", rank: 9 })];
    expect(refusedAt(feed({ entries: gap }))).toEqual([]);
  });

  it("refuses a warm-up from the entry's own item", () => {
    const own = entry({ warmup: [{ item: "java-observer-1", q: "obs-3" }] });
    expect(refusedAt(feed({ entries: [own] }))).toEqual(["entries.0.warmup"]);
  });

  it("accepts a warm-up from another entry's item", () => {
    const other = entry({
      item: "sql-joins-2",
      rank: 2,
      warmup: [{ item: "java-observer-1", q: "obs-3" }],
    });
    expect(refusedAt(feed({ entries: [entry(), other] }))).toEqual([]);
  });

  it("accepts 5 warm-up questions and refuses 6", () => {
    const warm = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        item: "java-strategy-1",
        q: `q-${String(i)}`,
      }));
    expect(
      refusedAt(feed({ entries: [entry({ warmup: warm(LIMITS.warmupMax) })] })),
    ).toEqual([]);
    expect(
      refusedAt(
        feed({ entries: [entry({ warmup: warm(LIMITS.warmupMax + 1) })] }),
      ),
    ).toEqual(["entries.0.warmup"]);
  });

  it("accepts 50 entries and refuses 51", () => {
    expect(
      refusedAt(feed({ entries: entries(LIMITS.feedEntriesMax) })),
    ).toEqual([]);
    expect(
      refusedAt(feed({ entries: entries(LIMITS.feedEntriesMax + 1) })),
    ).toEqual(["entries"]);
  });

  it.each([
    ["why", LIMITS.feedWhy, (s: string) => entry({ why: s }), "entries.0.why"],
    ["item", LIMITS.slug, (s: string) => entry({ item: s }), "entries.0.item"],
    [
      "warm-up item",
      LIMITS.slug,
      (s: string) => entry({ warmup: [{ item: s, q: "q-1" }] }),
      "entries.0.warmup.0.item",
    ],
    [
      "warm-up q",
      LIMITS.slug,
      (s: string) => entry({ warmup: [{ item: "java-strategy-1", q: s }] }),
      "entries.0.warmup.0.q",
    ],
  ])(
    "a %s at its limit passes and one over is refused",
    (_name, max, make, path) => {
      expect(refusedAt(feed({ entries: [make("a".repeat(max))] }))).toEqual([]);
      expect(refusedAt(feed({ entries: [make("a".repeat(max + 1))] }))).toEqual(
        [path],
      );
    },
  );

  it.each(["", "   "])("refuses a blank why %j", (why) => {
    expect(refusedAt(feed({ entries: [entry({ why })] }))).toEqual([
      "entries.0.why",
    ]);
  });
});

describe("feedSchema: malformed input", () => {
  it("refuses an unknown key on the feed, on an entry and on a warm-up", () => {
    expect(refusedAt(feed({ extra: 1 }))).toEqual([""]);
    expect(refusedAt(feed({ entries: [entry({ extra: 1 })] }))).toEqual([
      "entries.0",
    ]);
    const warmup = [{ item: "java-strategy-1", q: "str-2", extra: 1 }];
    expect(refusedAt(feed({ entries: [entry({ warmup })] }))).toEqual([
      "entries.0.warmup.0",
    ]);
  });

  it.each([null, undefined, "feed", 5, true, []])(
    "refuses %j, which is not an object",
    (input) => {
      expect(feedSchema.safeParse(input).success).toBe(false);
    },
  );

  it("refuses entries that are not a list", () => {
    expect(refusedAt(feed({ entries: {} }))).toEqual(["entries"]);
  });

  it("checks an entry on its own", () => {
    expect(feedEntrySchema.safeParse(entry()).success).toBe(true);
    expect(feedEntrySchema.safeParse(entry({ rank: 0 })).success).toBe(false);
  });
});
