import { describe, expect, it } from "vitest";
import {
  DAY,
  EDGE_BPS,
  MANDATE,
  VOLATILITY,
  aud,
  cashForGap,
  dayPnl,
  drawdownAction,
  impactBps,
  ledgerGap,
} from "../src/buy-side-desk/book";
import {
  CLOSE,
  closeLab,
  closeNumbers,
  mandateOn,
} from "../src/buy-side-desk/lab-tables";

const { impact, explain, reconcile, mandate } = closeLab;
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

describe("step 1: what did the fill cost?", () => {
  it("holds the impact of each order and what is left of the edge", () => {
    expect(impact.volatility).toBe("2%");
    expect(impact.edge).toBe("30 bps");
    CLOSE.shares.forEach((share, i) => {
      const cost = impactBps(VOLATILITY, share);
      expect(closeNumbers.impacts[i]).toBe(cost);
      expect(closeNumbers.left[i]).toBe(EDGE_BPS - cost);
    });
    expect(impact.orders).toEqual(
      [
        ["0.25%", "10 bps", "+20 bps"],
        ["1%", "20 bps", "+10 bps"],
        ["2.25%", "30 bps", "0 bps"],
        ["4%", "40 bps", "−10 bps"],
        ["9%", "60 bps", "−30 bps"],
        ["16%", "80 bps", "−50 bps"],
      ].map(([share, cost, left]) => ({ share, impact: cost, left })),
    );
    expect(impact.orders[impact.start]?.share).toBe("1%");
  });
});

describe("step 2: explain the day", () => {
  const pnl = dayPnl(DAY);

  it("opens the total into the three lines of the worked day", () => {
    expect(closeNumbers.pnl).toEqual({
      total: pnl.total,
      positions: sum(pnl.position),
      trading: sum(pnl.trading),
      carry: pnl.interest + pnl.borrowFee + pnl.commission,
    });
    expect(explain).toEqual({
      trade: { shares: "5,000", price: "A$10.10", close: "A$10.05" },
      total: "+A$4,571",
      lines: [
        { label: "Positions", amount: "+A$5,000" },
        { label: "Trading", amount: "−A$250" },
        { label: "Carry and costs", amount: "−A$179" },
      ],
    });
  });

  it("adds up to the dollar after rounding", () => {
    const { total, positions, trading, carry } = closeNumbers.pnl;
    expect(
      Math.round(positions) + Math.round(trading) + Math.round(carry),
    ).toBe(Math.round(total));
  });
});

describe("step 3: find the break", () => {
  const [def] = DAY.trades;

  it("shows the ledger of the worked day against the broker", () => {
    expect(reconcile.rows).toEqual([
      { holding: "ABC", ledger: "20,000", broker: "20,000", matches: true },
      { holding: "XYZ", ledger: "−10,000", broker: "−10,000", matches: true },
      { holding: "DEF", ledger: "5,000", broker: "4,400", matches: false },
      {
        holding: "Cash",
        ledger: "A$6,060 lower",
        broker: "",
        matches: false,
      },
    ]);
    const ledger = [...DAY.positions.map((p) => p.shares), def?.shares];
    expect(CLOSE.holdings.map((h) => h.ledger)).toEqual(ledger);
  });

  it("explains the break by one rejected fill, shares and cash", () => {
    const gap = ledgerGap(def?.shares ?? NaN, 4_400);
    const cash = cashForGap(gap, def?.fill ?? NaN);
    expect(closeNumbers.gap).toBe(gap);
    expect(closeNumbers.cash).toBe(cash);
    expect(reconcile.rejected).toEqual({
      shares: "600",
      price: "A$10.10",
      cash: aud(cash),
    });
    expect(reconcile.rejected.cash).toBe("A$6,060");
  });

  it("has four matching rows after the repair", () => {
    expect(reconcile.repaired.map((r) => r.matches)).toEqual(
      Array(4).fill(true),
    );
    expect(reconcile.repaired[2]).toEqual({
      holding: "DEF",
      ledger: "5,000",
      broker: "5,000",
      matches: true,
    });
    expect(reconcile.repaired[3]?.ledger).toBe("Equal");
  });
});

describe("step 4: what does the mandate say tonight?", () => {
  it("steps from the peak down to A$9.6m", () => {
    expect(mandate.peak).toBe("A$10.4m");
    expect(mandate.capital).toBe("A$10m");
    expect(mandate.levels).toEqual({ flag: "3%", cut: "5%", stop: "7.5%" });
    expect(CLOSE.values).toEqual(
      [104, 103, 102, 101, 100, 99, 98, 97, 96].map((n) => n * 100_000),
    );
    expect(mandate.nights[mandate.start]?.value).toBe("A$10.4m");
    expect(mandate.nights).toEqual(
      [
        ["A$10.4m", "0.0%", "Nothing"],
        ["A$10.3m", "1.0%", "Nothing"],
        ["A$10.2m", "1.9%", "Nothing"],
        ["A$10.1m", "2.9%", "Nothing"],
        ["A$10m", "3.8%", "Flag: write down why"],
        ["A$9.9m", "4.8%", "Flag: write down why"],
        ["A$9.8m", "5.8%", "Halve every position"],
        ["A$9.7m", "6.7%", "Halve every position"],
        ["A$9.6m", "7.7%", "Stop: close everything and review"],
      ].map(([value, fall, action]) => ({ value, fall, action })),
    );
    expect(closeNumbers.actions).toEqual(
      CLOSE.values.map((value) => drawdownAction(CLOSE.peak, value)),
    );
  });

  it("holds the night of the question", () => {
    expect(mandate.question).toEqual({
      value: "A$10.05m",
      fall: "3.4%",
      action: "Flag: write down why",
    });
  });

  it.each([
    [MANDATE.flag, "Flag: write down why"],
    [MANDATE.cut, "Halve every position"],
    [MANDATE.stop, "Stop: close everything and review"],
  ])("counts a fall of exactly %d as over: %s", (fall, action) => {
    const value = 10_000_000 * (1 - fall);
    expect(mandateOn(10_000_000, value).action).toBe(action);
  });

  it.each([
    ["peak", 0, 1],
    ["worth", 10_000_000, -1],
    ["worth", 10_000_000, NaN],
  ])("refuses a bad %s", (name, peak, value) => {
    expect(() => mandateOn(peak, value)).toThrow(RangeError);
    expect(() => mandateOn(peak, value)).toThrow(name);
  });
});
