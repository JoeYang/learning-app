import { describe, expect, it } from "vitest";
import {
  ACTUAL,
  LAST_YEAR,
  PLAN,
  quarter,
  type Drivers,
} from "../src/financial-analysts/harbour-roast";
import {
  CAFE_RUNNING_COST,
  EQUIPMENT_CHARGE,
  JUNE,
  MOVES,
  OPENING_COST,
  balanceAfter,
  cashFlow,
  coverAfterBorrowing,
  newCafe,
  ownersPart,
  profitLines,
  totalAssets,
  type Moves,
} from "../src/financial-analysts/statements";

const flow = cashFlow(ACTUAL, MOVES);
const september = balanceAfter(JUNE, ACTUAL, MOVES);

describe("profitLines: the profit statement, from sales down to net profit", () => {
  it.each([
    ["the plan", PLAN],
    ["the quarter that happened", ACTUAL],
    ["the year before", LAST_YEAR],
  ])("adds up to the profit of the model: %s", (_what, d: Drivers) => {
    const lines = profitLines(d);
    const q = quarter(d);
    expect(
      lines.sales - lines.ingredients - lines.cafes - lines.headOffice,
    ).toBeCloseTo(lines.operatingProfit, 2);
    expect(lines.operatingProfit).toBeCloseTo(q.operatingProfit, 2);
    expect(lines.operatingProfit - lines.interest - lines.tax).toBeCloseTo(
      lines.netProfit,
      2,
    );
    expect(lines.netProfit).toBeCloseTo(q.netProfit, 2);
  });

  it("has no tax on a loss", () => {
    expect(profitLines({ ...PLAN, ordersPerDay: 300 }).tax).toBe(0);
  });
});

describe("the equipment of a café: paid once, charged over ten years", () => {
  it("is 800,000 dollars a café, so 20,000 a quarter", () => {
    expect(OPENING_COST).toBe(800_000);
    expect(EQUIPMENT_CHARGE).toBe(20_000);
  });

  it("is inside what a café costs a quarter: the rest is rent and staff", () => {
    expect(CAFE_RUNNING_COST + EQUIPMENT_CHARGE).toBe(
      profitLines(ACTUAL).cafes / ACTUAL.cafes,
    );
  });
});

describe("cashFlow: from profit to the change in cash", () => {
  it("is the quarter that happened: net profit 0.94m, and 2.10m less cash", () => {
    expect(flow.netProfit).toBeCloseTo(941_684.1, 1);
    expect(flow.equipmentCharge).toBe(118 * 20_000);
    expect(flow.working).toBe(-1_700_000);
    expect(flow.operations).toBeCloseTo(1_601_684.1, 1);
    expect(flow.newEquipment).toBe(-3_200_000);
    expect(flow.loan).toBe(-500_000);
    expect(flow.change).toBeCloseTo(-2_098_315.9, 1);
  });

  it("pays for four cafés that are not open yet", () => {
    expect(MOVES.newEquipment).toBe(4 * OPENING_COST);
  });

  it("is better when suppliers wait, and worse when stock grows", () => {
    const with_ = (over: Partial<Moves>) =>
      cashFlow(ACTUAL, { ...MOVES, ...over }).change - flow.change;
    expect(with_({ billsToPay: MOVES.billsToPay + 100 })).toBeCloseTo(100, 6);
    expect(with_({ stock: MOVES.stock + 100 })).toBeCloseTo(-100, 6);
    expect(with_({ owedToUs: MOVES.owedToUs + 100 })).toBeCloseTo(-100, 6);
  });

  it.each([NaN, Infinity])("refuses a move that is %s", (stock) => {
    expect(() => cashFlow(ACTUAL, { ...MOVES, stock })).toThrow(RangeError);
  });
});

describe("the balance sheet: what it owns is what it owes and what is the owners'", () => {
  it("balances in June, by the owners' part", () => {
    expect(totalAssets(JUNE)).toBe(59_400_000);
    expect(ownersPart(JUNE)).toBe(34_400_000);
  });

  it("moves with the cash flow: cash by its change, the owners' part by the profit", () => {
    expect(september.cash - JUNE.cash).toBeCloseTo(flow.change, 2);
    expect(ownersPart(september) - ownersPart(JUNE)).toBeCloseTo(
      flow.netProfit,
      2,
    );
    expect(september.cash).toBeCloseTo(3_901_684.1, 1);
    expect(september.equipment).toBe(52_840_000);
  });

  it("refuses a quarter that would spend more cash than there is", () => {
    expect(() =>
      balanceAfter({ ...JUNE, cash: 1_000_000 }, ACTUAL, MOVES),
    ).toThrow(RangeError);
  });
});

describe("newCafe: one café that is as busy as the average, for a year of four quarters", () => {
  const cafe = newCafe(ACTUAL);

  it("makes a profit, and has not paid for itself", () => {
    expect(cafe.sales).toBeCloseTo(1_064_336, 2);
    expect(cafe.profit).toBeCloseTo(154_426.4, 1);
    expect(cafe.cashIn).toBeCloseTo(234_426.4, 1);
    expect(cafe.cashSoFar).toBeCloseTo(-565_573.6, 1);
    expect(cafe.equipment).toBe(720_000);
  });

  it("brings in more cash than profit, by the equipment charge", () => {
    expect(cafe.cashIn - cafe.profit).toBe(4 * EQUIPMENT_CHARGE);
  });
});

describe("coverAfterBorrowing: how many times operating profit pays the interest", () => {
  it("falls from 5.2 to 2.2 when 24 million more is borrowed at 7 percent", () => {
    expect(coverAfterBorrowing(ACTUAL, 0, 0.07)).toBeCloseTo(5.19, 2);
    expect(coverAfterBorrowing(ACTUAL, 30 * OPENING_COST, 0.07)).toBeCloseTo(
      2.16,
      2,
    );
  });

  it.each([
    [-1, 0.07],
    [1, -0.07],
    [NaN, 0.07],
  ])("refuses a loan of %s at %s", (loan, rate) => {
    expect(() => coverAfterBorrowing(ACTUAL, loan, rate)).toThrow(RangeError);
  });
});
