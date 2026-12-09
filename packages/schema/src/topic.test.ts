import { describe, expect, expectTypeOf, it } from "vitest";
import { LIMITS, TOPIC_MAX_BYTES } from "./common";
import {
  SCREENS,
  phaseSchema,
  topicSchema,
  type Phase,
  type Screen,
  type Topic,
} from "./topic";

const phase = (over: object = {}) => ({
  title: "The basics",
  items: ["java-observer-1", "java-observer-2"],
  ...over,
});
const topic = (over: object = {}) => ({
  id: "java-design-patterns",
  version: 1,
  title: "Java design patterns",
  summary: "The patterns that show up in most Java code, one at a time.",
  screen: "phone",
  phases: [phase(), phase({ title: "Going further", items: ["sql-joins-2"] })],
  ...over,
});
/** A list of n phases with no item id in common, `per` items in each. */
const phases = (n: number, per = 1) =>
  Array.from({ length: n }, (_, p) =>
    phase({
      title: `Phase ${String(p)}`,
      items: Array.from(
        { length: per },
        (_, i) => `item-${String(p)}-${String(i)}`,
      ),
    }),
  );

/** The dotted paths of every issue, or [] when the input is accepted. */
function refusedAt(input: unknown): string[] {
  const r = topicSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
}

describe("SCREENS", () => {
  it("lists phone and desktop", () => {
    expect(SCREENS).toEqual(["phone", "desktop"]);
  });
});

describe("topicSchema: valid topics", () => {
  it.each([
    ["a phone topic", topic()],
    ["a desktop topic", topic({ screen: "desktop" })],
    [
      "a topic with one phase of one item",
      topic({ phases: [phase({ items: ["a"] })] }),
    ],
    ["a topic with a one-letter id", topic({ id: "a" })],
  ])("accepts %s and keeps it unchanged", (_name, input) => {
    expect(topicSchema.parse(input)).toEqual(input);
  });

  it("keeps the order of the phases and of the items", () => {
    const parsed = topicSchema.parse(topic());
    expect(parsed.phases.map((p) => p.title)).toEqual([
      "The basics",
      "Going further",
    ]);
    expect(parsed.phases[0]?.items).toEqual([
      "java-observer-1",
      "java-observer-2",
    ]);
  });

  it("does not change its input", () => {
    const input = topic();
    const before = structuredClone(input);
    topicSchema.parse(input);
    expect(input).toEqual(before);
  });

  it("types the topic, its phases and its screen", () => {
    const parsed: Topic = topicSchema.parse(topic());
    const first: Phase | undefined = parsed.phases[0];
    const screen: Screen = parsed.screen;
    expect(first?.items[0]).toBe("java-observer-1");
    expect(screen).toBe("phone");
    expectTypeOf<Screen>().toEqualTypeOf<"phone" | "desktop">();
  });

  it("checks a phase on its own", () => {
    expect(phaseSchema.safeParse(phase()).success).toBe(true);
    expect(phaseSchema.safeParse(phase({ items: [] })).success).toBe(false);
  });
});

describe("topicSchema: required fields", () => {
  it.each(["id", "version", "title", "summary", "screen", "phases"])(
    "refuses a topic with no %s",
    (key) => {
      expect(refusedAt({ ...topic(), [key]: undefined })).toEqual([key]);
    },
  );

  it.each(["title", "items"])("refuses a phase with no %s", (key) => {
    expect(refusedAt(topic({ phases: [phase({ [key]: undefined })] }))).toEqual(
      [`phases.0.${key}`],
    );
  });
});

describe("topicSchema: id", () => {
  it.each(["Has Space", "UPPER", "-lead", "trail-", "two--hyphens", "", "a_b"])(
    "refuses the id %j, which is not a slug",
    (id) => {
      expect(refusedAt(topic({ id }))).toEqual(["id"]);
    },
  );

  it.each([1, null, {}, ["a"]])(
    "refuses the id %j, which is not a string",
    (id) => {
      expect(refusedAt(topic({ id }))).toEqual(["id"]);
    },
  );

  it("accepts an id at its limit and refuses one over", () => {
    expect(refusedAt(topic({ id: "a".repeat(LIMITS.slug) }))).toEqual([]);
    expect(refusedAt(topic({ id: "a".repeat(LIMITS.slug + 1) }))).toEqual([
      "id",
    ]);
  });
});

