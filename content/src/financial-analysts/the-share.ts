/**
 * What Harbour Roast's share is worth, as Alex works it out in session 8: next year's profit a
 * share, the price against it, three made-up peers, the value if it never grew, and what the 30-café
 * plan adds after tax. The rate is the 10% of session 7. Alex rounds profit a share to the cent,
 * so every sum on a slide can be done from the figures it shows.
 */
import { NEXT } from "./forecast";
import { ACTUAL, SHARES, quarter } from "./harbour-roast";
import { RATE, cafeCase } from "./the-case";

/** The share price before the plan is announced, and after. Made up. */
export const PRICE = 4;
export const PRICE_AFTER = 4.1;

/** Next year's profit a share, to the cent: four quarters like Sam's base case, as Alex expects. */
export const earnings = Math.round(4 * quarter(NEXT.base).perShare * 100) / 100;

/** Price ÷ profit a share. */
export const pe = PRICE / earnings;

/** What the share would be worth if profit stayed the same for ever: profit ÷ rate. */
export function noGrowthAt(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new RangeError(`a rate must be above 0, not ${String(rate)}`);
  }
  return earnings / rate;
}

export const noGrowth = noGrowthAt(RATE);
/** The part of the price that pays for growth that has not happened yet. */
export const growthInPrice = PRICE - noGrowth;

/** Three made-up café chains on the market, and how many times their profit a share costs. */
export const PEERS = [
  { name: "A", note: "Grows twice as fast", pe: 30 },
  { name: "B", note: "Much like Harbour Roast", pe: 19 },
  { name: "C", note: "Slower, with more debt", pe: 13 },
] as const;

/** The share at `multiple` times next year's profit. */
export function atPe(multiple: number): number {
  if (!Number.isFinite(multiple) || multiple <= 0) {
    throw new RangeError(`a multiple must be above 0, not ${String(multiple)}`);
  }
  return multiple * earnings;
}

/** Alex's target: peer B's multiple, rounded to ten cents as notes often are. */
export const TARGET = Math.round(atPe(19) * 10) / 10;

const MORE_CAFES = 30;

/**
 * Alex's guess from outside at the orders of the cafés near the rival. On the results call Alex
 * heard only that the lost orders were mostly at about 30 cafés with a new rival close by.
 */
export const ALEX_NEAR_RIVAL = 385;

/**
 * What 30 new cafés that take `ordersPerDay` add to each share: a café built like Sam's, worth its
 * cash after tax at 10% less what it costs, times 30, shared among the shares.
 */
export function planPerShare(ordersPerDay: number): number {
  return (MORE_CAFES * cafeCase(ordersPerDay).npv) / SHARES;
}

/** The plan if the new cafés match today's average, and if they do as badly as Alex's guess. */
export const plan = {
  base: planPerShare(ACTUAL.ordersPerDay),
  nearRival: planPerShare(ALEX_NEAR_RIVAL),
};

/** To the cent, with halves rounded up: a sum such as 0.21 ÷ 0.08 lands a hair under 2.625. */
const toCents = (dollars: number) => Math.round(dollars * 100 + 1e-9);

/** A share price for a slide: "$4.10". */
export const price = (dollars: number): string =>
  `$${(toCents(dollars) / 100).toFixed(2)}`;

/** The same for the voice: "4 dollars 10", "2 dollars 63", "60 cents", "1 dollar". */
export function dollarsSay(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError(`a price must be 0 or more, not ${String(amount)}`);
  }
  const cents = toCents(amount);
  const whole = Math.floor(cents / 100);
  const rest = cents % 100;
  if (whole === 0) return `${String(rest)} cents`;
  const dollars = `${String(whole)} ${whole === 1 ? "dollar" : "dollars"}`;
  return rest === 0 ? dollars : `${dollars} ${String(rest)}`;
}
