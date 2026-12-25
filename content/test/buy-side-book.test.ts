import { describe, expect, it } from "vitest";
import exercisesDeck from "../src/buy-side-desk-15-exercises";
import {
  MANDATE,
  ORDER,
  alphaPercent,
  aud,
  betaNetAfterBuy,
  betaNetAfterSell,
  cashForGap,
  ledgerGap,
  daysToLiquidate,
  exposure,
  futuresToSell,
  drawdownAction,
  gainToRecover,
  impactBps,
  investorKeeps,
  practiceFillPrice,
  practiceGrossPercent,
  largestLong,
  limitUsage,
  recordGap,
  RISK,
  riskBreachesExpected,
  riskDailyVolatility,
  riskExpectedShortfall,
  riskSpreadLoss,
  riskValueAtRisk,
  shareWhereImpactIs,
  shortfall,
  slippageBps,
  type Order,
  kellyBet,
  kellyLeverage,
  logGrowth,
  portfolioVolatility,
  positionByStop,
  positionByVolatility,
  volatilityFloor,
  settlementDay,
  type Weekday,
  ARBITRAGE,
  arbitrageFairValue,
  arbitrageMarginCall,
  arbitrageSide,
  arbitrageTrade,
} from "../src/buy-side-desk/book";

const order = (change: Partial<Order>): Order => ({ ...ORDER, ...change });

describe("session 7: the shortfall of the guide's buy order", () => {
  const s = shortfall(ORDER);

  it("sets the paper gain against the real one", () => {
    expect(s.paper).toBeCloseTo(20_000, 6);
    expect(Math.round(s.real)).toBe(8_797);
    expect(s.decidedValue).toBe(2_000_000);
  });

  it("is the gap, in dollars and in basis points of the value decided", () => {
    expect(Math.round(s.total.dollars)).toBe(11_203);
    expect(Math.round(s.total.bps)).toBe(56);
    expect(s.total.dollars).toBeCloseTo(s.paper - s.real, 6);
  });

  it.each([
    ["delay", 1_600, 8],
    ["impact", 4_800, 24],
    ["opportunity", 4_000, 20],
    ["commission", 803, 4],
  ] as const)("has a %s part of %d dollars", (part, dollars, bps) => {
    expect(Math.round(s[part].dollars)).toBe(dollars);
    expect(Math.round(s[part].bps)).toBe(bps);
  });

  it("splits into the four parts with nothing left over", () => {
    const sum = [s.delay, s.impact, s.opportunity, s.commission];
    expect(sum.reduce((a, p) => a + p.dollars, 0)).toBeCloseTo(
      s.total.dollars,
      6,
    );
  });

  it("gives 108 basis points for the guide's check question", () => {
    const check = shortfall({
      decided: 50_000,
      decisionPrice: 10,
      arrivalPrice: 10,
      filled: 40_000,
      averageFill: 10.06,
      close: 10.3,
      commissionBps: 0,
    });
    expect(Math.round(check.total.bps)).toBe(108);
    expect(check.commission.dollars).toBe(0);
  });

  it("has no opportunity cost when all of the order fills", () => {
    expect(shortfall(order({ filled: 100_000 })).opportunity.dollars).toBe(0);
  });
});

describe("session 7: the square-root rule", () => {
  it.each([
    [0.01, 20],
    [0.04, 40],
    [0.1, 63],
    [0.25, 100],
  ])(
    "costs a share %d of a day's volume %d bps at 2%% volatility",
    (s, bps) => {
      expect(Math.round(impactBps(0.02, s))).toBe(bps);
    },
  );

  it("gives 45 basis points for the guide's check question", () => {
    expect(impactBps(0.015, 0.09)).toBeCloseTo(45, 6);
  });

  it("costs nothing for no order, and one volatility for a whole day", () => {
    expect(impactBps(0.02, 0)).toBe(0);
    expect(impactBps(0.02, 1)).toBeCloseTo(200, 6);
  });

  it("finds where impact eats an edge: 30 bps is gone at 2.25% of volume", () => {
    expect(shareWhereImpactIs(30, 0.02)).toBeCloseTo(0.0225, 9);
  });
});

describe("session 7: slippage against a benchmark, and money", () => {
  it("says a buy at 20.08 beat a VWAP of 20.10 by about 10 bps", () => {
    expect(Math.round(slippageBps(ORDER.averageFill, 20.1))).toBe(-10);
  });

  it("writes Australian dollars to the whole dollar", () => {
    expect(aud(11_203.2)).toBe("A$11,203");
    expect(aud(-803.2)).toBe("−A$803");
  });
});

describe("session 7: what the book refuses", () => {
  it.each([
    ["filled more than decided", { filled: 100_001 }, "100001"],
    ["a decided volume of zero", { decided: 0 }, "decided.*0"],
    ["a filled volume below zero", { filled: -5 }, "filled.*-5"],
    ["a decision price of zero", { decisionPrice: 0 }, "decisionPrice.*0"],
    ["an arrival price below zero", { arrivalPrice: -1 }, "arrivalPrice.*-1"],
    ["a fill that is not a number", { averageFill: NaN }, "averageFill.*NaN"],
    ["an endless close", { close: Infinity }, "close.*Infinity"],
    ["a commission below zero", { commissionBps: -5 }, "commissionBps.*-5"],
  ])("refuses %s", (_what, change, named) => {
    expect(() => shortfall(order(change))).toThrow(new RegExp(named));
  });

  it.each([-0.01, 1.01, NaN])("refuses a share of volume of %d", (share) => {
    expect(() => impactBps(0.02, share)).toThrow(String(share));
  });

  it.each([0, -0.02, NaN, Infinity])("refuses a volatility of %d", (vol) => {
    expect(() => impactBps(vol, 0.1)).toThrow(String(vol));
    expect(() => shareWhereImpactIs(30, vol)).toThrow(String(vol));
  });

  it.each([0, -30, NaN])("refuses an edge of %d bps", (edge) => {
    expect(() => shareWhereImpactIs(edge, 0.02)).toThrow(String(edge));
  });

  it("refuses an edge that no order within one day's volume can eat", () => {
    expect(() => shareWhereImpactIs(300, 0.02)).toThrow("300");
  });

  it("refuses a price of zero against a benchmark, and money that is no number", () => {
    expect(() => slippageBps(20, 0)).toThrow("benchmark");
    expect(() => slippageBps(0, 20)).toThrow("price");
    expect(() => aud(NaN)).toThrow("NaN");
  });
});

