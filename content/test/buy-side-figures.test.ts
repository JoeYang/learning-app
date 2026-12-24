import { describe, expect, it } from "vitest";
import {
  ORDER,
  aud,
  impactBps,
  shortfall,
  type Order,
  ARBITRAGE,
} from "../src/buy-side-desk/book";
import {
  LOOP,
  impactCurve,
  riskReturnHistogram,
  loopDrawing,
  paperGainSteps,
  correlationFloor,
  arbitrageBasisChart,
  PRACTICE_PIECES,
  practicePiecesDrawing,
} from "../src/buy-side-desk/figures";
import { SERIES, drawdowns } from "../src/buy-side-desk/series";

const CLASH = /\sid=|<marker|<defs|url\(#/;
const SHARES = [0.01, 0.04, 0.1, 0.25];

const widthOf = (svg: string) => Number(/viewBox="0 0 (\d+) /.exec(svg)?.[1]);
const fontSizes = (svg: string) =>
  [...svg.matchAll(/font-size:([\d.]+)px/g)].map((m) => Number(m[1]));
const texts = (svg: string) =>
  [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);

describe.each([
  ["the square-root curve", impactCurve(0.02, SHARES)],
  ["the steps of the paper gain", paperGainSteps(ORDER)],
])("%s, on a phone", (_name, svg) => {
  it("is a phone wide, with a title, and no id that two drawings could share", () => {
    expect(widthOf(svg)).toBe(340);
    expect(svg).toMatch(/^<svg [^>]*role="img"[^>]*><title>[^<]+<\/title>/);
    expect(svg).not.toMatch(CLASH);
  });

  it("has no text too small to read, and styles every text itself", () => {
    const sizes = fontSizes(svg);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
    expect(sizes).toHaveLength(texts(svg).length);
  });

  it("writes its labels in the text colour and draws its data in one hue", () => {
    for (const m of svg.matchAll(/<text [^>]*style="([^"]*)"/g)) {
      expect(m[1]).toContain("fill:var(--ink)");
    }
    const hues = new Set(
      [...svg.matchAll(/var\(--(blue|amber|green|red)\)/g)].map((m) => m[1]),
    );
    expect([...hues]).toEqual(["blue"]);
  });
});

describe("the square-root curve", () => {
  const svg = impactCurve(0.02, SHARES);

  it("labels each point with its share and the impact the book gives it", () => {
    for (const s of SHARES) {
      const bps = Math.round(impactBps(0.02, s));
      expect(texts(svg)).toContain(`${String(s * 100)}%: ${String(bps)} bps`);
    }
  });

  it("puts each point higher than the one before, to the right of it", () => {
    const dots = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map(
      (m) => [Number(m[1]), Number(m[2])] as const,
    );
    expect(dots).toHaveLength(4);
    expect([...dots].sort((a, b) => a[0] - b[0])).toEqual(dots);
    expect([...dots].sort((a, b) => b[1] - a[1])).toEqual(dots);
  });

  it.each([
    ["no points", 0.02, []],
    ["a share above the axis", 0.02, [0.5]],
    ["a share of nothing", 0.02, [0]],
    ["a share that is no number", 0.02, [NaN]],
    ["a volatility of zero", 0, SHARES],
  ])("refuses %s", (_what, volatility, shares) => {
    expect(() => impactCurve(volatility, shares)).toThrow(RangeError);
  });
});

describe("where the paper gain went", () => {
  const svg = paperGainSteps(ORDER);
  const s = shortfall(ORDER);
  const bars = [
    ...svg.matchAll(
      /<rect data-bar="(\w+)" x="([\d.]+)"[^>]*width="([\d.]+)"/g,
    ),
  ].map((m) => ({ name: m[1], x: Number(m[2]), w: Number(m[3]) }));

  it("names each step and writes the book's amount beside it", () => {
    expect(texts(svg)).toEqual([
      `Paper gain ${aud(s.paper)}`,
      `Delay ${aud(-s.delay.dollars)}`,
      `Impact ${aud(-s.impact.dollars)}`,
      `Not filled ${aud(-s.opportunity.dollars)}`,
      `Commission ${aud(-s.commission.dollars)}`,
      `Real gain ${aud(s.real)}`,
    ]);
  });

  it("takes each loss off where the one before it ended, down to the real gain", () => {
    const [paper, ...rest] = bars;
    let end = (paper?.x ?? 0) + (paper?.w ?? 0);
    for (const loss of rest.slice(0, 4)) {
      expect(loss.x + loss.w).toBeCloseTo(end, 0);
      end = loss.x;
    }
    const real = rest[4];
    expect(real?.x).toBe(paper?.x);
    expect((real?.x ?? 0) + (real?.w ?? 0)).toBeCloseTo(end, 0);
    expect((real?.w ?? 0) / (paper?.w ?? 1)).toBeCloseTo(s.real / s.paper, 2);
  });

  it.each([
    ["an order filled above what was decided", { filled: 200_000 }],
    ["a paper gain of nothing", { close: 20 }],
    ["losses past the whole paper gain", { averageFill: 20.4 }],
    ["a fill better than the arrival", { averageFill: 20 }],
  ] satisfies [string, Partial<Order>][])("refuses %s", (_what, change) => {
    expect(() => paperGainSteps({ ...ORDER, ...change })).toThrow(RangeError);
  });
});

describe("session 2: the daily loop", () => {
  const svg = loopDrawing();

  it("has the nine steps of the guide, each with its owner", () => {
    expect(LOOP.map((s) => [s.name, s.owner])).toEqual([
      ["Idea", "Analyst, PM"],
      ["Size", "PM"],
      ["Pre-trade check", "Risk, compliance"],
      ["Execute", "Trader"],
      ["Book", "Operations"],
      ["Reconcile", "Operations"],
      ["Performance", "PM, investors"],
      ["Risk", "Risk manager"],
      ["Review", "Everyone"],
    ]);
  });

  it("draws the steps in order, numbered, and the way back to the first", () => {
    expect(texts(svg)).toEqual(
      LOOP.flatMap((s, i) => [`${String(i + 1)} ${s.name}`, s.owner]),
    );
    expect(svg.match(/<rect /g)).toHaveLength(9);
    expect(svg.match(/data-back/g)).toHaveLength(1);
  });

  it("fits a phone and clashes with nothing in the deck", () => {
    expect(widthOf(svg)).toBeLessThanOrEqual(360);
    expect(Math.min(...fontSizes(svg))).toBeGreaterThanOrEqual(12);
    expect(svg).not.toMatch(CLASH);
  });

  it("escapes what it writes", () => {
    const odd = [
      { name: "A<B", owner: 'C&"D"' },
      { name: "E", owner: "F" },
    ];
    expect(loopDrawing(odd)).toContain("1 A&lt;B");
    expect(loopDrawing(odd)).toContain("C&amp;&quot;D&quot;");
  });

  it.each([
    ["no steps", []],
    ["one step, which is no loop", [{ name: "A", owner: "B" }]],
    ["a step with no name", [...LOOP, { name: " ", owner: "B" }]],
    ["a step with no owner", [...LOOP, { name: "A", owner: "" }]],
  ])("refuses %s", (_what, steps) => {
    expect(() => loopDrawing(steps)).toThrow(RangeError);
  });
});

// Session 4
import {
  REVIEW_MONTH as reviewMonth,
  breakEvenHitRate,
} from "../src/buy-side-desk/book";
import {
  breakEvenLine,
  performanceChart,
  reviewAttributionChart,
} from "../src/buy-side-desk/figures";

describe("session 4: the break-even line", () => {
  const svg = breakEvenLine({ winToLoss: 1.8, hitRate: 0.48 });
  const dot = /<circle cx="([\d.]+)" cy="([\d.]+)"/.exec(svg);
  const curve = [...(/<path d="M([^"]+)"/.exec(svg)?.[1] ?? "").split("L")].map(
    (p) => p.split(" ").map(Number) as [number, number],
  );

  it("is a phone wide, readable, in one hue and with no id", () => {
    expect(widthOf(svg)).toBe(340);
    expect(svg).toMatch(/^<svg [^>]*role="img"[^>]*><title>[^<]+<\/title>/);
    expect(svg).not.toMatch(CLASH);
    expect(Math.min(...fontSizes(svg))).toBeGreaterThanOrEqual(12);
    expect(fontSizes(svg)).toHaveLength(texts(svg).length);
    expect(svg).not.toMatch(/var\(--(amber|green|red)\)/);
  });

  it("says which side makes money, and names the point and both ends", () => {
    for (const words of [
      "Makes money",
      "Loses money",
      "This case: 48%",
      "Often right, small wins",
      "Rarely right, big wins",
    ]) {
      expect(texts(svg)).toContain(words);
    }
  });

  it("falls from left to right, and the case sits above it", () => {
    expect(curve.length).toBeGreaterThan(10);
    expect([...curve].sort((a, b) => a[0] - b[0])).toEqual(curve);
    expect([...curve].sort((a, b) => a[1] - b[1])).toEqual(curve);
    const [x, y] = [Number(dot?.[1]), Number(dot?.[2])];
    const under = curve.find(([cx]) => cx >= x);
    expect(y).toBeLessThan(under?.[1] ?? 0);
  });

  it("puts a case that breaks even on the line", () => {
    const even = breakEvenLine({
      winToLoss: 1,
      hitRate: breakEvenHitRate(1, 1),
    });
    const at = /<circle cx="([\d.]+)" cy="([\d.]+)"/.exec(even);
    const path = /<path d="M([^"]+)"/.exec(even)?.[1] ?? "";
    const near = path
      .split("L")
      .map((p) => p.split(" ").map(Number))
      .find(([cx]) => (cx ?? 0) >= Number(at?.[1]));
    expect(Math.abs((near?.[1] ?? 0) - Number(at?.[2]))).toBeLessThan(4);
  });

  it.each([
    ["a ratio left of the axis", 0.4, 0.5],
    ["a ratio right of the axis", 4.1, 0.5],
    ["a hit rate under the axis", 2, 0.1],
    ["a hit rate over the axis", 2, 0.9],
    ["a ratio that is no number", NaN, 0.5],
    ["a hit rate that is no number", 2, NaN],
  ])("refuses %s", (_what, winToLoss, hitRate) => {
    expect(() => breakEvenLine({ winToLoss, hitRate })).toThrow(RangeError);
  });
});

