import { describe, expect, it } from "vitest";
import {
  netPresentValue,
  paybackYears,
  presentValue,
  valueOfYears,
} from "../src/financial-analysts/valuation";
import {
  FAST,
  LIFE,
  RATE,
  SLOW,
  atRates,
  base,
  breakEvenOrders,
  cafeCase,
  firstStep,
  goodSite,
  badYear,
  likeRival,
  SITES_WITHOUT_RIVAL,
  yearValues,
} from "../src/financial-analysts/the-case";
import { CAFES_BY_RIVAL } from "../src/financial-analysts/harbour-roast";
import { OPENING_COST } from "../src/financial-analysts/statements";
import { cafe } from "../src/financial-analysts/the-accounts";

describe("presentValue: what a later amount is worth today", () => {
  it("is the amount itself today", () => {
    expect(presentValue(1000, 0.1, 0)).toBe(1000);
  });

  it("divides by 1 plus the rate, once for each year", () => {
    expect(presentValue(1100, 0.1, 1)).toBeCloseTo(1000, 9);
    expect(presentValue(1000, 0.1, 10)).toBeCloseTo(385.54, 2);
  });

  it.each([
    ["a rate of −100% or less", 1000, -1, 1],
    ["a rate that is not a number", 1000, Number.NaN, 1],
    ["years below 0", 1000, 0.1, -1],
    ["years that are not whole", 1000, 0.1, 1.5],
    ["an amount that is not a number", Number.NaN, 0.1, 1],
  ])("refuses %s", (_what, amount, rate, years) => {
    expect(() => presentValue(amount, rate, years)).toThrow(RangeError);
  });
});

describe("valueOfYears and netPresentValue: equal amounts at the end of each year", () => {
  it("sums each year's present value", () => {
    expect(valueOfYears(1000, 0.1, 2)).toBeCloseTo(1000 / 1.1 + 1000 / 1.21, 9);
    expect(valueOfYears(1000, 0.1, 10)).toBeCloseTo(6144.57, 2);
  });

  it("is the plain sum when the rate is 0", () => {
    expect(valueOfYears(1000, 0, 10)).toBe(10_000);
  });

  it("takes the cost off the value", () => {
    expect(netPresentValue(1000, 1000, 0.1, 2)).toBeCloseTo(
      valueOfYears(1000, 0.1, 2) - 1000,
      9,
    );
  });

  it.each([
    ["a negative cost", -1, 100, 0.1, 2],
    ["a cost that is not a number", Number.NaN, 100, 0.1, 2],
  ])("refuses %s", (_what, cost, perYear, rate, years) => {
    expect(() => netPresentValue(cost, perYear, rate, years)).toThrow(
      RangeError,
    );
  });
});

describe("paybackYears: how long the cash takes to repay the cost", () => {
  it("divides the cost by a year's cash", () => {
    expect(paybackYears(800_000, 200_000)).toBe(4);
  });

  it.each([
    ["no cash a year", 800_000, 0],
    ["cash going out each year", 800_000, -1],
    ["a negative cost", -1, 100],
  ])("refuses %s: it never pays back", (_what, cost, perYear) => {
    expect(() => paybackYears(cost, perYear)).toThrow(RangeError);
  });
});

describe("cafeCase: one new café, over its ten years, after tax", () => {
  it("starts from the café of session 4 at today's orders", () => {
    expect(base.beforeTax).toBeCloseTo(cafe.cashIn, 6);
    expect(base.profit).toBeCloseTo(cafe.profit, 6);
    expect(OPENING_COST / base.beforeTax).toBeCloseTo(3.41, 2);
    expect(LIFE).toBe(10);
    expect(RATE).toBe(0.1);
  });

  it("pays tax on profit, so the equipment charge lowers the tax", () => {
    expect(base.tax).toBeCloseTo(0.25 * base.profit, 6);
    expect(base.cashPerYear).toBeCloseTo(195_820, 0);
    expect(base.payback).toBeCloseTo(4.09, 2);
  });

  it("is worth $0.40m more than it costs, at 10%", () => {
    expect(base.value).toBeCloseTo(1_203_228, 0);
    expect(base.npv).toBeCloseTo(403_228, 0);
  });

  it("is worth more at a site with no rival, even in a bad year", () => {
    expect(goodSite.ordersPerDay).toBe(CAFES_BY_RIVAL.far.ordersPerDay);
    expect(goodSite.npv).toBeCloseTo(524_509, 0);
    expect(badYear.npv).toBeCloseTo(344_609, 0);
    expect(badYear.npv / goodSite.npv - 1).toBeCloseTo(-0.343, 3);
  });

  it("is worth almost nothing at the orders of the cafés near the rival", () => {
    expect(likeRival.npv).toBeGreaterThan(0);
    expect(likeRival.npv).toBeCloseTo(47_471, 0);
  });

  it("breaks even at about 380 orders a day, just below the cafés near the rival", () => {
    expect(breakEvenOrders).toBeCloseTo(380.13, 2);
    expect(cafeCase(breakEvenOrders).npv).toBeCloseTo(0, 3);
    expect(CAFES_BY_RIVAL.near.ordersPerDay - breakEvenOrders).toBeLessThan(6);
  });

  it("pays no tax, and never pays back, when a café makes a loss", () => {
    const quiet = cafeCase(250);
    expect(quiet.profit).toBeLessThan(0);
    expect(quiet.tax).toBe(0);
    expect(quiet.payback).toBe(Infinity);
  });

  it("refuses orders below 0", () => {
    expect(() => cafeCase(-1)).toThrow(RangeError);
  });
});

describe("the rest of Sam's case", () => {
  it("values each year's cash for less than the year before", () => {
    expect(yearValues).toHaveLength(LIFE);
    for (let i = 1; i < yearValues.length; i++) {
      expect(yearValues[i]).toBeLessThan(yearValues[i - 1] ?? 0);
    }
    expect(yearValues.reduce((a, b) => a + b, 0)).toBeCloseTo(base.value, 6);
  });

  it("is worth less at a higher rate", () => {
    expect(atRates.map((r) => r.rate)).toEqual([0.07, 0.1, 0.15]);
    expect(atRates[0]?.npv).toBeCloseTo(575_356, 0);
    expect(atRates[1]?.npv).toBeCloseTo(base.npv, 6);
    expect(atRates[2]?.npv).toBeCloseTo(182_774, 0);
  });

  it("keeps interest cover above the bank's line with the first 15 cafés", () => {
    expect(firstStep.cafes).toBe(15);
    expect(firstStep.cafes).toBeLessThanOrEqual(SITES_WITHOUT_RIVAL);
    expect(firstStep.loan).toBe(12_000_000);
    expect(firstStep.cover).toBeCloseTo(3.05, 2);
    expect(firstStep.cover).toBeGreaterThan(2.5);
  });

  it("has payback and value disagree on two projects of the same cost", () => {
    const fast = netPresentValue(FAST.cost, FAST.perYear, RATE, FAST.years);
    const slow = netPresentValue(SLOW.cost, SLOW.perYear, RATE, SLOW.years);
    expect(paybackYears(FAST.cost, FAST.perYear)).toBeLessThan(
      paybackYears(SLOW.cost, SLOW.perYear),
    );
    expect(fast).toBeCloseTo(4_132, 0);
    expect(slow).toBeCloseTo(53_614, 0);
  });
});
