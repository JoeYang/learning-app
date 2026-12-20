import { describe, expect, it } from "vitest";
import {
  calendar,
  causeBars,
  chain,
  levelBars,
} from "../src/financial-analysts/charts";

const rects = (svg: string) =>
  [
    ...svg.matchAll(
      /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"[^>]*fill="([^"]+)"/g,
    ),
  ].map((m) => ({
    x: Number(m[1]),
    y: Number(m[2]),
    w: Number(m[3]),
    fill: m[4],
  }));
const zeroLine = (svg: string) =>
  Number(/<line x1="([\d.]+)"[^>]*class="soft zero"/.exec(svg)?.[1]);

describe("causeBars: the causes of a change, as bars from zero", () => {
  const rows = [
    { label: "Fewer orders", amount: -1_400_000 },
    { label: "Higher prices", amount: 700_000 },
  ];
  const svg = causeBars({ rows, total: "Sales against plan" });

  it("draws a bar for each cause and one for the total, which is their sum", () => {
    expect(rects(svg)).toHaveLength(3);
    expect(svg).toContain("Sales against plan");
    expect(svg).toContain("−$0.70m");
  });

  it("starts every bar at zero: a loss runs left of it, a gain right, to scale", () => {
    const zero = zeroLine(svg);
    const [loss, gain] = rects(svg);
    expect((loss?.x ?? 0) + (loss?.w ?? 0)).toBeCloseTo(zero, 0);
    expect(gain?.x).toBeCloseTo(zero, 0);
    expect((loss?.w ?? 0) / (gain?.w ?? 1)).toBeCloseTo(2, 1);
    expect(loss?.fill).not.toBe(gain?.fill);
  });

  it("says the same in words, for a screen reader", () => {
    expect(svg).toContain(
      'aria-label="Fewer orders −$1.40m; Higher prices +$0.70m; Sales against plan −$0.70m"',
    );
  });

  it("escapes its labels, and has no id and no marker", () => {
    const odd = causeBars({
      rows: [{ label: 'a<b> & "c"', amount: 1e6 }],
      total: "T",
    });
    expect(odd).toContain("a&lt;b&gt; &amp; &quot;c&quot;");
    expect(odd).not.toMatch(/<marker|\sid=/);
  });

  it("writes the amounts as asked, such as in billions for a real company", () => {
    const real = causeBars({
      rows: [
        { label: "Net earnings", amount: 1_009e6 },
        { label: "Stock", amount: -1_181e6 },
      ],
      total: "Cash",
      show: (a) => `${a < 0 ? "−" : "+"}$${Math.abs(a / 1e9).toFixed(2)}bn`,
    });
    expect(real).toContain("+$1.01bn</text>");
    expect(real).toContain(
      'aria-label="Net earnings +$1.01bn; Stock −$1.18bn; Cash −$0.17bn"',
    );
  });

  it("draws causes that cancel out, with a total of nothing", () => {
    const even = causeBars({
      rows: [
        { label: "Up", amount: 1e6 },
        { label: "Down", amount: -1e6 },
      ],
      total: "Net",
    });
    expect(even).toContain("$0.00m");
    expect(even).not.toContain("NaN");
  });

  it.each([
    ["no causes", []],
    ["only causes of nothing", [{ label: "None", amount: 0 }]],
    ["an amount that is not a number", [{ label: "Bad", amount: NaN }]],
  ])("refuses %s", (_what, bad) => {
    expect(() => causeBars({ rows: bad, total: "T" })).toThrow(RangeError);
  });
});

describe("levelBars: levels from zero, beside a line to compare them with", () => {
  const svg = levelBars({
    rows: [
      { label: "88 cafés", value: 450 },
      { label: "30 cafés", value: 225 },
    ],
    mark: { label: "plan 450", value: 450 },
    unit: "orders a day",
  });

  it("draws the bars to scale from zero, and the line at its own level", () => {
    const [a, b] = rects(svg);
    expect(a?.x).toBe(b?.x);
    expect((a?.w ?? 0) / (b?.w ?? 1)).toBeCloseTo(2, 2);
    const line = Number(
      /<line x1="([\d.]+)"[^>]*class="line mark"/.exec(svg)?.[1],
    );
    expect(line).toBeCloseTo((a?.x ?? 0) + (a?.w ?? 0), 0);
    expect(svg).toContain(
      'aria-label="88 cafés 450 orders a day; 30 cafés 225 orders a day; plan 450"',
    );
  });

  it("writes a level clear of both its bar and the line, whichever ends later", () => {
    const around = levelBars({
      rows: [
        { label: "Over", value: 120 },
        { label: "Under", value: 90 },
      ],
      mark: { label: "last year 100", value: 100 },
      unit: "",
    });
    const line = Number(
      /<line x1="([\d.]+)"[^>]*class="line mark"/.exec(around)?.[1],
    );
    const [over] = rects(around);
    const xOf = (value: string) =>
      Number(
        new RegExp(`<text x="([\\d.]+)"[^>]*>${value}</text>`).exec(
          around,
        )?.[1],
      );
    expect(xOf("120")).toBeGreaterThan((over?.x ?? 0) + (over?.w ?? 0));
    expect(xOf("90")).toBeGreaterThan(line);
    expect(around).toContain('aria-label="Over 120; Under 90; last year 100"');
  });

  it("draws no line when there is nothing to compare with, and writes a level as asked", () => {
    const shares = levelBars({
      rows: [
        { label: "Collecting", value: 40 },
        { label: "Deciding", value: 20 },
      ],
      show: (v) => `${String(v)}%`,
    });
    expect(shares).not.toContain("<line");
    expect(shares).toContain(">40%</text>");
    expect(shares).toContain('aria-label="Collecting 40%; Deciding 20%"');
    const [a, b] = rects(shares);
    expect((a?.w ?? 0) / (b?.w ?? 1)).toBeCloseTo(2, 2);
  });

  it("refuses levels that are all nothing, when no line gives a scale", () => {
    expect(() => levelBars({ rows: [{ label: "a", value: 0 }] })).toThrow(
      RangeError,
    );
  });

  it.each([
    ["no levels", { rows: [], mark: { label: "m", value: 1 }, unit: "u" }],
    [
      "a level below zero",
      {
        rows: [{ label: "a", value: -1 }],
        mark: { label: "m", value: 1 },
        unit: "u",
      },
    ],
    [
      "a line at nothing",
      {
        rows: [{ label: "a", value: 1 }],
        mark: { label: "m", value: 0 },
        unit: "u",
      },
    ],
  ])("refuses %s", (_what, bad) => {
    expect(() => levelBars(bad)).toThrow(RangeError);
  });
});

describe("calendar: days or weeks in rows, each with its work", () => {
  const cells = [
    { when: "Day 1", what: "Flash", tone: "amber" as const },
    { when: "Day 2", what: "Check" },
    { when: "Day 3", what: "Books\nclose", tone: "blue" as const },
  ];
  const svg = calendar({ cells, perRow: 2 });

  it("fills a row, then starts the next, and no two cells overlap", () => {
    const boxes = rects(svg);
    expect(boxes).toHaveLength(3);
    const [a, b, c] = boxes;
    expect(a?.y).toBe(b?.y);
    expect(b?.x).toBeGreaterThanOrEqual((a?.x ?? 0) + (a?.w ?? 0));
    expect(c?.x).toBe(a?.x);
    expect(c?.y).toBeGreaterThan(a?.y ?? 0);
  });

  it("tints a cell by its tone, and leaves one without a tone plain", () => {
    expect(rects(svg).map((r) => r.fill)).toEqual([
      "var(--amber-tint)",
      "var(--paper)",
      "var(--blue-tint)",
    ]);
  });

  it("writes two lines of work as two lines, and as one for a screen reader", () => {
    expect(svg).toContain(">Books</text>");
    expect(svg).toContain(">close</text>");
    expect(svg).toContain(
      'aria-label="Day 1 Flash; Day 2 Check; Day 3 Books close"',
    );
  });

  it.each([
    ["no cells", { cells: [], perRow: 5 }],
    ["rows of nothing", { cells, perRow: 0 }],
    [
      "words that are wider than the cell",
      { cells: [{ when: "Day 1", what: "Reconciliation of all" }], perRow: 5 },
    ],
    [
      "more than two lines",
      { cells: [{ when: "Day 1", what: "a\nb\nc" }], perRow: 5 },
    ],
  ])("refuses %s", (_what, bad) => {
    expect(() => calendar(bad)).toThrow(RangeError);
  });
});

describe("chain: boxes from top to bottom, joined by arrows that say what passes", () => {
  const boxes = [
    { title: "Profit statement", lines: ["Net profit $0.94m"] },
    { title: "Cash flow", lines: ["Starts at net profit", "Ends at −$2.10m"] },
  ];
  const svg = chain({ boxes, links: ["net profit"] });

  it("stacks the boxes, with room for an arrow and its words between them", () => {
    const [a, b] = rects(svg);
    expect(a?.x).toBe(b?.x);
    const heights = [...svg.matchAll(/ height="([\d.]+)" rx/g)].map((m) =>
      Number(m[1]),
    );
    expect(b?.y).toBeGreaterThan((a?.y ?? 0) + (heights[0] ?? 0) + 20);
    expect(svg).toContain(">net profit</text>");
  });

  it("says the same in words, and has no id and no marker", () => {
    expect(svg).toContain(
      'aria-label="Profit statement: Net profit $0.94m; then net profit; Cash flow: Starts at net profit, Ends at −$2.10m"',
    );
    expect(svg).not.toMatch(/<marker|\sid=/);
  });

  it.each([
    ["one box", { boxes: boxes.slice(0, 1), links: [] }],
    ["a missing link", { boxes, links: [] }],
    ["a link too many", { boxes, links: ["a", "b"] }],
  ])("refuses %s", (_what, bad) => {
    expect(() => chain(bad)).toThrow(RangeError);
  });
});