describe("session 5: the correlation floor", () => {
  const svg = correlationFloor();

  it("is a phone wide, with a title, readable, and no shared id", () => {
    expect(widthOf(svg)).toBe(340);
    expect(svg).toContain("<title>");
    expect(Math.min(...fontSizes(svg))).toBeGreaterThanOrEqual(12);
    expect(svg).not.toMatch(CLASH);
  });

  it("keeps the labels of the guide's drawing, on short lines", () => {
    expect(texts(svg)).toEqual(
      expect.arrayContaining([
        "Portfolio volatility, %",
        "correlation 0.3",
        "correlation 0",
        "floor: 30% × √0.3 = 16.4%",
        "Number of equal positions,",
        "each with 30% volatility",
        ...["10", "20", "30", "40", "50", "60"],
        ...["0", "5", "15", "25"],
      ]),
    );
  });

  it("draws the correlated curve above its floor and the independent one below", () => {
    const ys = (name: string) =>
      (new RegExp(`data-curve="${name}" d="M([^"]+)"`).exec(svg)?.[1] ?? "")
        .split("L")
        .map((p) => Number(p.split(" ")[1]));
    const floor = Number(
      /data-floor="" x1="[\d.]+" y1="([\d.]+)"/.exec(svg)?.[1],
    );
    const together = ys("together");
    const apart = ys("apart");
    expect(together).toHaveLength(60);
    expect(apart).toHaveLength(60);
    // Higher on the page is a smaller y.
    expect(together.every((y) => y < floor)).toBe(true);
    expect(apart.at(-1)).toBeGreaterThan(floor);
    expect(together[0]).toBeCloseTo(apart[0] ?? NaN, 5);
  });
});

