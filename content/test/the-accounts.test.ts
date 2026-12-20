import { describe, expect, it } from "vitest";
import { pct, usd } from "../src/financial-analysts/harbour-roast";
import {
  brief,
  cafe,
  expansion,
  flow,
  lines,
  margin,
  owners,
  payback,
  profitGrowth,
  quartersOfCash,
  september,
  thousands,
  thousandsSay,
} from "../src/financial-analysts/the-accounts";

describe("the accounts, as the slides show them", () => {
  it("shows a cash flow whose rounded lines add up", () => {
    const shown = [flow.operations, flow.newEquipment, flow.loan, flow.change];
    expect(shown.map((a) => usd(a, { sign: true }))).toEqual([
      "+$1.60m",
      "−$3.20m",
      "−$0.50m",
      "−$2.10m",
    ]);
    expect(
      [flow.netProfit, flow.equipmentCharge, flow.working].map((a) => usd(a)),
    ).toEqual(["$0.94m", "$2.36m", "−$1.70m"]);
  });

  it("shows two sides of a balance sheet that are equal after rounding", () => {
    const owns = [
      september.cash,
      september.stock,
      september.owedToUs,
      september.equipment,
    ].map((a) => usd(a));
    expect(owns).toEqual(["$3.90m", "$1.90m", "$0.70m", "$52.84m"]);
    expect(
      [september.billsToPay, september.loan, owners.september].map((a) =>
        usd(a),
      ),
    ).toEqual(["$4.50m", "$19.50m", "$35.34m"]);
  });

  it("says in words what the numbers do: profit up 81%, under two quarters of cash", () => {
    expect(pct(profitGrowth, 0)).toBe("+81%");
    expect(usd(lines.netProfit)).toBe("$0.94m");
    expect(quartersOfCash).toBeCloseTo(1.86, 2);
    expect(margin).toEqual({ lastYear: 3.4, plan: 4.3, actual: 5 });
  });

  it("is a new café that pays for itself in 3.4 years", () => {
    expect(payback).toBeCloseTo(3.41, 2);
    expect(thousands(cafe.cashIn)).toBe("$234,000");
  });

  it("is a plan for 30 cafés that costs 24 million, at 1.68 million of interest a year", () => {
    expect(expansion.cost).toBe(24_000_000);
    expect(expansion.interestPerYear).toBeCloseTo(1_680_000, 2);
    expect(expansion.cashPerYear).toBeCloseTo(7_032_792, 0);
    expect(expansion.coverNow).toBeCloseTo(5.2, 1);
    expect(expansion.coverAfter).toBeCloseTo(2.2, 1);
  });
});

describe("brief: a round amount in millions, with no empty places", () => {
  it.each([
    [24_000_000, "$24m"],
    [800_000, "$0.8m"],
    [1_680_000, "$1.68m"],
    [-2_098_316, "−$2.1m"],
  ])("writes %s as %s", (amount, shown) => {
    expect(brief(amount)).toBe(shown);
  });

  it("refuses an amount that is not a number", () => {
    expect(() => brief(NaN)).toThrow(RangeError);
  });
});

describe("thousands: a smaller amount, for a slide and for the voice", () => {
  it.each([
    [234_426, "$234,000", "234 thousand dollars"],
    [-565_574, "−$566,000", "566 thousand dollars"],
    [-400, "$0", "0 thousand dollars"],
  ])("writes %s as %s and says %s", (amount, shown, said) => {
    expect(thousands(amount)).toBe(shown);
    expect(thousandsSay(amount)).toBe(said);
  });

  it.each([NaN, Infinity])("refuses %s", (amount) => {
    expect(() => thousands(amount)).toThrow(RangeError);
    expect(() => thousandsSay(amount)).toThrow(RangeError);
  });
});
