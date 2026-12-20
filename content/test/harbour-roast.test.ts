import { describe, expect, it } from "vitest";
import {
  ACTUAL,
  CAFES_BY_RIVAL,
  CONSENSUS_NEXT_SALES,
  CONSENSUS_PER_SHARE,
  FLASH,
  GUIDANCE,
  LAST_YEAR,
  MIX,
  ORDERS_BY_TIME,
  PLAN,
  ingredientSplit,
  ordersEffect,
  pct,
  profitBridge,
  quarter,
  salesBridge,
  sameCafeGrowth,
  usd,
  usdSay,
  type Drivers,
} from "../src/financial-analysts/harbour-roast";

const sum = (parts: readonly { amount: number }[]) =>
  parts.reduce((total, p) => total + p.amount, 0);

describe("quarter: one quarter of Harbour Roast, from its drivers to its profit", () => {
  it("is the plan that the board approved", () => {
    const q = quarter(PLAN);
    expect(q.orders).toBe(4_914_000);
    expect(q.sales).toBeCloseTo(31_941_000, 2);
    expect(q.operatingProfit).toBeCloseTo(1_358_700, 2);
  });

  it("is the quarter that happened: sales 1.7% under plan, operating profit 14% over it", () => {
    const [plan, actual] = [quarter(PLAN), quarter(ACTUAL)];
    expect(actual.sales).toBeCloseTo(31_397_912, 2);
    expect(actual.operatingProfit).toBeCloseTo(1_555_578.8, 2);
    expect(actual.sales / plan.sales - 1).toBeCloseTo(-0.017, 3);
    expect(actual.operatingProfit / plan.operatingProfit - 1).toBeCloseTo(
      0.145,
      3,
    );
  });

  it("takes interest, then tax, then divides by the shares", () => {
    const q = quarter(PLAN);
    expect(q.netProfit).toBeCloseTo((1_358_700 - 300_000) * 0.75, 2);
    expect(q.perShare).toBeCloseTo(q.netProfit / 20_000_000, 8);
  });

  it("pays no tax on a loss", () => {
    const q = quarter({ ...PLAN, ordersPerDay: 300 });
    expect(q.operatingProfit).toBeLessThan(0);
    expect(q.netProfit).toBeCloseTo(q.operatingProfit - 300_000, 2);
  });

  it.each([
    ["a negative driver", { cafes: -1 }],
    ["a driver that is not a number", { averageOrder: NaN }],
    ["an endless driver", { ordersPerDay: Infinity }],
  ])("refuses %s", (_what, over: Partial<Drivers>) => {
    expect(() => quarter({ ...PLAN, ...over })).toThrow(RangeError);
  });
});

describe("what people expected, and what the quarter was made of", () => {
  it("beats the consensus on profit per share, by 12%", () => {
    expect(quarter(ACTUAL).perShare).toBeCloseTo(0.0471, 4);
    expect(quarter(ACTUAL).perShare / CONSENSUS_PER_SHARE - 1).toBeCloseTo(
      0.12,
      2,
    );
  });

  it("guides investors to next-quarter sales 4% under the consensus", () => {
    const middle = (GUIDANCE.low + GUIDANCE.high) / 2;
    expect(middle / CONSENSUS_NEXT_SALES - 1).toBeCloseTo(-0.042, 3);
  });

  it("has a flash with the profit inside its range", () => {
    const { operatingProfit } = quarter(ACTUAL);
    expect(operatingProfit).toBeGreaterThan(FLASH.low);
    expect(operatingProfit).toBeLessThan(FLASH.high);
  });

  it("has orders by time of day that add up to the plan and to the quarter", () => {
    const times = Object.values(ORDERS_BY_TIME);
    expect(times.reduce((n, t) => n + t.plan, 0)).toBe(PLAN.ordersPerDay);
    expect(times.reduce((n, t) => n + t.actual, 0)).toBe(ACTUAL.ordersPerDay);
  });
});

describe("the bridges: what moved between two quarters, one driver at a time", () => {
  it("splits sales into cafés, orders and price, and the parts add up", () => {
    const parts = salesBridge(PLAN, ACTUAL);
    expect(parts.map((p) => [p.driver, Math.round(p.amount)])).toEqual([
      ["cafes", -532_350],
      ["orders", -1_395_940],
      ["price", 1_385_202],
    ]);
    expect(sum(parts)).toBeCloseTo(
      quarter(ACTUAL).sales - quarter(PLAN).sales,
      4,
    );
  });

  it("splits operating profit the same way, with the ingredients as a fourth part", () => {
    const parts = profitBridge(PLAN, ACTUAL);
    expect(parts.map((p) => [p.driver, Math.round(p.amount)])).toEqual([
      ["cafes", -72_645],
      ["orders", -977_158],
      ["price", 1_385_202],
      ["ingredients", -138_520],
    ]);
    expect(sum(parts)).toBeCloseTo(
      quarter(ACTUAL).operatingProfit - quarter(PLAN).operatingProfit,
      4,
    );
  });

  it("is all zeros between a quarter and itself", () => {
    for (const p of [...salesBridge(PLAN, PLAN), ...profitBridge(PLAN, PLAN)]) {
      expect(p.amount).toBeCloseTo(0, 6);
    }
  });
});