describe("topicSchema: version", () => {
  it.each([1, 2, 41])("accepts the version %j", (version) => {
    expect(refusedAt(topic({ version }))).toEqual([]);
  });

  it.each([0, -1, 1.5, "1", null, Number.NaN, Number.POSITIVE_INFINITY])(
    "refuses the version %j",
    (version) => {
      expect(refusedAt(topic({ version }))).toEqual(["version"]);
    },
  );
});

describe("topicSchema: screen", () => {
  it.each(["phone", "desktop"])("accepts the screen %s", (screen) => {
    expect(refusedAt(topic({ screen }))).toEqual([]);
  });

  it.each(["tablet", "Phone", "DESKTOP", "", " phone", null, 1, ["phone"]])(
    "refuses the screen %j",
    (screen) => {
      expect(refusedAt(topic({ screen }))).toEqual(["screen"]);
    },
  );
});

describe("topicSchema: title and summary", () => {
  it.each([
    ["title", LIMITS.title, (s: string) => topic({ title: s }), "title"],
    [
      "summary",
      LIMITS.summary,
      (s: string) => topic({ summary: s }),
      "summary",
    ],
    [
      "phase title",
      LIMITS.title,
      (s: string) => topic({ phases: [phase({ title: s })] }),
      "phases.0.title",
    ],
  ])(
    "a %s at its limit passes and one over is refused",
    (_name, max, make, path) => {
      expect(refusedAt(make("a".repeat(max)))).toEqual([]);
      expect(refusedAt(make("a".repeat(max + 1)))).toEqual([path]);
    },
  );

  it.each([
    ["title", (s: string) => topic({ title: s }), "title"],
    ["summary", (s: string) => topic({ summary: s }), "summary"],
    [
      "phase title",
      (s: string) => topic({ phases: [phase({ title: s })] }),
      "phases.0.title",
    ],
  ])("refuses an empty or blank %s", (_name, make, path) => {
    expect(refusedAt(make(""))).toEqual([path]);
    expect(refusedAt(make("   "))).toEqual([path]);
  });

  it.each([1, null, true, ["x"], {}])("refuses a title that is %j", (title) => {
    expect(refusedAt(topic({ title }))).toEqual(["title"]);
  });
});

describe("topicSchema: phases", () => {
  it("refuses a topic with no phase", () => {
    expect(refusedAt(topic({ phases: [] }))).toEqual(["phases"]);
  });

  it("refuses an empty phase and says which", () => {
    expect(
      refusedAt(topic({ phases: [phase(), phase({ items: [] })] })),
    ).toEqual(["phases.1.items"]);
  });

  it.each([null, "phases", 5, {}, true])(
    "refuses phases that are %j",
    (value) => {
      expect(refusedAt(topic({ phases: value }))).toEqual(["phases"]);
    },
  );

  it.each([null, "phase", 5, [], true])(
    "refuses a phase that is %j",
    (value) => {
      expect(refusedAt(topic({ phases: [value] }))).toEqual(["phases.0"]);
    },
  );

  it.each([null, "java-observer-1", 5, {}, true])(
    "refuses items that are %j",
    (items) => {
      expect(refusedAt(topic({ phases: [phase({ items })] }))).toEqual([
        "phases.0.items",
      ]);
    },
  );

  it.each([
    ["a name that is not a slug", "Has Space"],
    ["an empty string", ""],
    ["a number", 5],
    ["null", null],
    ["an object", { id: "a" }],
  ])("refuses an item id that is %s", (_name, id) => {
    expect(
      refusedAt(topic({ phases: [phase({ items: ["ok-1", id] })] })),
    ).toEqual(["phases.0.items.1"]);
  });

  it("accepts an item id at its limit and refuses one over", () => {
    const one = (id: string) => topic({ phases: [phase({ items: [id] })] });
    expect(refusedAt(one("a".repeat(LIMITS.slug)))).toEqual([]);
    expect(refusedAt(one("a".repeat(LIMITS.slug + 1)))).toEqual([
      "phases.0.items.0",
    ]);
  });

  it("accepts the most phases and refuses one more", () => {
    expect(refusedAt(topic({ phases: phases(LIMITS.phasesMax) }))).toEqual([]);
    expect(refusedAt(topic({ phases: phases(LIMITS.phasesMax + 1) }))).toEqual([
      "phases",
    ]);
  });

  it("accepts the most items in a phase and refuses one more", () => {
    expect(
      refusedAt(topic({ phases: phases(1, LIMITS.phaseItemsMax) })),
    ).toEqual([]);
    expect(
      refusedAt(topic({ phases: phases(1, LIMITS.phaseItemsMax + 1) })),
    ).toEqual(["phases.0.items"]);
  });

  it("accepts the largest topic, so that its size is bounded", () => {
    const biggest = topic({
      phases: phases(LIMITS.phasesMax, LIMITS.phaseItemsMax),
    });
    expect(refusedAt(biggest)).toEqual([]);
    expect(JSON.stringify(biggest).length).toBeLessThan(100_000);
  });
});

