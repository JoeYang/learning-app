/**
 * The quarter that the course follows, as amounts that the slides show: what was planned, what
 * happened, and what each cause was worth, in dollars. The model is `harbour-roast.ts`.
 */

import { causeBars } from "./charts";
import {
  ACTUAL,
  CAFES_BY_RIVAL,
  LAST_YEAR,
  PLAN,
  ingredientSplit,
  ingredientsPerOrder,
  ordersEffect,
  pct,
  profitBridge,
  quarter,
  salesBridge,
  type Part,
} from "./harbour-roast";

export const plan = quarter(PLAN);
export const actual = quarter(ACTUAL);
export const lastYear = quarter(LAST_YEAR);

const NAMES: Record<Part["driver"], string> = {
  cafes: "Two cafés opened late",
  orders: "Fewer orders per café",
  price: "Higher prices",
  ingredients: "Ingredients cost more",
};

/** A bridge as a chart, with its causes named. */
export const bridgeChart = (parts: readonly Part[], total: string): string =>
  causeBars({
    rows: parts.map((p) => ({ label: NAMES[p.driver], amount: p.amount })),
    total,
  });

/** What one cause in a bridge was worth. A cause that the bridge does not hold is a RangeError. */
export function worth(parts: readonly Part[], driver: Part["driver"]): number {
  const part = parts.find((p) => p.driver === driver);
  if (part === undefined) throw new RangeError(`no ${driver} in this bridge`);
  return part.amount;
}

/** What moved sales, and what moved operating profit, from the plan to what happened. */
export const salesParts = salesBridge(PLAN, ACTUAL);
export const profitParts = profitBridge(PLAN, ACTUAL);

/** The ingredients overrun: below 0 is money saved. */
export const { pricePaid, amountUsed } = ingredientSplit(PLAN, ACTUAL);

/** How much better than plan operating profit was. */
export const profitGain = actual.operatingProfit - plan.operatingProfit;

/** What one planned order leaves after its ingredients. */
export const perOrder = PLAN.averageOrder - ingredientsPerOrder(PLAN);

/** The part of the lost orders' profit that was lost at the cafés near a rival. */
export const lostNearRivals =
  ordersEffect(CAFES_BY_RIVAL.near) / worth(profitParts, "orders");

/** Sales against what someone expected: "−1.7%". */
export const against = (expected: number): string =>
  pct(actual.sales / expected - 1);

/** A price: "$6.50". */
export const money = (dollars: number): string => `$${dollars.toFixed(2)}`;

/** A part of a whole, in percent: 25. */
export const percent = (part: number): number => Math.round(part * 100);