describe("session 1: what the investor keeps", () => {
  const hedge = { gross: 12, assetCharge: 2, profitShare: 0.2 };
  const pod = { gross: 15, assetCharge: 6.5, profitShare: 0.2 };

  it.each([
    ["2 and 20 on 12%", hedge, 8],
    ["a pod shop's pass-through on 15%", pod, 6.8],
    ["the new case on 16%", { ...pod, gross: 16, assetCharge: 7 }, 7.2],
  ])("takes the charge, then the share: %s", (_name, fees, kept) => {
    expect(investorKeeps(fees)).toBeCloseTo(kept, 9);
  });

  it("is 45% of what the pod shop earned", () => {
    expect(Math.round((investorKeeps(pod) / pod.gross) * 100)).toBe(45);
  });

  it("takes no share when the charge leaves no profit", () => {
    expect(investorKeeps({ ...hedge, gross: 1 })).toBe(-1);
    expect(investorKeeps({ ...hedge, gross: -5 })).toBe(-7);
  });

  it.each([NaN, Infinity])("refuses a return of %d", (gross) => {
    expect(() => investorKeeps({ ...hedge, gross })).toThrow("gross");
  });

  it.each([-1, NaN])("refuses an asset charge of %d", (assetCharge) => {
    expect(() => investorKeeps({ ...hedge, assetCharge })).toThrow(
      "assetCharge",
    );
  });

  it.each([-0.1, 1.1, NaN])("refuses a profit share of %d", (profitShare) => {
    expect(() => investorKeeps({ ...hedge, profitShare })).toThrow(
      "profitShare",
    );
  });
});

describe("session 1: what is left of a return after the market", () => {
  it.each([
    [9, 0.5, 12, 3],
    [10, 1.5, 8, -2],
    [9, 1, 12, -3],
  ])("fund %d%%, beta %d, market %d%%", (fund, beta, market, alpha) => {
    expect(alphaPercent(fund, beta, market)).toBeCloseTo(alpha, 9);
  });

  it("refuses a value that is no number, and names it", () => {
    expect(() => alphaPercent(NaN, 1, 8)).toThrow("fund");
    expect(() => alphaPercent(9, Infinity, 8)).toThrow("beta");
    expect(() => alphaPercent(9, 1, NaN)).toThrow("market");
  });
});

describe("session 2: the check before the trade and the match after it", () => {
  it("uses 105% of a limit of 4,000,000 with 3,800,000 held and 400,000 more", () => {
    expect(limitUsage(3_800_000, 400_000, 4_000_000)).toBeCloseTo(1.05, 10);
  });

  it("is exactly at the limit with nothing to spare", () => {
    expect(limitUsage(0, 4_000_000, 4_000_000)).toBe(1);
  });

  it.each([
    ["a holding below nothing", -1, 1, 10],
    ["a holding that is no number", Number.NaN, 1, 10],
    ["an order of nothing", 1, 0, 10],
    ["a limit of nothing", 1, 1, 0],
    ["a limit without end", 1, 1, Number.POSITIVE_INFINITY],
  ])("refuses %s", (_what, held, buy, limit) => {
    expect(() => limitUsage(held, buy, limit)).toThrow(RangeError);
  });

  it("finds the gap between three records of one holding", () => {
    expect(recordGap(40_000, 40_000, 38_500)).toBe(1_500);
    expect(recordGap(38_500, 40_000, 40_000)).toBe(1_500);
  });

  it("finds no gap when the three agree, also on nothing held", () => {
    expect(recordGap(40_000, 40_000, 40_000)).toBe(0);
    expect(recordGap(0, 0, 0)).toBe(0);
  });

  it.each([
    ["shares below nothing", -1, 1, 1],
    ["part of a share", 1, 1.5, 1],
    ["no number", 1, 1, Number.NaN],
  ])("refuses a record with %s", (_what, fund, broker, admin) => {
    expect(() => recordGap(fund, broker, admin)).toThrow(RangeError);
  });
});

describe("a ledger against a broker", () => {
  it("finds no gap between equal records, long or short", () => {
    expect(ledgerGap(20_000, 20_000)).toBe(0);
    expect(ledgerGap(-10_000, -10_000)).toBe(0);
    expect(ledgerGap(0, 0)).toBe(0);
  });

  it("gives the ledger's shares less the broker's", () => {
    expect(ledgerGap(5_000, 4_400)).toBe(600);
    expect(ledgerGap(4_400, 5_000)).toBe(-600);
    expect(ledgerGap(-10_000, -9_000)).toBe(-1_000);
  });

  it("prices the cash that a gap explains", () => {
    expect(cashForGap(600, 10.1)).toBeCloseTo(6_060, 6);
    expect(cashForGap(-600, 10.1)).toBeCloseTo(-6_060, 6);
    expect(cashForGap(0, 10.1)).toBe(0);
  });

  it.each([1.5, Number.NaN, Infinity])(
    "refuses records of %d shares",
    (bad) => {
      expect(() => ledgerGap(bad, 1)).toThrow(RangeError);
      expect(() => ledgerGap(bad, 1)).toThrow("ledger must be");
      expect(() => ledgerGap(1, bad)).toThrow("broker must be");
      expect(() => cashForGap(bad, 1)).toThrow("gap must be");
    },
  );

  it.each([0, -10.1, Number.NaN, Infinity])(
    "refuses a price of %d",
    (price) => {
      expect(() => cashForGap(600, price)).toThrow(RangeError);
      expect(() => cashForGap(600, price)).toThrow("price must be");
    },
  );
});

