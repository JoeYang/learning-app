import { describe, expect, it } from "vitest";
import { ACTUAL, quarter } from "../src/financial-analysts/harbour-roast";
import { tables } from "../src/financial-analysts/lab-data";
import {
  AVERAGE_ORDER,
  ORDERS,
  money,
  positions,
} from "../src/financial-analysts/lab-tables";

describe("what the lab page shows", () => {
  it("puts the model's answer in every cell of the page's table", () => {
    positions(ORDERS).forEach((o, i) => {
      positions(AVERAGE_ORDER).forEach((a, j) => {
        const q = quarter({ ...ACTUAL, ordersPerDay: o, averageOrder: a });
        expect(tables.moves.sales[i]?.[j]).toBe(money(q.sales));
        expect(tables.moves.profit[i]?.[j]).toBe(money(q.operatingProfit));
      });
    });
  });
  it("shows the bars of session 5", () => {
    expect(tables.switches.steps.map((s) => s.amount)).toEqual([
      "−$0.07m",
      "−$0.98m",
      "$1.39m",
      "−$0.14m",
    ]);
    expect(tables.switches.start).toBe("$1.36m");
    expect(tables.switches.steps.at(-1)?.after).toBe("$1.56m");
  });
  it("shows the check off until the mistake is fixed", () => {
    expect(tables.sheet.check.right).toBe("$1.98");
    expect(tables.sheet.check.wrong).not.toBe("$1.98");
  });
  it("puts a payback in every cell, or says never", () => {
    expect(
      tables.cafe.payback.flat().every((p) => /years$|^never$/.test(p)),
    ).toBe(true);
  });
});

describe("the tables as a whole", () => {
  it("are small enough to sit in the page", () => {
    expect(JSON.stringify(tables).length).toBeLessThan(300_000);
  });
});