describe("TOPIC_MAX_BYTES", () => {
  it("holds the largest topic there can be, written with two-space indents", () => {
    // Every text at its longest, of a character that JSON writes as six bytes (\u0001),
    // and every id at its longest: the most bytes a topic that passes can take.
    const wide = (n: number) => "\u0001".repeat(n);
    const id = (p: number, i: number) =>
      `p${String(p)}-i${String(i)}-`.padEnd(LIMITS.slug, "x");
    const biggest = topic({
      title: wide(LIMITS.title),
      summary: wide(LIMITS.summary),
      phases: Array.from({ length: LIMITS.phasesMax }, (_, p) => ({
        title: wide(LIMITS.title),
        items: Array.from({ length: LIMITS.phaseItemsMax }, (_, i) => id(p, i)),
      })),
    });
    expect(refusedAt(biggest)).toEqual([]);
    const bytes = Buffer.byteLength(JSON.stringify(biggest, null, 2));
    expect(bytes).toBeGreaterThan(64 * 1024);
    expect(bytes).toBeLessThan(TOPIC_MAX_BYTES);
  });
});

describe("topicSchema: an item id twice", () => {
  it("refuses an id repeated in one phase, on the place of the repeat", () => {
    const input = topic({ phases: [phase({ items: ["a-1", "b-1", "a-1"] })] });
    expect(refusedAt(input)).toEqual(["phases.0.items.2"]);
  });

  it("refuses an id repeated in a later phase, on the place of the repeat", () => {
    const input = topic({
      phases: [
        phase({ items: ["a-1", "b-1"] }),
        phase({ title: "More", items: ["c-1", "b-1"] }),
      ],
    });
    expect(refusedAt(input)).toEqual(["phases.1.items.1"]);
  });

  it("names every repeat, not only the first", () => {
    const input = topic({
      phases: [
        phase({ items: ["a-1", "b-1"] }),
        phase({ title: "More", items: ["a-1", "b-1"] }),
      ],
    });
    expect(refusedAt(input)).toEqual(["phases.1.items.0", "phases.1.items.1"]);
  });

  it("gives a message that names the id", () => {
    const r = topicSchema.safeParse(
      topic({ phases: [phase({ items: ["a-1", "a-1"] })] }),
    );
    expect(r.error?.issues[0]?.message).toContain("a-1");
  });

  it("accepts different ids in different phases", () => {
    expect(
      refusedAt(
        topic({
          phases: [
            phase({ items: ["a-1"] }),
            phase({ title: "B", items: ["a-2"] }),
          ],
        }),
      ),
    ).toEqual([]);
  });
});

describe("topicSchema: malformed input", () => {
  it("refuses an unknown key on the topic and on a phase", () => {
    expect(refusedAt(topic({ extra: 1 }))).toEqual([""]);
    expect(refusedAt(topic({ phases: [phase({ extra: 1 })] }))).toEqual([
      "phases.0",
    ]);
  });

  it("refuses the keys of an item that a topic does not have", () => {
    expect(refusedAt(topic({ track: "Java", minutes: 10 }))).toEqual([""]);
  });

  it.each([null, undefined, "topic", 5, true, []])(
    "refuses %j, which is not an object",
    (input) => {
      expect(topicSchema.safeParse(input).success).toBe(false);
    },
  );

  it("reports a bad field of a topic that also repeats an id", () => {
    const paths = refusedAt(
      topic({ version: 0, phases: [phase({ items: ["a-1", "a-1"] })] }),
    );
    expect(paths).toContain("version");
  });
});