describe("session 3: the mandate of the practice book", () => {
  it("holds the limits of the guide's table", () => {
    expect(MANDATE).toEqual({
      capital: 10_000_000,
      grossMax: 2,
      netMax: 0.1,
      longMax: 0.05,
      shortMax: 0.03,
      sellDays: 2,
      volumeShare: 0.1,
      varMax: 0.01,
      flag: 0.03,
      cut: 0.05,
      stop: 0.075,
    });
  });

  it.each([
    [0.05, 5.3],
    [0.1, 11.1],
    [0.2, 25],
    [0.33, 49.3],
    [0.5, 100],
  ])("needs, after a fall of %s, a gain of %s percent", (fall, gain) => {
    expect(Number((gainToRecover(fall) * 100).toFixed(1))).toBe(gain);
  });

  it("needs no gain after no fall", () => {
    expect(gainToRecover(0)).toBe(0);
  });

  it.each([1, 1.5, -0.1, Number.NaN])("refuses a fall of %s", (fall) => {
    expect(() => gainToRecover(fall)).toThrow(RangeError);
  });

  it.each([
    [10_000_000, "none"],
    [9_700_001, "none"],
    [9_700_000, "flag"],
    [9_500_001, "flag"],
    [9_500_000, "cut"],
    [9_250_001, "cut"],
    [9_250_000, "stop"],
    [0, "stop"],
  ])("answers a book worth %s under a peak of A$10m: %s", (value, action) => {
    expect(drawdownAction(10_000_000, value)).toBe(action);
  });

  it("measures from the peak, not from the capital", () => {
    expect(drawdownAction(10_800_000, 10_200_000)).toBe("cut");
  });

  it("takes a new high as no fall", () => {
    expect(drawdownAction(10_000_000, 10_400_000)).toBe("none");
  });

  it.each([
    [0, 1],
    [Number.NaN, 1],
    [10, -1],
    [10, Number.NaN],
  ])("refuses a peak of %s with a value of %s", (peak, value) => {
    expect(() => drawdownAction(peak, value)).toThrow(RangeError);
  });

  it("takes the smaller of the two limits on a long position", () => {
    // Thinly traded: 2 days at 10% of A$2m a day.
    expect(largestLong(2_000_000)).toBe(400_000);
    // Heavily traded: 5% of the capital.
    expect(largestLong(50_000_000)).toBe(500_000);
  });

  it.each([0, -5, Number.NaN])(
    "refuses a day's trading of %s dollars",
    (value) => {
      expect(() => largestLong(value)).toThrow(RangeError);
    },
  );
});

// Session 4
import {
  breakEvenHitRate,
  expectancy,
  informationRatio,
} from "../src/buy-side-desk/book";

describe("session 4: what an edge is", () => {
  it.each([
    ["the guide's worked case", 0.48, 1.8, 1, 0.344],
    ["the guide's check question", 0.4, 3, 1, 0.6],
    ["the new case, right more than half", 0.55, 2, 3, -0.25],
  ])("finds the expectancy of %s", (_name, hit, win, loss, result) => {
    expect(expectancy(hit, win, loss)).toBeCloseTo(result, 9);
  });

  it("is the average loss when never right, and the average win when always", () => {
    expect(expectancy(0, 3, 1)).toBe(-1);
    expect(expectancy(1, 3, 1)).toBe(3);
  });

  it("breaks even at a hit rate of 35.7% when a win is 1.8 and a loss 1", () => {
    const even = breakEvenHitRate(1.8, 1);
    expect(even).toBeCloseTo(0.357, 3);
    expect(expectancy(even, 1.8, 1)).toBeCloseTo(0, 9);
  });

  it.each([
    [0.05, 100, 1, 0.5],
    [0.05, 400, 1, 1],
    [0.05, 400, 0.6, 0.6],
    [0.04, 225, 0.5, 0.3],
  ])(
    "gives skill %d on %d bets, %d carried out, a ratio of %d",
    (skill, bets, carried, ratio) => {
      expect(informationRatio(skill, bets, carried)).toBeCloseTo(ratio, 9);
    },
  );

  it("carries out all of a forecast unless told less", () => {
    expect(informationRatio(0.05, 100)).toBeCloseTo(0.5, 9);
  });

  it("is four times as high on 400 bets as on 25", () => {
    expect(
      informationRatio(0.05, 400) / informationRatio(0.05, 25),
    ).toBeCloseTo(4, 9);
  });

  it.each([-0.1, 1.1, NaN])("refuses a hit rate of %d", (hit) => {
    expect(() => expectancy(hit, 2, 1)).toThrow("hitRate");
  });

  it.each([0, -1, NaN, Infinity])("refuses a win or a loss of %d", (size) => {
    expect(() => expectancy(0.5, size, 1)).toThrow("averageWin");
    expect(() => expectancy(0.5, 1, size)).toThrow("averageLoss");
    expect(() => breakEvenHitRate(size, 1)).toThrow("averageWin");
    expect(() => breakEvenHitRate(1, size)).toThrow("averageLoss");
  });

  it.each([0, -0.05, 1.1, NaN])("refuses a skill of %d", (skill) => {
    expect(() => informationRatio(skill, 100)).toThrow("skill");
  });

  it.each([0, -4, 2.5, NaN, Infinity])("refuses %d bets a year", (bets) => {
    expect(() => informationRatio(0.05, bets)).toThrow("bets");
  });

  it.each([-0.1, 1.1, NaN])("refuses a carried share of %d", (carried) => {
    expect(() => informationRatio(0.05, 100, carried)).toThrow("carried");
  });
});