// Session 10

describe("session 10: value and drawdown", () => {
  const svg = performanceChart();
  const points = (name: string) =>
    (new RegExp(`data-curve="${name}" d="M([^"]+)"`).exec(svg)?.[1] ?? "")
      .split("L")
      .map((p) => p.split(" ").map(Number) as [number, number]);

  it("is a phone wide, with a title, readable, and no shared id", () => {
    expect(widthOf(svg)).toBe(340);
    expect(svg).toContain("<title>");
    expect(Math.min(...fontSizes(svg))).toBeGreaterThanOrEqual(12);
    expect(fontSizes(svg)).toHaveLength(texts(svg).length);
    expect(svg).not.toMatch(CLASH);
  });

  it("keeps the labels of the guide's drawing, word for word", () => {
    expect(texts(svg)).toEqual(
      expect.arrayContaining([
        ...["100.0", "102.5", "105.0", "107.5", "110.0", "112.5"],
        "Value of 100",
        "peak",
        "trough",
        "new high",
        ...["0", "100", "200", "300", "400", "500"],
        "Trading days",
        ...["−5.0", "−2.5", "0.0"],
        "Drawdown, %",
        "−5% line: capital halved",
      ]),
    );
  });

  it("draws one point a day for value and drawdown, within the drawing", () => {
    for (const name of ["value", "drawdown"]) {
      const drawn = points(name);
      expect(drawn).toHaveLength(SERIES.length);
      expect(drawn.every(([x, y]) => x >= 0 && x <= 340 && y >= 0)).toBe(true);
    }
  });

  it("marks the peak, the trough and the new high on the days of the series", () => {
    const falls = drawdowns();
    const trough = falls.indexOf(Math.min(...falls));
    const top = Math.max(...SERIES.slice(0, trough + 1));
    const days = {
      peak: SERIES.indexOf(top),
      trough,
      "new high": SERIES.findIndex((v, i) => i > trough && v >= top),
    };
    const value = points("value");
    for (const [name, day] of Object.entries(days)) {
      const mark = new RegExp(
        `data-mark="${name}" cx="([\\d.]+)" cy="([\\d.]+)"`,
      ).exec(svg);
      expect([Number(mark?.[1]), Number(mark?.[2])]).toEqual(value[day]);
    }
  });

  it("draws the −5% line across the fall, which goes below it", () => {
    const limit = Number(
      /data-limit="" x1="[\d.]+" y1="([\d.]+)"/.exec(svg)?.[1],
    );
    const lowest = Math.max(...points("drawdown").map(([, y]) => y));
    // Lower on the page is a larger y.
    expect(lowest).toBeGreaterThan(limit);
  });

  it("sets the label of the −5% line clear of the curve", () => {
    const baseline = Number(
      /<text x="[\d.]+" y="([\d.]+)"[^>]*>−5% line: capital halved</.exec(
        svg,
      )?.[1],
    );
    // The label ends at the right edge and is under 160 wide and 10 high above its baseline.
    const beneath = points("drawdown")
      .filter(([x]) => x >= 166)
      .map(([, y]) => y);
    expect(baseline - 10).toBeGreaterThan(Math.max(...beneath));
  });

  it("refuses a series with no fall or no new high, and a value that cannot be", () => {
    expect(() => performanceChart([101, 102, 103])).toThrow(/no fall/);
    expect(() => performanceChart([101, 99, 100])).toThrow(/new high/);
    expect(() => performanceChart([101, 0, 103])).toThrow(RangeError);
    expect(() => performanceChart([])).toThrow(RangeError);
    expect(() => performanceChart([101, 120, 110, 121])).toThrow(/axes/);
  });
});

