import { describe, expect, it } from "vitest";
import {
  MANDATE,
  SPI_POINT,
  aud,
  betaNetAfterBuy,
  betaNetAfterSell,
  daysToLiquidate,
  futuresToSell,
  positionByVolatility,
  practiceGrossPercent,
} from "../src/buy-side-desk/book";
import {
  TICKET,
  orderAfter,
  overLimits,
  ticketLab,
  ticketNumbers,
  verdict,
  type After,
  type Side,
} from "../src/buy-side-desk/lab-tables";

const { capital } = MANDATE;
const { size, check, hedge, exit } = ticketLab;

/** An order that is well inside every limit, to move one value of. */
const INSIDE: After = { position: 100_000, gross: 1.5, betaNet: 0, days: 0.5 };
const LONG_MAX = MANDATE.longMax * capital;
const SHORT_MAX = MANDATE.shortMax * capital;

describe("pass or block", () => {
  it.each<[string, Partial<After>, string]>([
    ["a long under", { position: LONG_MAX - 1 }, "Pass"],
    ["a long at", { position: LONG_MAX }, "Pass"],
    ["a long over", { position: LONG_MAX + 1 }, "Block: position"],
    ["a short under", { position: -(SHORT_MAX - 1) }, "Pass"],
    ["a short at", { position: -SHORT_MAX }, "Pass"],
    ["a short over", { position: -(SHORT_MAX + 1) }, "Block: position"],
    ["gross under", { gross: MANDATE.grossMax - 0.001 }, "Pass"],
    ["gross at", { gross: MANDATE.grossMax }, "Pass"],
    ["gross over", { gross: MANDATE.grossMax + 0.001 }, "Block: gross"],
    ["net long under", { betaNet: MANDATE.netMax - 0.001 }, "Pass"],
    ["net long at", { betaNet: 0.07 + 0.03 }, "Pass"],
    ["net long over", { betaNet: MANDATE.netMax + 0.001 }, "Block: net"],
    ["net short under", { betaNet: -MANDATE.netMax + 0.001 }, "Pass"],
    ["net short at", { betaNet: -0.07 - 0.03 }, "Pass"],
    ["net short over", { betaNet: -MANDATE.netMax - 0.001 }, "Block: net"],
    ["days under", { days: MANDATE.sellDays - 0.01 }, "Pass"],
    ["days at", { days: MANDATE.sellDays }, "Pass"],
    ["days over", { days: MANDATE.sellDays + 0.01 }, "Block: days"],
  ])("judges %s its limit", (_, change, result) => {
    expect(verdict({ ...INSIDE, ...change })).toBe(result);
  });

  it("names the first row over, and lists them all in the table's order", () => {
    const all = { position: -900_000, gross: 3, betaNet: -0.5, days: 9 };
    expect(overLimits(all)).toEqual(["position", "gross", "net", "days"]);
    expect(verdict(all)).toBe("Block: position");
    expect(verdict({ ...all, position: 0 })).toBe("Block: gross");
    expect(verdict({ ...all, position: 0, gross: 1 })).toBe("Block: net");
  });

  it.each<[string, Partial<After>]>([
    ["position", { position: NaN }],
    ["gross", { gross: Infinity }],
    ["gross", { gross: -1 }],
    ["betaNet", { betaNet: NaN }],
    ["days", { days: NaN }],
    ["days", { days: -0.1 }],
  ])("refuses a bad %s", (name, change) => {
    expect(() => verdict({ ...INSIDE, ...change })).toThrow(RangeError);
    expect(() => verdict({ ...INSIDE, ...change })).toThrow(name);
  });

  it.each([0, -100_000, 150_000, 900_000, NaN])(
    "refuses an order of %d, which is no step of the control",
    (dollars) => {
      expect(() => orderAfter("Buy", dollars)).toThrow("size");
    },
  );

  it("refuses a side that is neither buy nor short", () => {
    expect(() => orderAfter("Sell" as Side, 100_000)).toThrow("side");
  });
});

describe("step 1: size it", () => {
  it("sizes the three stocks to the same typical move", () => {
    expect(size.budget).toBe(aud(TICKET.riskBudget));
    expect(size.stocks).toEqual(
      [
        ["Calm", "1.25%", 0.0125],
        ["Middling", "2.5%", 0.025],
        ["Jumpy", "5%", 0.05],
      ].map(([label, volatility, daily]) => {
        const position = positionByVolatility(5_000, Number(daily));
        return {
          label,
          volatility,
          position: aud(position),
          move: aud(position * Number(daily)),
        };
      }),
    );
    expect(ticketNumbers.sizePositions.map(aud)).toEqual(
      size.stocks.map((s) => s.position),
    );
    expect(size.stocks.map((s) => s.position)).toEqual([
      "A$400,000",
      "A$200,000",
      "A$100,000",
    ]);
    expect(size.stocks.map((s) => s.move)).toEqual(Array(3).fill("A$5,000"));
    expect(size.stocks[size.start]?.label).toBe("Middling");
  });
});