describe("session 5: sizing", () => {
  it("lets the dollar size fall out of a daily risk budget", () => {
    expect(positionByVolatility(10_000, 0.02)).toBeCloseTo(500_000, 6);
    expect(positionByVolatility(10_000, 0.04)).toBeCloseTo(250_000, 6);
    expect(positionByVolatility(7_500, 0.025)).toBeCloseTo(300_000, 6);
  });

  it("sizes so that the stop costs the loss accepted", () => {
    expect(positionByStop(25_000, 0.08)).toBeCloseTo(312_500, 6);
    expect(positionByStop(20_000, 0.05)).toBeCloseTo(400_000, 6);
  });

  it("gives the volatility of equal positions, and its floor", () => {
    expect(portfolioVolatility(30, 1, 0.3)).toBeCloseTo(30, 9);
    expect(portfolioVolatility(30, 20, 0)).toBeCloseTo(6.708, 3);
    expect(portfolioVolatility(30, 20, 0.3)).toBeCloseTo(17.364, 3);
    expect(volatilityFloor(30, 0.3)).toBeCloseTo(16.432, 3);
    expect(volatilityFloor(40, 0.25)).toBeCloseTo(20, 9);
    expect(portfolioVolatility(30, 1e9, 0.3)).toBeCloseTo(16.432, 3);
  });

  it("gives the Kelly size of a bet and of an investment", () => {
    expect(kellyBet(0.55, 1)).toBeCloseTo(0.1, 9);
    expect(kellyLeverage(0.03, 0.06)).toBeCloseTo(8.333, 3);
  });

  it("grows fastest at Kelly, three quarters as fast at half, and not at all on half the edge", () => {
    const full = kellyLeverage(0.03, 0.06);
    expect(logGrowth(0.03, 0.06, full)).toBeCloseTo(0.125, 9);
    expect(logGrowth(0.03, 0.06, full / 2)).toBeCloseTo(0.09375, 9);
    expect(logGrowth(0.015, 0.06, full)).toBeCloseTo(0, 9);
  });

  it.each([0, -1, NaN, Infinity])("refuses %d as a size input", (bad) => {
    expect(() => positionByVolatility(bad, 0.02)).toThrow("riskBudget");
    expect(() => positionByVolatility(10_000, bad)).toThrow("dailyVolatility");
    expect(() => positionByStop(bad, 0.08)).toThrow("lossAccepted");
    expect(() => positionByStop(25_000, bad)).toThrow("stopDistance");
    expect(() => kellyLeverage(0.03, bad)).toThrow("volatility");
    expect(() => portfolioVolatility(bad, 20, 0.3)).toThrow("volatility");
  });

  it.each([-0.1, 1.1, NaN])(
    "refuses a correlation or a chance of %d",
    (bad) => {
      expect(() => volatilityFloor(30, bad)).toThrow("correlation");
      expect(() => portfolioVolatility(30, 20, bad)).toThrow("correlation");
      expect(() => kellyBet(bad, 1)).toThrow("winChance");
    },
  );

  it.each([0, -3, 2.5, NaN])("refuses %d positions", (count) => {
    expect(() => portfolioVolatility(30, count, 0.3)).toThrow("positions");
  });

  it("refuses a bet with no odds or no edge, and a growth of no number", () => {
    expect(() => kellyBet(0.55, 0)).toThrow("odds");
    expect(() => kellyBet(0.45, 1)).toThrow("edge");
    expect(() => kellyLeverage(NaN, 0.06)).toThrow("excessReturn");
    expect(() => logGrowth(0.03, 0.06, NaN)).toThrow("leverage");
  });
});

