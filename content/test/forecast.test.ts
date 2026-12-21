import { describe, expect, it } from "vitest";
import {
  NEXT,
  NEXT_CAFES,
  REGION_ERRORS,
  errorSummary,
  onePercentWorse,
  ordersForProfit,
  profitChange,
  withoutBias,
} from "../src/financial-analysts/forecast";
import {
  ACTUAL,
  GUIDANCE,
  CONSENSUS_NEXT_SALES,
  quarter,
} from "../src/financial-analysts/harbour-roast";

describe("NEXT: the next quarter in three cases", () => {
  it("opens the four cafés that were built in September, in every case", () => {
    expect(NEXT_CAFES).toBe(ACTUAL.cafes + 4);
    for (const d of Object.values(NEXT)) expect(d.cafes).toBe(NEXT_CAFES);
  });

  it("keeps prices and costs, and differs only in orders per café", () => {
    for (const d of Object.values(NEXT)) {
      expect(d.averageOrder).toBe(ACTUAL.averageOrder);
      expect(d.kilosPerOrder).toBe(ACTUAL.kilosPerOrder);
      expect(d.pricePerKilo).toBe(ACTUAL.pricePerKilo);
    }
    expect(NEXT.base.ordersPerDay).toBe(ACTUAL.ordersPerDay);
    expect(NEXT.downside.ordersPerDay).toBeLessThan(NEXT.base.ordersPerDay);
    expect(NEXT.upside.ordersPerDay).toBeGreaterThan(NEXT.base.ordersPerDay);
  });

  it("puts the guidance between the downside and the base, and the consensus near the upside", () => {
    const sales = (d: (typeof NEXT)["base"]) => quarter(d).sales;
    expect(sales(NEXT.base)).toBeCloseTo(32_462_248, 0);
    expect(GUIDANCE.low).toBeGreaterThan(sales(NEXT.downside));
    expect(GUIDANCE.high).toBeGreaterThan(sales(NEXT.base));
    expect(CONSENSUS_NEXT_SALES).toBeGreaterThan(sales(NEXT.base));
    expect(CONSENSUS_NEXT_SALES).toBeLessThan(sales(NEXT.upside));
  });

  it("makes the downside's profit less than half of the base's", () => {
    const profit = (d: (typeof NEXT)["base"]) => quarter(d).operatingProfit;
    expect(profit(NEXT.base)).toBeCloseTo(1_710_005, 0);
    expect(profit(NEXT.downside)).toBeLessThan(profit(NEXT.base) / 2);
    expect(profit(NEXT.upside)).toBeGreaterThan(profit(NEXT.base));
  });
});

describe("profitChange: what one change does to operating profit", () => {
  it("takes a third of the profit for ten fewer orders a café a day", () => {
    const lost = profitChange(ACTUAL, {
      ordersPerDay: ACTUAL.ordersPerDay - 10,
    });
    expect(lost).toBeCloseTo(-517_572, 0);
    expect(lost / quarter(ACTUAL).operatingProfit).toBeCloseTo(-0.333, 3);
  });

  it("is nothing when nothing changes", () => {
    expect(profitChange(ACTUAL, {})).toBe(0);
  });

  it.each([
    ["below 0", { ordersPerDay: -1 }],
    ["not a number", { averageOrder: Number.NaN }],
  ])("refuses a driver that is %s", (_what, change) => {
    expect(() => profitChange(ACTUAL, change)).toThrow(RangeError);
  });
});

describe("onePercentWorse: each driver 1% the wrong way", () => {
  const worse = onePercentWorse(ACTUAL);

  it("loses profit for every driver", () => {
    for (const amount of Object.values(worse)) expect(amount).toBeLessThan(0);
  });

  it("ranks price first, then orders, ingredients and cafés", () => {
    expect(worse.price).toBeCloseTo(-313_979, 0);
    expect(worse.orders).toBeCloseTo(-222_556, 0);
    expect(worse.ingredients).toBeCloseTo(-91_423, 0);
    expect(worse.cafes).toBeCloseTo(-45_556, 0);
  });

  it("equals 1% of sales for price, because no cost moves with it", () => {
    expect(worse.price).toBeCloseTo(-0.01 * quarter(ACTUAL).sales, 2);
  });
});

describe("errorSummary: the size of a forecaster's errors, and their direction", () => {
  it("finds the same size for both regions, and a bias only in the south", () => {
    const north = errorSummary(REGION_ERRORS.north);
    const south = errorSummary(REGION_ERRORS.south);
    expect(north.size).toBe(2);
    expect(south.size).toBe(2);
    expect(north.bias).toBe(0);
    expect(south.bias).toBe(-2);
  });

  it("has the south below what it then sold in every quarter", () => {
    for (const e of REGION_ERRORS.south) expect(e).toBeLessThan(0);
  });

  it.each([
    ["no quarters", []],
    ["a quarter that is not a number", [1, Number.NaN]],
    ["a quarter that is infinite", [Number.POSITIVE_INFINITY]],
  ])("refuses %s", (_what, errors: number[]) => {
    expect(() => errorSummary(errors)).toThrow(RangeError);
  });
});

describe("withoutBias: the errors that are left when the bias is taken out", () => {
  it("leaves the south four times better than the north", () => {
    expect(errorSummary(withoutBias(REGION_ERRORS.south)).size).toBe(0.5);
    expect(errorSummary(withoutBias(REGION_ERRORS.north)).size).toBe(2);
  });

  it("leaves no bias", () => {
    expect(errorSummary(withoutBias(REGION_ERRORS.south)).bias).toBe(0);
  });

  it("refuses no quarters", () => {
    expect(() => withoutBias([])).toThrow(RangeError);
  });
});

describe("ordersForProfit: the orders a café a day that a profit would need", () => {
  it("needs only five more orders a day for $2.0m next quarter", () => {
    const needed = ordersForProfit(NEXT.base, 2_000_000);
    expect(needed).toBeCloseTo(435.42, 2);
    expect(
      quarter({ ...NEXT.base, ordersPerDay: needed }).operatingProfit,
    ).toBeCloseTo(2_000_000, 2);
  });

  it("gives today's orders for today's profit", () => {
    expect(
      ordersForProfit(ACTUAL, quarter(ACTUAL).operatingProfit),
    ).toBeCloseTo(ACTUAL.ordersPerDay, 6);
  });

  it.each([
    ["no cafés", { ...ACTUAL, cafes: 0 }],
    [
      "orders that cost more than they sell for",
      { ...ACTUAL, averageOrder: 1 },
    ],
  ])("refuses %s, where no number of orders reaches the profit", (_what, d) => {
    expect(() => ordersForProfit(d, 2_000_000)).toThrow(RangeError);
  });

  it("refuses a profit that is not a number", () => {
    expect(() => ordersForProfit(ACTUAL, Number.NaN)).toThrow(RangeError);
  });
});
