import { describe, expect, it } from "vitest";
import { NEXT } from "../src/financial-analysts/forecast";
import { ACTUAL, quarter } from "../src/financial-analysts/harbour-roast";
import {
  COPY_MINUTES_A_CAFE,
  NEW_ROWS,
  QUERY_BUILD_HOURS,
  QUERY_MINUTES,
  changeOnAverage,
  changeOnSum,
  checkGap,
  copyMinutes,
  hoursAYear,
  rowsTotal,
  salesPerCafe,
} from "../src/financial-analysts/the-toolkit";

describe("a change on the average, and the slip that divides by the sum", () => {
  it("measures a change against the middle of the two numbers", () => {
    expect(changeOnAverage(100, 110)).toBeCloseTo(10 / 105, 12);
    expect(changeOnAverage(110, 100)).toBeCloseTo(-10 / 105, 12);
    expect(changeOnAverage(50, 50)).toBe(0);
  });

  it("is always exactly halved by the slip, whichever way the change goes", () => {
    for (const [a, b] of [
      [2, 2.2],
      [445, 386],
      [0.5, 3],
      [7, 0],
    ] as const) {
      expect(changeOnSum(a, b)).toBeCloseTo(changeOnAverage(a, b) / 2, 12);
    }
  });

  it("refuses numbers it cannot divide by, or that are not numbers", () => {
    expect(() => changeOnAverage(0, 0)).toThrow(RangeError);
    expect(() => changeOnSum(3, -3)).toThrow(RangeError);
    expect(() => changeOnAverage(-2, 1)).toThrow(RangeError);
    expect(() => changeOnSum(Number.NaN, 1)).toThrow(RangeError);
    expect(() => changeOnAverage(1, Number.POSITIVE_INFINITY)).toThrow(
      RangeError,
    );
  });
});

describe("a total that misses the newest cafés", () => {
  it("splits next quarter's base-case sales evenly over its 122 cafés", () => {
    expect(NEXT.base.cafes).toBe(122);
    expect(salesPerCafe * NEXT.base.cafes).toBeCloseTo(
      quarter(NEXT.base).sales,
      6,
    );
    expect(salesPerCafe).toBeCloseTo(266_084, 0);
  });

  it("misses $1.06m when the four new rows sit below the sum", () => {
    expect(NEW_ROWS).toBe(4);
    const shown = rowsTotal(NEXT.base.cafes - NEW_ROWS);
    expect(checkGap(shown, quarter(NEXT.base).sales)).toBeCloseTo(
      -1_064_336,
      0,
    );
  });

  it("then shows the same sales as last quarter, which is why it looks right", () => {
    expect(rowsTotal(NEXT.base.cafes - NEW_ROWS)).toBeCloseTo(
      quarter(ACTUAL).sales,
      6,
    );
  });

  it("finds no gap when every row is in the sum", () => {
    expect(
      checkGap(rowsTotal(NEXT.base.cafes), quarter(NEXT.base).sales),
    ).toBeCloseTo(0, 6);
  });

  it("refuses a number of rows that is not a whole count of cafés", () => {
    expect(() => rowsTotal(-1)).toThrow(RangeError);
    expect(() => rowsTotal(2.5)).toThrow(RangeError);
    expect(() => rowsTotal(NEXT.base.cafes + 1)).toThrow(RangeError);
  });

  it("refuses a check of things that are not numbers", () => {
    expect(() => checkGap(Number.NaN, 1)).toThrow(RangeError);
    expect(() => checkGap(1, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("the same monthly report, done three ways", () => {
  it("takes about six hours a month by copy and paste, three minutes a café", () => {
    expect(COPY_MINUTES_A_CAFE).toBe(3);
    expect(copyMinutes).toBe(366);
    expect(hoursAYear(copyMinutes)).toBeCloseTo(73.2, 9);
  });

  it("takes two days to build as a query, then two hours a year", () => {
    expect(QUERY_BUILD_HOURS).toBe(16);
    expect(QUERY_MINUTES).toBe(10);
    expect(hoursAYear(QUERY_MINUTES)).toBe(2);
  });

  it("refuses minutes that are not a number of zero or more", () => {
    expect(() => hoursAYear(-1)).toThrow(RangeError);
    expect(() => hoursAYear(Number.NaN)).toThrow(RangeError);
  });
});
