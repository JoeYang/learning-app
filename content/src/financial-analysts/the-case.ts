/**
 * Sam's case for 30 more cafés, as amounts that the slides of session 7 show: one café valued over
 * its ten years after tax, at the orders of each kind of site, the orders at which it is worth
 * nothing, and the first step of the loan. A café is the one of `statements.ts`; tax is taken on
 * its profit, so its equipment charge lowers the tax.
 */
import { ACTUAL, CAFES_BY_RIVAL, TAX_RATE } from "./harbour-roast";
import {
  EQUIPMENT_YEARS,
  OPENING_COST,
  coverAfterBorrowing,
  newCafe,
} from "./statements";
import { netPresentValue, paybackYears, presentValue } from "./valuation";

/** The rate that Harbour Roast's finance team uses for café projects, after tax, and a café's life. */
export const RATE = 0.1;
export const LIFE = EQUIPMENT_YEARS;
/** The rate of the new loan, as in session 1. */
export const LOAN_RATE = 0.07;
/** Paid already for surveys of the 30 sites: spent whatever is decided. */
export const SURVEYS = 400_000;
/** Of the 30 sites, how many have no rival within a short walk. */
export const SITES_WITHOUT_RIVAL = 18;

/** One new café that takes `ordersPerDay`, with today's prices and costs, before and after tax. */
export function cafeCase(ordersPerDay: number, rate = RATE) {
  const c = newCafe({ ...ACTUAL, ordersPerDay });
  const tax = TAX_RATE * Math.max(0, c.profit);
  const cashPerYear = c.cashIn - tax;
  const npv = netPresentValue(OPENING_COST, cashPerYear, rate, LIFE);
  return {
    ordersPerDay,
    beforeTax: c.cashIn,
    profit: c.profit,
    tax,
    cashPerYear,
    payback:
      cashPerYear > 0 ? paybackYears(OPENING_COST, cashPerYear) : Infinity,
    value: npv + OPENING_COST,
    npv,
  };
}

/** As busy as today's average; as the cafés with no rival; those 5% less busy; as those near the rival. */
export const base = cafeCase(ACTUAL.ordersPerDay);
export const goodSite = cafeCase(CAFES_BY_RIVAL.far.ordersPerDay);
export const badYear = cafeCase(CAFES_BY_RIVAL.far.ordersPerDay * 0.95);
export const likeRival = cafeCase(CAFES_BY_RIVAL.near.ordersPerDay);

/** The orders a day at which a café is worth exactly what it costs, found by halving the gap. */
export const breakEvenOrders = (() => {
  let low = 0;
  let high = 1000;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (cafeCase(mid).npv < 0) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
})();

/** What each year of the average café's cash is worth today. */
export const yearValues = Array.from({ length: LIFE }, (_, i) =>
  presentValue(base.cashPerYear, RATE, i + 1),
);

/** The average café at three rates: the loan's, Harbour Roast's, and one for a riskier project. */
export const atRates = [LOAN_RATE, RATE, 0.15].map((rate) => ({
  rate,
  npv: cafeCase(ACTUAL.ordersPerDay, rate).npv,
}));

/** The first of two steps: 15 cafés, and the loan and interest cover that they need. */
export const firstStep = (() => {
  const cafes = 15;
  const loan = cafes * OPENING_COST;
  return { cafes, loan, cover: coverAfterBorrowing(ACTUAL, loan, LOAN_RATE) };
})();

/** Two made-up projects of the same cost: one pays back fast and stops, one pays for ten years. */
export const FAST = { cost: 100_000, perYear: 60_000, years: 2 } as const;
export const SLOW = { cost: 100_000, perYear: 25_000, years: 10 } as const;