describe("session 11: the histogram of daily returns", () => {
  const svg = riskReturnHistogram();
  const bars = [...svg.matchAll(/data-count="(\d+)" x="([\d.]+)"/g)].map(
    (m) => ({ count: Number(m[1]), x: Number(m[2]) }),
  );
  const at = (name: string) =>
    Number(new RegExp(`data-line="${name}" x1="([\\d.]+)"`).exec(svg)?.[1]);

  it("keeps the labels of the guide's drawing", () => {
    const words = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(
      (m) => m[1],
    );
    expect(words).toEqual(
      expect.arrayContaining([
        ...["−1.5", "−1.0", "−0.5", "0.0", "0.5", "1.0", "1.5"],
        ...["0", "10", "20", "30", "40", "50"],
        "Daily return, % of NAV",
        "Number of days",
        "95% VaR",
        "−0.62%",
        "expected",
        "shortfall",
        "−0.87%",
      ]),
    );
  });

  it("counts every day of the series once, none above the axis", () => {
    expect(bars.reduce((n, b) => n + b.count, 0)).toBe(SERIES.length);
    expect(Math.max(...bars.map((b) => b.count))).toBeLessThanOrEqual(50);
  });

  it("shades no area to the right of the VaR line as beyond it", () => {
    const ends = [
      ...svg.matchAll(
        /<rect[^>]* x="([\d.]+)"[^>]* width="([\d.]+)"[^>]*fill-opacity:1"/g,
      ),
    ].map((m) => Number(m[1]) + Number(m[2]));
    expect(ends.length).toBeGreaterThan(0);
    expect(Math.max(...ends)).toBeLessThanOrEqual(at("var") + 0.05);
  });

  it("puts expected shortfall further out than VaR", () => {
    expect(at("es")).toBeLessThan(at("var"));
  });

  it("refuses a return that the axis does not reach", () => {
    expect(() => riskReturnHistogram([0.02])).toThrow(RangeError);
    expect(() => riskReturnHistogram([Number.NaN])).toThrow(RangeError);
    expect(() => riskReturnHistogram([])).toThrow(RangeError);
  });
});

