import { describe, expect, it } from "vitest";
import {
  actual,
  bridgeChart,
  lostNearRivals,
  percent,
  plan,
  profitGain,
  profitParts,
  salesParts,
  worth,
} from "../src/financial-analysts/the-quarter";

describe("the amounts that the slides show", () => {
  it("finds what a cause was worth, and the causes add up to the change", () => {
    expect(Math.round(worth(salesParts, "cafes"))).toBe(-532_350);
    const total = profitParts.reduce((s, p) => s + p.amount, 0);
    expect(total).toBeCloseTo(profitGain, 4);
    expect(
      plan.sales + salesParts.reduce((s, p) => s + p.amount, 0),
    ).toBeCloseTo(actual.sales, 4);
  });

  it("refuses a cause that the bridge does not hold", () => {
    expect(() => worth(salesParts, "ingredients")).toThrow(RangeError);
  });

  it("names every cause on the chart", () => {
    const chart = bridgeChart(profitParts, "Profit against plan");
    for (const name of [
      "Two cafés opened late",
      "Fewer orders per café",
      "Higher prices",
      "Ingredients cost more",
      "Profit against plan",
    ]) {
      expect(chart).toContain(`>${name}</text>`);
    }
  });

  it("puts four fifths of the lost orders near a rival", () => {
    expect(percent(lostNearRivals)).toBe(81);
  });
});
