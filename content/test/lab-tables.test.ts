import { describe, expect, it } from "vitest";
import { NEXT } from "../src/financial-analysts/forecast";
import {
  ACTUAL,
  PLAN,
  profitBridge,
  quarter,
  usd,
} from "../src/financial-analysts/harbour-roast";
import {
  AVERAGE_ORDER,
  CAFE_ORDERS,
  DOWNSIDE_NEAR,
  ORDERS,
  RATE,
  RIVAL,
  TEN_PERCENT_FEWER,
  cafeAt,
  indexOf,
  money,
  movesAt,
  positions,
  rivalAt,
  rivalZero,
  sheet,
  switches,
} from "../src/financial-analysts/lab-tables";
import { base, likeRival } from "../src/financial-analysts/the-case";

describe("slider positions", () => {
  it("has one position per step, ends included", () => {
    expect(positions(ORDERS)).toHaveLength(101);
    expect(positions(AVERAGE_ORDER)).toHaveLength(31);
    expect(positions(RIVAL)).toHaveLength(92);
    expect(positions(CAFE_ORDERS)).toHaveLength(131);
    expect(positions(RATE)).toHaveLength(11);
    expect(positions(AVERAGE_ORDER).at(-1)).toBe(7.5);
    expect(positions(RATE)[4]).toBe(0.1);
  });

  it("finds the index of a value, despite steps that are not exact in binary", () => {
    expect(indexOf(ORDERS, 430)).toBe(50);
    expect(indexOf(AVERAGE_ORDER, 6.8)).toBe(16);
    expect(indexOf(RATE, 0.12)).toBe(6);
    expect(indexOf(RIVAL, 31)).toBe(0);
  });

  it("refuses a value off the slider or between its steps", () => {
    expect(() => indexOf(ORDERS, 379)).toThrow(RangeError);
    expect(() => indexOf(ORDERS, 481)).toThrow(RangeError);
    expect(() => indexOf(ORDERS, 430.5)).toThrow(RangeError);
    expect(() => indexOf(AVERAGE_ORDER, 6.82)).toThrow(RangeError);
    expect(() => indexOf(ORDERS, Number.NaN)).toThrow(RangeError);
  });
});

describe("money, as the page shows it", () => {
  it("writes millions as the slides do, and says about zero near zero", () => {
    expect(money(1_563_000)).toBe(usd(1_563_000));
    expect(money(-670_000)).toBe("−$0.67m");
    expect(money(4_999)).toBe("about zero");
    expect(money(-4_999)).toBe("about zero");
    expect(money(5_000)).toBe("$0.01m");
  });

  it("refuses an amount that is not a number", () => {
    expect(() => money(Number.NaN)).toThrow(RangeError);
  });
});

describe("step 1: what moves profit", () => {
  it("matches the quarter that happened at 430 orders and $6.80", () => {
    const at = movesAt(430, 6.8);
    expect(at.sales).toBeCloseTo(quarter(ACTUAL).sales, 6);
    expect(at.profit).toBeCloseTo(quarter(ACTUAL).operatingProfit, 6);
    expect(money(at.profit)).toBe("$1.56m");
  });

  it("turns into a loss when orders fall 10%, to 387", () => {
    expect(TEN_PERCENT_FEWER).toBe(Math.round(ACTUAL.ordersPerDay * 0.9));
    expect(money(movesAt(TEN_PERCENT_FEWER, 6.8).profit)).toBe("−$0.67m");
  });

  it("refuses a point off the sliders", () => {
    expect(() => movesAt(379, 6.8)).toThrow(RangeError);
    expect(() => movesAt(430, 7.55)).toThrow(RangeError);
  });
});

describe("step 2: explain the quarter, in session 5's order", () => {
  it("walks from the plan to what happened, one driver at a time", () => {
    const parts = profitBridge(PLAN, ACTUAL);
    expect(switches.start).toBeCloseTo(quarter(PLAN).operatingProfit, 6);
    expect(switches.steps.map((s) => s.driver)).toEqual([
      "cafes",
      "orders",
      "price",
      "ingredients",
    ]);
    switches.steps.forEach((s, i) => {
      expect(s.amount).toBeCloseTo(parts[i]?.amount ?? Number.NaN, 6);
    });
    expect(switches.steps.at(-1)?.after).toBeCloseTo(
      quarter(ACTUAL).operatingProfit,
      6,
    );
  });
});

describe("step 3: the planted mistake", () => {
  const planOrders = quarter(PLAN).orders;
  const actualOrders = quarter(ACTUAL).orders;
  const perOrder = ACTUAL.kilosPerOrder * ACTUAL.pricePerKilo;

  it("prices the ingredients on the plan's orders, not the actual ones", () => {
    expect(sheet.wrong.ingredients).toBeCloseTo(planOrders * perOrder, 6);
    expect(sheet.right.ingredients).toBeCloseTo(actualOrders * perOrder, 6);
  });

  it("understates profit by what the extra orders would have cost", () => {
    expect(sheet.right.profit).toBeCloseTo(quarter(ACTUAL).operatingProfit, 6);
    expect(sheet.right.profit - sheet.wrong.profit).toBeCloseTo(
      (planOrders - actualOrders) * perOrder,
      6,
    );
  });

  it("has a check, ingredients per order, that is off until the mistake is fixed", () => {
    expect(sheet.right.perOrder).toBeCloseTo(perOrder, 9);
    expect(sheet.wrong.perOrder).toBeGreaterThan(perOrder + 0.1);
  });
});

describe("step 4: the rival spreads", () => {
  it("starts at session 6's base case", () => {
    expect(rivalAt(31).orders).toBeCloseTo(430, 1);
    expect(money(rivalAt(31).profit)).toBe(
      money(quarter(NEXT.base).operatingProfit),
    );
  });

  it("passes session 6's downside of 410 orders at about 72 cafés", () => {
    expect(DOWNSIDE_NEAR).toBe(72);
    expect(Math.abs(rivalAt(DOWNSIDE_NEAR).orders - 410)).toBeLessThan(0.5);
  });

  it("makes no profit at about 97 cafés, and a loss beyond", () => {
    expect(rivalZero).toBeGreaterThan(97);
    expect(rivalZero).toBeLessThan(98);
    expect(rivalAt(97).profit).toBeGreaterThan(0);
    expect(rivalAt(98).profit).toBeLessThan(0);
  });

  it("refuses a number of cafés off the slider", () => {
    expect(() => rivalAt(30)).toThrow(RangeError);
    expect(() => rivalAt(123)).toThrow(RangeError);
  });
});

describe("step 5: one more café", () => {
  it("is the café of session 7 at its orders and rate", () => {
    expect(cafeAt(430, 0.1).npv).toBeCloseTo(base.npv, 6);
    expect(cafeAt(386, 0.1).npv).toBeCloseTo(likeRival.npv, 6);
  });

  it("is just not worth it near the rival at 12%, and about zero at 380 and 10%", () => {
    expect(money(cafeAt(386, 0.12).npv)).toBe("−$0.02m");
    expect(money(cafeAt(380, 0.1).npv)).toBe("about zero");
  });

  it("refuses a rate between the slider's steps", () => {
    expect(() => cafeAt(386, 0.125)).toThrow(RangeError);
  });
});