// Session 12

describe("session 12: the month's result", () => {
  const svg = reviewAttributionChart();
  const bar = (name: string) => {
    const found = new RegExp(
      `data-bar="${name}" x="[\\d.]+" y="([\\d.]+)" width="[\\d.]+" height="([\\d.]+)"`,
    ).exec(svg);
    return { top: Number(found?.[1]), height: Number(found?.[2]) };
  };

  it("keeps the labels of the guide, word for word", () => {
    for (const label of [
      ...["Market", "(hedged)", "Long", "picks", "Short", "Costs", "Total"],
      ...["P&amp;L", "0", "20", "40", "60", "80", "100", "A$ thousand"],
      ...["+72", "+24", "−22", "74"],
    ]) {
      expect(svg).toContain(`>${label}</text>`);
    }
    expect(svg).not.toContain("marker");
  });

  it("draws each bar from the book, one step after another", () => {
    const [long, short, costs, total] = ["long", "short", "costs", "total"].map(
      bar,
    );
    const unit = (total?.height ?? 0) / 74;
    expect(bar("market").height).toBe(0);
    expect((long?.height ?? 0) / unit).toBeCloseTo(72, 1);
    expect((short?.height ?? 0) / unit).toBeCloseTo(24, 1);
    expect((costs?.height ?? 0) / unit).toBeCloseTo(22, 1);
    expect((short?.top ?? 0) + (short?.height ?? 0)).toBeCloseTo(
      long?.top ?? 0,
      1,
    );
    expect(costs?.top).toBeCloseTo(short?.top ?? 0, 1);
    expect((costs?.top ?? 0) + (costs?.height ?? 0)).toBeCloseTo(
      total?.top ?? 0,
      1,
    );
  });

  it("marks the costs in the warning colour, and only them", () => {
    const fill = (name: string) =>
      new RegExp(`data-bar="${name}"[^>]*style="fill:([^;"]+)`).exec(svg)?.[1];
    expect(fill("costs")).toBe("var(--red)");
    for (const name of ["long", "short", "total"]) {
      expect(fill(name)).toBe("var(--blue)");
    }
  });

  it("refuses a month that leaves the axis", () => {
    expect(() =>
      reviewAttributionChart({ ...reviewMonth, costs: 200_000 }),
    ).toThrow(RangeError);
    expect(() =>
      reviewAttributionChart({
        ...reviewMonth,
        longs: { ...reviewMonth.longs, actual: 400_000 },
      }),
    ).toThrow(/axis/);
  });
});

