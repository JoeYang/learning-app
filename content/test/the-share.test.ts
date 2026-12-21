import { describe, expect, it } from "vitest";
import { NEXT } from "../src/financial-analysts/forecast";
import { SHARES, quarter } from "../src/financial-analysts/harbour-roast";
import { base, cafeCase } from "../src/financial-analysts/the-case";
import {
  ALEX_NEAR_RIVAL,
  PEERS,
  PRICE,
  PRICE_AFTER,
  TARGET,
  atPe,
  dollarsSay,
  earnings,
  growthInPrice,
  noGrowth,
  noGrowthAt,
  pe,
  plan,
  planPerShare,
  price,
} from "../src/financial-analysts/the-share";

describe("the share before the plan", () => {
  it("earns four quarters of the base case a share next year, to the cent", () => {
    expect(4 * quarter(NEXT.base).perShare).toBeCloseTo(0.2115, 4);
    expect(earnings).toBe(0.21);
  });

  it("costs about 19 times that profit", () => {
    expect(PRICE).toBe(4);
    expect(pe).toBeCloseTo(19.05, 2);
  });

  it("would be worth $2.10 if it never grew, so the price assumes $1.90 of growth", () => {
    expect(noGrowth).toBeCloseTo(2.1, 9);
    expect(growthInPrice).toBeCloseTo(1.9, 9);
    expect(noGrowth + growthInPrice).toBeCloseTo(PRICE, 12);
  });

  it("is worth less at a higher rate", () => {
    expect(price(noGrowthAt(0.08))).toBe("$2.63");
    expect(price(noGrowthAt(0.12))).toBe("$1.75");
  });

  it.each([
    ["a rate of 0", 0],
    ["a rate below 0", -0.05],
    ["a rate that is not a number", Number.NaN],
  ])("refuses %s", (_what, rate) => {
    expect(() => noGrowthAt(rate)).toThrow(RangeError);
  });
});

describe("the peers and the target", () => {
  it("has a peer like Harbour Roast, and an average that is not it", () => {
    expect(PEERS.map((p) => p.pe)).toEqual([30, 19, 13]);
    const mean = PEERS.reduce((sum, p) => sum + p.pe, 0) / PEERS.length;
    expect(mean).toBeGreaterThan(20);
  });

  it("values the share at 16, 19 and 22 times its profit", () => {
    expect(price(atPe(16))).toBe("$3.36");
    expect(price(atPe(19))).toBe("$3.99");
    expect(price(atPe(22))).toBe("$4.62");
  });

  it("refuses a multiple that is not above 0", () => {
    expect(() => atPe(0)).toThrow(RangeError);
    expect(() => atPe(Number.NaN)).toThrow(RangeError);
  });

  it("sets a target a little under the price after the news", () => {
    expect(TARGET).toBe(4);
    expect(PRICE_AFTER).toBe(4.1);
    expect(TARGET).toBeLessThan(PRICE_AFTER);
  });
});

describe("planPerShare: what 30 cafés add to a share, after tax", () => {
  it("adds 60 cents if they match today's average", () => {
    expect(plan.base).toBeCloseTo(0.6048, 4);
  });

  it("adds 6 cents at Alex's guess for the cafés near the rival", () => {
    expect(ALEX_NEAR_RIVAL).toBe(385);
    expect(plan.nearRival).toBeCloseTo(0.0591, 4);
  });

  it("is a café built like Sam's, times 30, shared among the shares", () => {
    expect(plan.base).toBeCloseTo((30 * base.npv) / SHARES, 12);
    expect(plan.nearRival).toBeCloseTo(
      (30 * cafeCase(ALEX_NEAR_RIVAL).npv) / SHARES,
      12,
    );
  });

  it("explains only a part of the growth in the price", () => {
    expect(plan.base).toBeLessThan(growthInPrice / 2);
  });

  it("refuses orders below 0", () => {
    expect(() => planPerShare(-1)).toThrow(RangeError);
  });
});

describe("price and dollarsSay: a share price for the slide and for the voice", () => {
  it.each([
    [4, "$4.00", "4 dollars"],
    [4.1, "$4.10", "4 dollars 10"],
    [0.21 / 0.08, "$2.63", "2 dollars 63"],
    [0.6048, "$0.60", "60 cents"],
    [1, "$1.00", "1 dollar"],
  ])("says %s as %s and %s", (amount, shown, said) => {
    expect(price(amount)).toBe(shown);
    expect(dollarsSay(amount)).toBe(said);
  });

  it.each([
    ["below 0", -1],
    ["not a number", Number.NaN],
  ])("refuses a price %s", (_what, amount) => {
    expect(() => dollarsSay(amount)).toThrow(RangeError);
  });
});
