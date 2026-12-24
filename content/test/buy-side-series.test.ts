import { describe, expect, it } from "vitest";
import {
  SERIES,
  SERIES_START,
  dailyReturns,
  drawdowns,
} from "../src/buy-side-desk/series";

/** The day (counted from 1) at each place of a list of daily numbers. */
const day = (index: number) => index + 1;

describe("the simulated fund's daily values", () => {
  it("has two years of trading days, all of them real amounts", () => {
    expect(SERIES).toHaveLength(504);
    expect(SERIES_START).toBe(100);
    expect(SERIES.every((value) => Number.isFinite(value) && value > 0)).toBe(
      true,
    );
  });

  it("starts and ends where the guide's chart does", () => {
    expect(SERIES[0]).toBe(100.2229);
    expect(SERIES.at(-1)).toBe(110.2014);
  });
});

describe("dailyReturns", () => {
  it("measures day 1 against the start and each later day against the day before", () => {
    expect(dailyReturns([110, 99], 100)).toEqual([
      expect.closeTo(0.1, 12),
      expect.closeTo(-0.1, 12),
    ]);
  });

  it("gives one return for each day of the series", () => {
    const returns = dailyReturns();
    expect(returns).toHaveLength(SERIES.length);
    expect(returns[0]).toBeCloseTo(0.002229, 9);
  });

  it("compounds back to the last value", () => {
    const grown = dailyReturns().reduce(
      (value, change) => value * (1 + change),
      SERIES_START,
    );
    expect(grown).toBeCloseTo(110.2014, 6);
  });

  it("has nothing to say about an empty series", () => {
    expect(dailyReturns([], 100)).toEqual([]);
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY])(
    "refuses a value of %s and names it",
    (bad) => {
      expect(() => dailyReturns([101, bad], 100)).toThrow(RangeError);
      expect(() => dailyReturns([101, bad], 100)).toThrow(String(bad));
    },
  );

  it.each([0, -1, Number.NaN])("refuses a start of %s", (bad) => {
    expect(() => dailyReturns([101], bad)).toThrow(RangeError);
    expect(() => dailyReturns([101], bad)).toThrow(String(bad));
  });
});

describe("drawdowns", () => {
  it("is 0 at a new high and the fall from the high after it", () => {
    expect(drawdowns([110, 99, 121, 121], 100)).toEqual([
      0,
      expect.closeTo(-0.1, 12),
      0,
      0,
    ]);
  });

  it("counts the start as the first high", () => {
    expect(drawdowns([95], 100)).toEqual([expect.closeTo(-0.05, 12)]);
  });

  it("is never above 0", () => {
    expect(drawdowns().every((fall) => fall <= 0)).toBe(true);
  });

  it("finds the fund's worst fall: 6.1% in 28 days, and 277 more to a new high", () => {
    const falls = drawdowns();
    const worst = Math.min(...falls);
    const trough = falls.indexOf(worst);
    const peak = falls.lastIndexOf(0, trough);
    const recovered = falls.indexOf(0, trough);

    expect(worst).toBeCloseTo(-0.0613, 4);
    expect(day(peak)).toBe(155);
    expect(day(trough)).toBe(183);
    expect(trough - peak).toBe(28);
    expect(recovered - trough).toBe(277);
  });

  it("has nothing to say about an empty series", () => {
    expect(drawdowns([], 100)).toEqual([]);
  });

  it("refuses a value that cannot be and names it", () => {
    expect(() => drawdowns([101, -3], 100)).toThrow(RangeError);
    expect(() => drawdowns([101, -3], 100)).toThrow("-3");
    expect(() => drawdowns([101], 0)).toThrow(RangeError);
  });
});