describe("session 13: basis to expiry", () => {
  const svg = arbitrageBasisChart(ARBITRAGE);
  const at = (mark: string) => {
    const found = new RegExp(
      `data-mark="${mark}"[^>]*(?:points|d)="([^"]+)"`,
    ).exec(svg)?.[1];
    if (!found) throw new Error(`no ${mark} in the drawing`);
    return found
      .split(/[ ML]+/)
      .filter(Boolean)
      .map((pair) => pair.split(",").map(Number));
  };

  it("keeps the labels of the guide's drawing", () => {
    const words = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(
      (m) => m[1],
    );
    expect(words).toEqual(
      expect.arrayContaining([
        ...["0", "10", "20", "30", "40", "50", "60", "Days to expiry"],
        ...["−5", "0", "5", "10", "15", "20", "25"],
        "Futures minus index, points",
        "futures today:",
        "21 points over the index",
        "fair value",
        "shaded: cost band,",
        "no trade inside it",
      ]),
    );
  });

  it("runs fair value to zero at expiry, inside a band of the costs", () => {
    const [from, to] = at("fair");
    const [dot] = [/data-mark="today" cx="([^"]+)" cy="([^"]+)"/.exec(svg)];
    const band = at("band");
    const zero = from?.[1] ?? 0;
    const point = (zero - Number(dot?.[2])) / 21;
    // Day 0 on the left, day 60 on the right, under today's mark.
    expect(Number(dot?.[1])).toBe(to?.[0]);
    expect((zero - (to?.[1] ?? 0)) / point).toBeCloseTo(12.9, 1);
    expect(band.map(([, y]) => (zero - (y ?? 0)) / point)).toEqual(
      [3, 15.9, 9.9, -3].map((v) => expect.closeTo(v, 1) as number),
    );
  });

  it("runs time from 60 days at the left to expiry at the right", () => {
    const ticks = [
      ...svg.matchAll(
        /<text x="([\d.]+)"[^>]*text-anchor="middle"[^>]*>(\d+)</g,
      ),
    ].map((m) => [Number(m[1]), Number(m[2])] as const);
    expect([...ticks].sort(([a], [b]) => a - b).map(([, day]) => day)).toEqual([
      60, 50, 40, 30, 20, 10, 0,
    ]);
    const [from, to] = at("fair");
    expect(to?.[0]).toBeLessThan(from?.[0] ?? 0);
    // Today's future sits on the left edge, its labels to its right.
    expect(svg).toMatch(/data-mark="today" cx="34"/);
    expect(svg).toMatch(/x="44"[^>]*text-anchor="start"[^>]*>futures today:</);
  });

  it("fits a phone and clashes with no other drawing", () => {
    expect(widthOf(svg)).toBeLessThanOrEqual(340);
    expect(Math.min(...fontSizes(svg))).toBeGreaterThanOrEqual(12);
    expect(svg).not.toMatch(CLASH);
  });

  it("refuses a case that does not fit its axes", () => {
    expect(() => arbitrageBasisChart({ ...ARBITRAGE, future: 8040 })).toThrow(
      /axis/,
    );
    expect(() => arbitrageBasisChart({ ...ARBITRAGE, days: 90 })).toThrow(
      /axis/,
    );
    expect(() => arbitrageBasisChart({ ...ARBITRAGE, dividends: 90 })).toThrow(
      /axis/,
    );
  });
});