// Session 6
describe("session 6: the exposure of the book and its hedge", () => {
  const morning = exposure(
    10_000_000,
    [{ value: 8_000_000, beta: 1.1 }],
    [{ value: 6_000_000, beta: 0.9 }],
  );

  it("gives gross, net and beta-adjusted net in dollars and as shares", () => {
    expect(morning.gross.dollars).toBe(14_000_000);
    expect(morning.gross.share).toBeCloseTo(1.4, 9);
    expect(morning.net.dollars).toBe(2_000_000);
    expect(morning.net.share).toBeCloseTo(0.2, 9);
    expect(morning.betaNet.dollars).toBeCloseTo(3_400_000, 6);
    expect(morning.betaNet.share).toBeCloseTo(0.34, 9);
  });

  it("sells 17 SPI 200 futures at an index of 8,000", () => {
    expect(futuresToSell(morning.betaNet.dollars, 8_000)).toBe(17);
    expect(futuresToSell(0, 8_000)).toBe(0);
  });

  it("counts the days to sell a position", () => {
    expect(daysToLiquidate(500_000, 4_000_000, 0.1)).toBeCloseTo(1.25, 9);
    expect(daysToLiquidate(1_200_000, 2_000_000, 0.15)).toBeCloseTo(4, 9);
  });

  it("tests the book as if a buy had filled", () => {
    expect(betaNetAfterBuy(0.08, 150_000, 1.6, 10_000_000)).toBeCloseTo(
      0.104,
      9,
    );
  });

  it("takes a sell or a short off the net", () => {
    expect(betaNetAfterSell(0.08, 150_000, 1.6, 10_000_000)).toBeCloseTo(
      0.056,
      9,
    );
  });

  it("leaves the net alone for a sell at a beta of 0", () => {
    expect(betaNetAfterSell(0.02, 400_000, 0, 10_000_000)).toBe(0.02);
  });

  it("lets a sell take the net through zero", () => {
    expect(betaNetAfterSell(0.02, 400_000, 1, 10_000_000)).toBeCloseTo(
      -0.02,
      9,
    );
  });

  it.each<[string, Parameters<typeof betaNetAfterSell>]>([
    ["netNow", [NaN, 1, 1, 1]],
    ["netNow", [Infinity, 1, 1, 1]],
    ["sell", [0, 0, 1, 1]],
    ["sell", [0, -1, 1, 1]],
    ["sell", [0, NaN, 1, 1]],
    ["sell", [0, Infinity, 1, 1]],
    ["beta", [0, 1, NaN, 1]],
    ["beta", [0, 1, Infinity, 1]],
    ["capital", [0, 1, 1, 0]],
    ["capital", [0, 1, 1, -1]],
    ["capital", [0, 1, 1, NaN]],
    ["capital", [0, 1, 1, Infinity]],
  ])("refuses a bad %s before a sell: %j", (name, args) => {
    expect(() => betaNetAfterSell(...args)).toThrow(RangeError);
    expect(() => betaNetAfterSell(...args)).toThrow(`${name} must be`);
  });

  it.each([0, -1, NaN, Infinity])("refuses a capital of %d", (capital) => {
    expect(() => exposure(capital, [], [])).toThrow("capital");
    expect(() => betaNetAfterBuy(0, 1, 1, capital)).toThrow("capital");
  });

  it.each([0, -1, NaN])("refuses a position of %d", (value) => {
    expect(() => exposure(1, [{ value, beta: 1 }], [])).toThrow("value");
    expect(() => daysToLiquidate(value, 1, 0.1)).toThrow("position");
  });

  it.each([NaN, Infinity])("refuses a beta of %d", (beta) => {
    expect(() => exposure(1, [], [{ value: 1, beta }])).toThrow("beta");
    expect(() => betaNetAfterBuy(0, 1, beta, 1)).toThrow("beta");
  });

  it("refuses a buy of nothing and a net that is no number", () => {
    expect(() => betaNetAfterBuy(0, 0, 1, 1)).toThrow("buy");
    expect(() => betaNetAfterBuy(NaN, 1, 1, 1)).toThrow("netNow");
  });

  it.each([-1, NaN, Infinity])("has nothing to sell for %d", (net) => {
    expect(() => futuresToSell(net, 8_000)).toThrow("betaNet");
  });

  it("refuses an index level of nothing", () => {
    expect(() => futuresToSell(1, 0)).toThrow("indexLevel");
  });

  it("refuses a market that trades nothing, or a share of it over 1", () => {
    expect(() => daysToLiquidate(1, 0, 0.1)).toThrow("dailyValue");
    expect(() => daysToLiquidate(1, 1, 0)).toThrow("volumeShare");
    expect(() => daysToLiquidate(1, 1, 1.5)).toThrow("volumeShare");
  });
});

describe("session 9: the day a trade settles", () => {
  it.each([
    ["Monday", 2, "Wednesday"],
    ["Thursday", 2, "Monday"],
    ["Friday", 2, "Tuesday"],
    ["Thursday", 1, "Friday"],
    ["Friday", 1, "Monday"],
  ] as const)("a trade on %s at T+%d settles on %s", (day, cycle, settles) => {
    expect(settlementDay(day, cycle)).toBe(settles);
  });

  it.each([0, -1, 1.5, NaN, Infinity])("refuses a cycle of %d days", (days) => {
    expect(() => settlementDay("Monday", days)).toThrow("business days");
  });

  it("refuses a trade on a day with no market", () => {
    expect(() => settlementDay("Sunday" as Weekday, 2)).toThrow("Sunday");
  });
});

// Session 8
import {
  CAPITAL,
  DAY,
  FUND_YEARS,
  PAID_IN,
  dayPnl,
  investorResult,
  timeWeighted,
  type Day,
} from "../src/buy-side-desk/book";

