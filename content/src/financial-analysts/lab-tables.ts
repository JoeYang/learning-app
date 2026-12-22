/**
 * The numbers of the lab, for every position of its sliders, worked out at build time by the
 * model that the slides use. The page only looks them up, so it has no sums of its own. The
 * lab's own pieces are here and tested too: the order of the switches (session 5's), the blend of
 * cafés near and far from the rival (session 6's base and downside), and the planted mistake.
 */
import { NEXT, ordersForProfit } from "./forecast";
import {
  ACTUAL,
  CAFES_BY_RIVAL,
  CAFE_COST,
  HEAD_OFFICE,
  PLAN,
  ingredientsPerOrder,
  profitBridge,
  quarter,
  usd,
  type Part,
} from "./harbour-roast";
import { cafeCase } from "./the-case";

/** A slider: its lowest and highest values and its step. */
export interface Range {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

const places = (r: Range) =>
  Math.max(0, -Math.floor(Math.log10(r.step) + 1e-9));
const exact = (r: Range, i: number) =>
  Number((r.min + i * r.step).toFixed(places(r)));

/** Every value of a slider, from its lowest to its highest. */
export function positions(r: Range): number[] {
  const count = Math.round((r.max - r.min) / r.step) + 1;
  return Array.from({ length: count }, (_, i) => exact(r, i));
}

/** Where a value sits on a slider. A value off the slider or between its steps is a RangeError. */
export function indexOf(r: Range, value: number): number {
  const i = Math.round((value - r.min) / r.step);
  if (
    !Number.isFinite(value) ||
    i < 0 ||
    i >= positions(r).length ||
    Math.abs(exact(r, i) - value) > 1e-9
  ) {
    throw new RangeError(
      `${String(value)} is not a position of a slider from ${String(r.min)} to ${String(r.max)} by ${String(r.step)}`,
    );
  }
  return i;
}

/** An amount as the slides write it, except that one which rounds to nothing says so. */
export function money(amount: number): string {
  if (!Number.isFinite(amount)) {
    throw new RangeError(`an amount must be a number, not ${String(amount)}`);
  }
  return Math.abs(amount) < 5_000 ? "about zero" : usd(amount);
}

/** Step 1: orders per café a day, and the average order, in the quarter that happened. */
export const ORDERS: Range = { min: 380, max: 480, step: 1 };
export const AVERAGE_ORDER: Range = { min: 6, max: 7.5, step: 0.05 };
export const TEN_PERCENT_FEWER = Math.round(ACTUAL.ordersPerDay * 0.9);

export function movesAt(orders: number, averageOrder: number) {
  indexOf(ORDERS, orders);
  indexOf(AVERAGE_ORDER, averageOrder);
  const q = quarter({ ...ACTUAL, ordersPerDay: orders, averageOrder });
  return { sales: q.sales, profit: q.operatingProfit };
}

/** Step 2: from the plan to what happened, one driver at a time, in session 5's order. */
export const switches = (() => {
  let after = quarter(PLAN).operatingProfit;
  const start = after;
  const steps = profitBridge(PLAN, ACTUAL).map((p: Part) => {
    after += p.amount;
    return { driver: p.driver, amount: p.amount, after };
  });
  return { start, steps };
})();

/**
 * Step 3: the quarter as a small sheet, in which the ingredients are priced on the plan's orders
 * instead of the actual ones. The check divides the ingredients by the orders.
 */
export const sheet = (() => {
  const q = quarter(ACTUAL);
  const perOrder = ingredientsPerOrder(ACTUAL);
  const cafeCosts = ACTUAL.cafes * CAFE_COST;
  const at = (orders: number) => {
    const ingredients = orders * perOrder;
    return {
      ingredients,
      profit: q.sales - ingredients - cafeCosts - HEAD_OFFICE,
      perOrder: ingredients / q.orders,
    };
  };
  return {
    orders: q.orders,
    sales: q.sales,
    cafeCosts,
    right: at(q.orders),
    wrong: at(quarter(PLAN).orders),
  };
})();

/** Step 4: next quarter, as the rival opens near more of the 122 cafés. */
export const RIVAL: Range = { min: 31, max: NEXT.base.cafes, step: 1 };
export const DOWNSIDE_NEAR = 72;

const near = CAFES_BY_RIVAL.near.ordersPerDay;
const far = CAFES_BY_RIVAL.far.ordersPerDay;

export function rivalAt(cafesNear: number) {
  indexOf(RIVAL, cafesNear);
  const cafes = NEXT.base.cafes;
  const orders = (near * cafesNear + far * (cafes - cafesNear)) / cafes;
  return {
    orders,
    profit: quarter({ ...NEXT.base, ordersPerDay: orders }).operatingProfit,
  };
}

/** The number of cafés near the rival at which next quarter makes no profit. */
export const rivalZero =
  ((far - ordersForProfit(NEXT.base, 0)) * NEXT.base.cafes) / (far - near);

/** Step 5: one new café, at its orders a day and the rate it must earn. */
export const CAFE_ORDERS: Range = { min: 350, max: 480, step: 1 };
export const RATE: Range = { min: 0.06, max: 0.16, step: 0.01 };

export function cafeAt(orders: number, rate: number) {
  indexOf(CAFE_ORDERS, orders);
  indexOf(RATE, rate);
  const c = cafeCase(orders, rate);
  return { npv: c.npv, payback: c.payback };
}