describe("session 14: the pieces of the practice desk", () => {
  const svg = practicePiecesDrawing();
  const boxes = [
    ...svg.matchAll(
      /<rect data-row="(\d)" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g,
    ),
  ].map((m) => ({
    row: Number(m[1]),
    x: Number(m[2]),
    y: Number(m[3]),
    width: Number(m[4]),
    height: Number(m[5]),
  }));
  const row = (n: number) => boxes.filter((b) => b.row === n);

  it("says the labels of the guide's drawing, word for word, and no more", () => {
    expect(texts(svg)).toEqual([
      "Prices and reference data",
      "Idea cards",
      "Sizing",
      "risk units",
      "Pre-trade checks",
      "your mandate",
      "Order ticket",
      "pass, flag, block",
      "Paper broker, or your own fill simulator",
      "plus your cost model",
      "Ledger",
      "trades, positions, cash",
      "Reconcile",
      "ledger against",
      "broker statement",
      "P&amp;L and NAV",
      "explained daily",
      "Risk report",
      "limits, VaR, stress",
      "Review",
      "weekly, monthly",
    ]);
  });

  it("sets the names in bold and the second lines plain", () => {
    const bold = [
      ...svg.matchAll(/<text [^>]*font-weight:700[^>]*>([^<]*)</g),
    ].map((m) => m[1]);
    expect(bold).toEqual(
      PRACTICE_PIECES.flat().map((b) => b.name.replace("&", "&amp;")),
    );
  });

  it("keeps five rows of 2, 3, 1, 2 and 3 boxes across the width", () => {
    expect([0, 1, 2, 3, 4].map((n) => row(n).length)).toEqual([2, 3, 1, 2, 3]);
    for (const n of [0, 1, 2, 3, 4]) {
      const across = row(n);
      expect(new Set(across.map((b) => b.y)).size).toBe(1);
      expect(across[0]?.x).toBe(1);
      const last = across.at(-1);
      expect((last?.x ?? 0) + (last?.width ?? 0)).toBeCloseTo(339, 0);
    }
  });

  it("draws four arrows, each from the middle of a row to the next", () => {
    const arrows = [
      ...svg.matchAll(
        /<line data-arrow="" x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/g,
      ),
    ].map((m) => m.slice(1).map(Number));
    expect(arrows).toEqual(
      [0, 1, 2, 3].map((n) => [
        170,
        (row(n)[0]?.y ?? 0) + (row(n)[0]?.height ?? 0),
        170,
        row(n + 1)[0]?.y,
      ]),
    );
    expect(svg.match(/<path /g)).toHaveLength(4);
  });

  it("fits a phone and clashes with no other drawing", () => {
    expect(widthOf(svg)).toBeLessThanOrEqual(340);
    expect(Math.min(...fontSizes(svg))).toBeGreaterThanOrEqual(11.5);
    expect(svg).not.toMatch(CLASH);
  });

  it("refuses fewer than two rows, an empty row or a box with no name", () => {
    const box = { name: "Sizing", lines: [] };
    expect(() => practicePiecesDrawing([[box]])).toThrow(/rows/);
    expect(() => practicePiecesDrawing([[box], []])).toThrow(/box/);
    expect(() =>
      practicePiecesDrawing([[box], [{ name: " ", lines: [] }]]),
    ).toThrow(/name/);
  });
});