describe("session 8: booking, P&L and NAV", () => {
  const day = dayPnl(DAY);

  it("explains the worked day line by line", () => {
    expect(day.position.map(Math.round)).toEqual([8_000, -3_000]);
    expect(day.trading.map(Math.round)).toEqual([-250]);
    expect(Math.round(day.interest)).toBe(-121);
    expect(Math.round(day.borrowFee)).toBe(-33);
    expect(Math.round(day.commission)).toBe(-25);
    expect(Math.round(day.total)).toBe(4_571);
    expect(((day.total / CAPITAL) * 10_000).toFixed(1)).toBe("4.6");
  });

  it("counts a sale from the fill to the close", () => {
    const sale = dayPnl({
      ...DAY,
      positions: [{ shares: 10_000, from: 6, to: 6.5 }],
      trades: [{ shares: -4_000, fill: 6.2, close: 6.5 }],
      borrowedCash: { amount: 0, rate: 0 },
      borrowedShares: { amount: 0, rate: 0 },
      commissionBps: 0,
    });
    expect(Math.round(sale.total)).toBe(3_800);
  });

  it("shows a loss on a purchase that closes below its fill", () => {
    const bought = dayPnl({
      ...DAY,
      positions: [{ shares: 8_000, from: 5, to: 5.5 }],
      trades: [{ shares: 2_000, fill: 5.8, close: 5.5 }],
      borrowedCash: { amount: 0, rate: 0 },
      borrowedShares: { amount: 0, rate: 0 },
      commissionBps: 0,
    });
    expect(Math.round(bought.position[0] ?? 0)).toBe(4_000);
    expect(Math.round(bought.trading[0] ?? 0)).toBe(-600);
    expect(Math.round(bought.total)).toBe(3_400);
  });

  it("chains the yearly returns for the time-weighted return", () => {
    const fund = timeWeighted(FUND_YEARS);
    expect((fund.total * 100).toFixed(1)).toBe("8.0");
    expect((fund.yearly * 100).toFixed(1)).toBe("3.9");
  });

  it("counts every dollar for its time in the money-weighted return", () => {
    const investor = investorResult(FUND_YEARS, PAID_IN);
    expect(investor.paidIn).toBe(10_000_000);
    expect(Math.round(investor.value)).toBe(9_180_000);
    expect(Math.round(investor.gain)).toBe(-820_000);
    expect((investor.yearly * 100).toFixed(1)).toBe("-7.5");
  });

  it("can put the investor above the manager", () => {
    const investor = investorResult([-0.2, 0.3], PAID_IN);
    expect(Math.round(investor.gain)).toBe(2_740_000);
    expect(investor.yearly).toBeGreaterThan(timeWeighted([-0.2, 0.3]).yearly);
  });

  it("finds a money-weighted return above 100% a year", () => {
    expect(investorResult([2], [1]).yearly).toBeCloseTo(2, 9);
  });

  const bad: [string, Partial<Day>, string][] = [
    [
      "a price of nothing",
      { positions: [{ shares: 1, from: 0, to: 1 }] },
      "from",
    ],
    ["no close", { positions: [{ shares: 1, from: 1, to: NaN }] }, "to"],
    [
      "a share count that is no number",
      { positions: [{ shares: NaN, from: 1, to: 1 }] },
      "shares",
    ],
    [
      "a fill of nothing",
      { trades: [{ shares: 1, fill: 0, close: 1 }] },
      "fill",
    ],
    [
      "a trade with no close",
      { trades: [{ shares: 1, fill: 1, close: -1 }] },
      "close",
    ],
    ["a negative loan", { borrowedCash: { amount: -1, rate: 0 } }, "amount"],
    [
      "a rate that is no number",
      { borrowedShares: { amount: 1, rate: NaN } },
      "rate",
    ],
    ["a negative commission", { commissionBps: -1 }, "commissionBps"],
  ];

  it.each(bad)("refuses %s", (_, change, name) => {
    expect(() => dayPnl({ ...DAY, ...change })).toThrow(name);
  });

  it("refuses returns that cannot be", () => {
    expect(() => timeWeighted([])).toThrow("returns");
    expect(() => timeWeighted([-1])).toThrow("return");
    expect(() => timeWeighted([NaN])).toThrow("return");
    expect(() => investorResult([0.1], [1, 1])).toThrow("paidIn");
    expect(() => investorResult([0.1], [-1])).toThrow("paidIn");
    expect(() => investorResult([0.1], [0])).toThrow("paidIn");
  });
});

// Session 10
import {
  PERFORMANCE,
  performanceCalmar,
  performanceConfidence,
  performanceInformationRatio,
  performanceSharpe,
  performanceYearsNeeded,
} from "../src/buy-side-desk/book";

describe("session 10: performance, and the test of luck", () => {
  it("gives the guide's answers to its check questions and its levels", () => {
    expect(performanceSharpe(6, 8)).toBe(0.75);
    expect(performanceYearsNeeded(0.8)).toBeCloseTo(6.25, 10);
    expect([0.5, 1, 2].map(performanceYearsNeeded)).toEqual([16, 4, 1]);
  });

  it("scores the two simulated years as the guide does, short of 2", () => {
    const score = performanceConfidence(PERFORMANCE.sharpe, PERFORMANCE.years);
    expect(score.toFixed(2)).toBe(PERFORMANCE.confidence.toFixed(2));
    expect(score).toBeLessThan(2);
  });

  it("computes the ratios of the new questions", () => {
    expect(performanceCalmar(9, -12)).toBe(0.75);
    expect(performanceCalmar(6, -4)).toBe(1.5);
    expect(performanceInformationRatio(8, 6, 5)).toBeCloseTo(0.4, 10);
  });

  it("keeps a loss of money negative", () => {
    expect(performanceSharpe(-4, 8)).toBe(-0.5);
    expect(performanceInformationRatio(3, 5, 4)).toBe(-0.5);
  });

  it.each([
    ["a volatility of 0", () => performanceSharpe(6, 0), /volatility/],
    ["a return of NaN", () => performanceSharpe(Number.NaN, 8), /return/],
    ["a Sharpe ratio of 0", () => performanceYearsNeeded(0), /Sharpe/],
    ["no years", () => performanceConfidence(1, 0), /years/],
    ["an endless Sharpe", () => performanceConfidence(Infinity, 1), /Sharpe/],
    ["a drawdown of 0", () => performanceCalmar(5, 0), /drawdown/],
    ["a drawdown above 0", () => performanceCalmar(5, 6), /drawdown/],
    ["no tracking error", () => performanceInformationRatio(8, 6, 0), /error/],
  ])("refuses %s", (_name, call, message) => {
    expect(call).toThrow(RangeError);
    expect(call).toThrow(message);
  });
});