describe("step 2: check it against the book", () => {
  const ticket = (side: Side, dollars: number) => {
    const found =
      check.tickets[check.sides.indexOf(side)]?.[
        check.sizes.indexOf(aud(dollars))
      ];
    if (!found) throw new Error(`no ticket ${side} ${String(dollars)}`);
    return found;
  };

  it("starts on a short of A$200,000 and steps to A$800,000", () => {
    expect(check.sides).toEqual(["Buy", "Short"]);
    expect(check.sizes).toEqual(TICKET.sizes.map(aud));
    expect(TICKET.sizes).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 8].map((n) => n * 100_000),
    );
    expect(check.sides[check.startSide]).toBe("Short");
    expect(check.sizes[check.startSize]).toBe("A$200,000");
  });

  it.each<[Side, number]>(
    (["Buy", "Short"] as const).flatMap((side) =>
      TICKET.sizes.map((dollars): [Side, number] => [side, dollars]),
    ),
  )("holds the sums of the model for a %s of %d", (side, dollars) => {
    const buy = side === "Buy";
    const net = buy ? betaNetAfterBuy : betaNetAfterSell;
    const after = {
      position: buy ? dollars : -dollars,
      gross: practiceGrossPercent(140, dollars, capital) / 100,
      betaNet: net(0.02, dollars, 1, capital),
      days: daysToLiquidate(dollars, 20_000_000, MANDATE.volumeShare),
    };
    expect(orderAfter(side, dollars)).toEqual(after);
    expect(ticket(side, dollars).result).toBe(verdict(after));
    expect(ticket(side, dollars).blocked).toBe(overLimits(after).length > 0);
    expect(ticket(side, dollars).rows.map((r) => r.over)).toEqual(
      (["position", "gross", "net", "days"] as const).map((limit) =>
        overLimits(after).includes(limit),
      ),
    );
    expect(ticket(side, dollars).rows[0]?.after).toBe(aud(after.position));
  });

  it("writes the four rows of a short of A$400,000", () => {
    const short = ticket("Short", 400_000);
    expect(
      short.rows.map((r) => [r.label, r.now, r.after, r.limit, r.over]),
    ).toEqual([
      ["Position", "A$0", "−A$400,000", "−A$300,000", true],
      ["Gross", "140%", "144%", "200%", false],
      ["Net, beta-adjusted", "2%", "−2%", "±10%", false],
      ["Days to sell or cover", "", "0.2", "2.0", false],
    ]);
    expect(short.result).toBe("Block: position");
  });

  it("passes a buy of A$500,000 and blocks one of A$600,000", () => {
    expect(ticket("Buy", 500_000).result).toBe("Pass");
    expect(ticket("Buy", 500_000).rows[0]?.limit).toBe("A$500,000");
    expect(ticket("Buy", 600_000).result).toBe("Block: position");
  });
});

describe("step 3: free of the market?", () => {
  it("holds the net after the buy, the futures and the net left", () => {
    expect(hedge.buy).toBe("A$400,000");
    expect(hedge.index).toBe("8,000");
    expect(hedge.netBefore).toBe("2%");
    expect(check.stock).toEqual({ beta: "1.0", volume: "A$20m" });
    expect(hedge.pointValue).toBe(aud(SPI_POINT));
    expect(hedge.future).toBe(aud(SPI_POINT * 8_000));
    TICKET.betas.forEach((beta, i) => {
      const net = betaNetAfterBuy(0.02, 400_000, beta, capital);
      const futures = futuresToSell(net * capital, 8_000);
      const left = betaNetAfterSell(
        net,
        futures * SPI_POINT * 8_000,
        1,
        capital,
      );
      expect(ticketNumbers.hedge[i]).toEqual({ netAfter: net, futures, left });
    });
    expect(hedge.betas).toEqual([
      { beta: "0.6", netAfter: "4.4%", futures: "2", netLeft: "0.4%" },
      { beta: "1.0", netAfter: "6%", futures: "3", netLeft: "0%" },
      { beta: "1.5", netAfter: "8%", futures: "4", netLeft: "0%" },
    ]);
    expect(hedge.betas[hedge.start]?.beta).toBe("1.0");
  });
});

describe("step 4: can you get out?", () => {
  it("holds the days, the limit and the result for each daily volume", () => {
    expect(exit.order).toBe("A$400,000");
    expect(ticketNumbers.exitDays).toEqual(
      TICKET.volumes.map((volume) =>
        daysToLiquidate(400_000, volume, MANDATE.volumeShare),
      ),
    );
    const rows = [
      ["A$20m", "0.2", "Pass", false],
      ["A$4m", "1.0", "Pass", false],
      ["A$1m", "4.0", "Block: days", true],
    ] as const;
    expect(exit.volumes).toEqual(
      rows.map(([volume, days, result, blocked]) => ({
        volume,
        days,
        limit: "2.0",
        result,
        blocked,
      })),
    );
    expect(exit.volumes[exit.start]?.volume).toBe("A$20m");
  });
});
