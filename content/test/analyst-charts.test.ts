import { describe, expect, it } from "vitest";
import { causeBars, levelBars } from "../src/financial-analysts/charts";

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