describe("session 11: the risk report", () => {
  const daily = riskDailyVolatility(RISK.annualVolatility);

  it("turns 6% a year into 0.38% a day", () => {
    expect(RISK.annualVolatility).toBe(0.06);
    expect(daily * 100).toBeCloseTo(0.378, 3);
  });

  it("computes the three value-at-risk lines of the guide", () => {
    const capital = MANDATE.capital;
    expect(riskValueAtRisk(capital, daily, RISK.z95)).toBeCloseTo(62_174, -2);
    expect(riskValueAtRisk(capital, daily, RISK.z99)).toBeCloseTo(87_914, -2);
    expect(riskValueAtRisk(capital, daily, RISK.z99, 10)).toBeCloseTo(
      278_009,
      -2,
    );
    expect(riskValueAtRisk(5_000_000, 0.005, RISK.z95)).toBeCloseTo(41_125, 6);
  });

  it("loses on the spread of longs and shorts", () => {
    const { longs, shorts } = RISK;
    expect(riskSpreadLoss(longs, shorts, -0.05, 0.05)).toBeCloseTo(700_000, 6);
    expect(riskSpreadLoss(longs, shorts, 0, 0.2)).toBeCloseTo(1_200_000, 6);
  });

  it("averages the days that cross the line, and only those", () => {
    expect(riskExpectedShortfall([10, 55, 60, 50, 70, 95], 50)).toBeCloseTo(
      70,
      9,
    );
  });

  it("expects 12 or 13 breaches in a year at 95%", () => {
    expect(riskBreachesExpected(250, 0.95)).toBeCloseTo(12.5, 9);
    expect(riskBreachesExpected(252, 0.95)).toBeCloseTo(12.6, 9);
  });

  it("refuses a value that cannot be, by name", () => {
    expect(() => riskDailyVolatility(0)).toThrow(/annual/);
    expect(() => riskValueAtRisk(0, 0.01, 1.645)).toThrow(/capital/);
    expect(() => riskValueAtRisk(1, Number.NaN, 1.645)).toThrow(/daily/);
    expect(() => riskValueAtRisk(1, 0.01, -1)).toThrow(/multiplier/);
    expect(() => riskValueAtRisk(1, 0.01, 1.645, 0)).toThrow(/days/);
    expect(() => riskSpreadLoss(0, 1, 0, 0)).toThrow(/longs/);
    expect(() => riskSpreadLoss(1, 1, Number.NaN, 0)).toThrow(/longMove/);
    expect(() => riskSpreadLoss(1, 1, 0, Number.NaN)).toThrow(/shortMove/);
    expect(() => riskExpectedShortfall([1, 2], 5)).toThrow(/no day/);
    expect(() => riskExpectedShortfall([Number.NaN], 0)).toThrow(/loss/);
    expect(() => riskBreachesExpected(0, 0.95)).toThrow(/days/);
    expect(() => riskBreachesExpected(250, 1)).toThrow(/level/);
  });
});

// Session 12
import {
  REVIEW_MONTH,
  reviewAttribution,
  reviewCostShare,
  reviewShortSelection,
} from "../src/buy-side-desk/book";

describe("session 12: where the P&L came from", () => {
  const month = REVIEW_MONTH;

  it("splits each side into the market's part and selection", () => {
    const { longs, shorts, hedge } = reviewAttribution(month);
    expect(longs.market).toBeCloseTo(176_000, 6);
    expect(longs.selection).toBeCloseTo(72_000, 6);
    expect(shorts.market).toBeCloseTo(-108_000, 6);
    expect(shorts.selection).toBeCloseTo(24_000, 6);
    expect(hedge).toEqual({ actual: -68_000, market: -68_000, selection: 0 });
  });

  it("adds up to the month of the guide", () => {
    const result = reviewAttribution(month);
    expect(result.market).toBeCloseTo(0, 6);
    expect(result.selection).toBeCloseTo(96_000, 6);
    expect(result.total).toBeCloseTo(74_000, 6);
    expect(result.total / month.capital).toBeCloseTo(0.0074, 9);
    expect(reviewCostShare(month.costs, result.selection)).toBeCloseTo(
      0.229,
      3,
    );
  });

  it("judges a short against the market, not zero", () => {
    expect(reviewShortSelection(1, 1, 2)).toBeCloseTo(1, 9);
    expect(reviewShortSelection(3, 1, 2)).toBeCloseTo(-1, 9);
  });

  it("refuses a value that cannot be, by name", () => {
    const { longs, shorts } = month;
    const bad = (change: Partial<typeof month>) => () =>
      reviewAttribution({ ...month, ...change });
    expect(bad({ market: Number.NaN })).toThrow(/market/);
    expect(bad({ longs: { ...longs, value: -1 } })).toThrow(/longs/);
    expect(bad({ shorts: { ...shorts, value: 1 } })).toThrow(/shorts/);
    expect(bad({ longs: { ...longs, beta: Number.NaN } })).toThrow(/beta/);
    expect(bad({ shorts: { ...shorts, actual: Infinity } })).toThrow(/actual/);
    expect(bad({ hedge: Number.NaN })).toThrow(/hedge/);
    expect(bad({ costs: -1 })).toThrow(/costs/);
    expect(() => reviewCostShare(-1, 1)).toThrow(/costs/);
    expect(() => reviewCostShare(1, 0)).toThrow(/selection/);
    expect(() => reviewShortSelection(Number.NaN, 1, 1)).toThrow(/fund/);
  });
});