describe("the facts that the cases turn on", () => {
  it("the ingredients overrun is waste: the price paid fell, the amount used rose", () => {
    const { pricePaid, amountUsed } = ingredientSplit(PLAN, ACTUAL);
    expect(Math.round(pricePaid)).toBe(-92_347);
    expect(Math.round(amountUsed)).toBe(230_867);
    expect(-(pricePaid + amountUsed)).toBeCloseTo(
      profitBridge(PLAN, ACTUAL).at(-1)?.amount ?? NaN,
      4,
    );
  });

  it("the cafés near a rival and the others add up to the quarter", () => {
    const { near, far } = CAFES_BY_RIVAL;
    expect(near.cafes + far.cafes).toBe(ACTUAL.cafes);
    expect(near.cafes * near.ordersPerDay + far.cafes * far.ordersPerDay).toBe(
      ACTUAL.cafes * ACTUAL.ordersPerDay,
    );
  });

  it("four fifths of the profit lost with the orders was lost near a rival", () => {
    const { near, far } = CAFES_BY_RIVAL;
    const all = profitBridge(PLAN, ACTUAL)[1]?.amount ?? NaN;
    expect(ordersEffect(near) + ordersEffect(far)).toBeCloseTo(all, 4);
    expect(ordersEffect(near) / all).toBeCloseTo(0.81, 2);
  });

  it("four more orders lost per café per day would erase the beat, and three would not", () => {
    const profitAt = (ordersPerDay: number) =>
      quarter({ ...ACTUAL, ordersPerDay }).operatingProfit;
    const planned = quarter(PLAN).operatingProfit;
    expect(profitAt(ACTUAL.ordersPerDay - 4)).toBeLessThan(planned);
    expect(profitAt(ACTUAL.ordersPerDay - 3)).toBeGreaterThan(planned);
  });

  it("a price rise and a change of mix reach the same average order", () => {
    const average = (m: { drink: number; meal: number; mealShare: number }) =>
      m.drink * (1 - m.mealShare) + m.meal * m.mealShare;
    expect(average(MIX.plan)).toBeCloseTo(PLAN.averageOrder, 6);
    expect(average(MIX.dearer)).toBeCloseTo(ACTUAL.averageOrder, 6);
    expect(average(MIX.moreMeals)).toBeCloseTo(ACTUAL.averageOrder, 6);
    expect(MIX.dearer.mealShare).toBe(MIX.plan.mealShare);
    expect([MIX.moreMeals.drink, MIX.moreMeals.meal]).toEqual([
      MIX.plan.drink,
      MIX.plan.meal,
    ]);
  });

  it("against last year sales grew 7%, and a café that was open in both sold the same", () => {
    expect(quarter(ACTUAL).sales / quarter(LAST_YEAR).sales - 1).toBeCloseTo(
      0.072,
      3,
    );
    expect(sameCafeGrowth(LAST_YEAR, ACTUAL)).toBeCloseTo(0, 3);
  });
});

describe("usd and usdSay: one amount, for the slide and for the voice", () => {
  it.each([
    [31_397_912, "$31.40m", "31.4 million dollars"],
    [-1_395_940, "−$1.40m", "minus 1.4 million dollars"],
    [1_694_099, "$1.69m", "1.69 million dollars"],
    [2_000_000, "$2.00m", "2 million dollars"],
    [196_879, "$0.20m", "200 thousand dollars"],
    [-72_645, "−$0.07m", "minus 70 thousand dollars"],
    [999_999, "$1.00m", "1 million dollars"],
    [0, "$0.00m", "nothing"],
  ])("%d", (amount, shown, said) => {
    expect(usd(amount)).toBe(shown);
    expect(usdSay(amount)).toBe(said);
  });

  it("puts a plus before a gain when asked, and never signs a zero", () => {
    expect(usd(1_385_202, { sign: true })).toBe("+$1.39m");
    expect(usd(-532_350, { sign: true })).toBe("−$0.53m");
    expect(usd(-4, { sign: true })).toBe("$0.00m");
    expect(usdSay(-4)).toBe("nothing");
  });

  it("refuses an amount that is not a number", () => {
    expect(() => usd(NaN)).toThrow(RangeError);
    expect(() => usdSay(Infinity)).toThrow(RangeError);
  });
});

describe("pct: a change, with its sign", () => {
  it("rounds, signs a change and leaves nothing unsigned", () => {
    expect(pct(-0.017)).toBe("−1.7%");
    expect(pct(0.0723)).toBe("+7.2%");
    expect(pct(0.145, 0)).toBe("+14%");
    expect(pct(-0.0003)).toBe("0.0%");
  });

  it("refuses a change that is not a number", () => {
    expect(() => pct(NaN)).toThrow(RangeError);
  });
});
