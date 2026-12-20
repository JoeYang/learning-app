/**
 * The accounts of Harbour Roast, as amounts that the slides of sessions 1 to 4 show: the lines of
 * the quarter's profit statement, the two balance sheets around it, its cash flow, and a year of
 * one new café. The model is `statements.ts`.
 */

import { ACTUAL, LAST_YEAR, PLAN, quarter, usd } from "./harbour-roast";
import {
  JUNE,
  MOVES,
  OPENING_COST,
  balanceAfter,
  cashFlow,
  coverAfterBorrowing,
  newCafe,
  ownersPart,
  profitLines,
} from "./statements";

export const lines = profitLines(ACTUAL);
export const flow = cashFlow(ACTUAL, MOVES);
export const september = balanceAfter(JUNE, ACTUAL, MOVES);
export const owners = {
  june: ownersPart(JUNE),
  september: ownersPart(september),
};
export const cafe = newCafe(ACTUAL);

/** How much of a sales dollar is left as operating profit, in percent to one place: 5. */
export const margin = (() => {
  const of = (q: { operatingProfit: number; sales: number }) =>
    Math.round((q.operatingProfit / q.sales) * 1000) / 10;
  return {
    lastYear: of(quarter(LAST_YEAR)),
    plan: of(quarter(PLAN)),
    actual: of(quarter(ACTUAL)),
  };
})();

/** Net profit against the same quarter a year before. */
export const profitGrowth = lines.netProfit / quarter(LAST_YEAR).netProfit - 1;

/** How many more quarters like this one the cash would last. */
export const quartersOfCash = september.cash / -flow.change;

/** The 30 more cafés that the company would borrow for, and what the new loan does. */
const MORE_CAFES = 30;
const LOAN_RATE = 0.07;
export const expansion = {
  cafes: MORE_CAFES,
  cost: MORE_CAFES * OPENING_COST,
  rate: LOAN_RATE,
  interestPerYear: MORE_CAFES * OPENING_COST * LOAN_RATE,
  cashPerYear: MORE_CAFES * cafe.cashIn,
  coverNow: coverAfterBorrowing(ACTUAL, 0, LOAN_RATE),
  coverAfter: coverAfterBorrowing(ACTUAL, MORE_CAFES * OPENING_COST, LOAN_RATE),
} as const;

/** Years until the cash that one new café brings in has paid for opening it. */
export const payback = OPENING_COST / cafe.cashIn;

/** A round amount in millions with no empty places: "$24m", "$0.8m". `usd` keeps two places. */
export const brief = (amount: number): string =>
  usd(amount).replace(/\.?0+m$/, "m");

/** A smaller amount for a slide, to the nearest thousand: "$234,000", "−$566,000". */
export function thousands(amount: number): string {
  if (!Number.isFinite(amount)) {
    throw new RangeError(`an amount must be a number, not ${String(amount)}`);
  }
  const rounded = Math.round(Math.abs(amount) / 1000) * 1000;
  const sign = amount < 0 && rounded > 0 ? "−" : "";
  return `${sign}$${rounded.toLocaleString("en-US")}`;
}

/** The same for the voice: "234 thousand dollars". It leaves out the sign: the words say it. */
export function thousandsSay(amount: number): string {
  if (!Number.isFinite(amount)) {
    throw new RangeError(`an amount must be a number, not ${String(amount)}`);
  }
  return `${String(Math.round(Math.abs(amount) / 1000))} thousand dollars`;
}