describe("session 13: index arbitrage", () => {
  const trade = arbitrageTrade(ARBITRAGE);

  it("prices the future as index plus interest less dividends", () => {
    expect(arbitrageFairValue(8000, 0.044, 60, 45)).toBeCloseTo(8012.9, 1);
    expect(arbitrageFairValue(7500, 0.04, 90, 60)).toBeCloseTo(7514, 1);
    expect(arbitrageFairValue(7500, 0.04, 0, 0)).toBe(7500);
  });

  it("works the guide's case of sixty days", () => {
    expect(trade.interest).toBeCloseTo(57.9, 1);
    expect(trade.fair).toBeCloseTo(8012.9, 1);
    expect(trade.rich).toBeCloseTo(8.1, 1);
    expect(trade.net).toBeCloseTo(5.1, 1);
    expect(Math.round(trade.perContract)).toBe(128);
    expect(Math.round(trade.profit)).toBe(12_842);
    expect(trade.basket).toBe(20_000_000);
    expect(trade.bps).toBeCloseTo(6.4, 1);
    expect(Math.round(trade.yearlyBps)).toBe(39);
  });

  it("calls A$1.0m of margin when the index rises 5%", () => {
    expect(arbitrageMarginCall(8000, 0.05, 100, 25)).toBeCloseTo(1_000_000, 6);
    expect(arbitrageMarginCall(7000, 0.03, 40, 25)).toBeCloseTo(210_000, 6);
    expect(arbitrageMarginCall(8000, 0, 100, 25)).toBe(0);
  });

  it("trades only outside the cost band", () => {
    expect(arbitrageSide(8.1, 3)).toBe("sell the future");
    expect(arbitrageSide(-8.1, 3)).toBe("buy the future");
    expect(arbitrageSide(3, 3)).toBe("no trade");
    expect(arbitrageSide(-3, 3)).toBe("no trade");
    expect(arbitrageSide(0, 0)).toBe("no trade");
  });

  it("refuses a value that cannot be, by name", () => {
    expect(() => arbitrageFairValue(0, 0.04, 60, 45)).toThrow(/index/);
    expect(() => arbitrageFairValue(8000, Number.NaN, 60, 45)).toThrow(/rate/);
    expect(() => arbitrageFairValue(8000, 0.04, -1, 45)).toThrow(/days/);
    expect(() => arbitrageFairValue(8000, 0.04, 60, -1)).toThrow(/dividends/);
    expect(() => arbitrageTrade({ ...ARBITRAGE, days: 0 })).toThrow(/days/);
    expect(() => arbitrageTrade({ ...ARBITRAGE, contracts: 0 })).toThrow(
      /contracts/,
    );
    expect(() => arbitrageMarginCall(8000, -0.01, 100, 25)).toThrow(/rise/);
    expect(() => arbitrageMarginCall(8000, 0.05, 100, 0)).toThrow(/point/);
    expect(() => arbitrageSide(Number.NaN, 3)).toThrow(/gap/);
    expect(() => arbitrageSide(1, -1)).toThrow(/costs/);
  });
});

// Session 14
describe("session 14: the practice desk", () => {
  it("fills a buy at the next open plus the cost model", () => {
    expect(practiceFillPrice(20.1, 30)).toBeCloseTo(20.1603, 6);
    expect(practiceFillPrice(20.1, 0)).toBe(20.1);
  });

  it("adds an order to gross exposure as a share of capital", () => {
    expect(practiceGrossPercent(140, 400_000, 10_084_000)).toBeCloseTo(
      143.97,
      2,
    );
    expect(practiceGrossPercent(140, 600_000, 10_084_000)).toBeCloseTo(
      145.95,
      2,
    );
    expect(practiceGrossPercent(0, 0, 1)).toBe(0);
  });

  it("refuses a value that cannot be, by name", () => {
    expect(() => practiceFillPrice(0, 30)).toThrow(/open/);
    expect(() => practiceFillPrice(20, -1)).toThrow(/cost/);
    expect(() => practiceFillPrice(20, Number.NaN)).toThrow(/cost/);
    expect(() => practiceGrossPercent(-1, 1, 1)).toThrow(/gross/);
    expect(() => practiceGrossPercent(140, -1, 1)).toThrow(/order/);
    expect(() => practiceGrossPercent(140, 1, 0)).toThrow(/capital/);
  });
});

// Session 15
describe("session 15: the guide's answers to its exercises", () => {
  it("gives each printed answer of the five problems of the deck", () => {
    const net = investorKeeps({
      gross: 10,
      assetCharge: 1.5,
      profitShare: 0.15,
    });
    expect(net.toFixed(1)).toBe("7.2");
    expect((gainToRecover(0.15) * 100).toFixed(1)).toBe("17.6");
    expect(kellyBet(0.52, 1)).toBeCloseTo(0.04, 10);
    expect(daysToLiquidate(1_200_000, 2_000_000, 0.15)).toBeCloseTo(4, 10);
    expect(performanceYearsNeeded(0.8)).toBeCloseTo(6.25, 10);
  });

  it("works the fresh inputs of the two questions that are not the guide's", () => {
    expect(daysToLiquidate(2_400_000, 4_000_000, 0.2)).toBeCloseTo(3, 10);
    expect(performanceYearsNeeded(0.4)).toBeCloseTo(25, 10);
  });
});

describe("session 15: the two questions on fresh inputs", () => {
  const keyed = (id: string) => {
    for (const slide of exercisesDeck.slides) {
      if (slide.kind !== "question" || slide.question.id !== id) continue;
      const { question } = slide;
      return { stem: question.stem, key: question.options[question.answer] };
    }
    throw new Error(`the deck has no choice question ${id}`);
  };

  it.each([
    ["bsd15-days", "3 days"],
    ["bsd15-years", "25 years"],
  ])("%s is a made-up case with the answer %s", (id, answer) => {
    expect(keyed(id).stem).toMatch(/^A made-up case\./);
    expect(keyed(id).key).toBe(answer);
  });
});
