/**
 * The forecasts of session 6: Harbour Roast's next quarter in three cases, what a small change in
 * each driver does to profit, and how good two forecasters have been. The sums are those of
 * `harbour-roast.ts`, so a forecast on a slide is made the same way as the quarter it follows.
 */
import {
  ACTUAL,
  DAYS,
  ingredientsPerOrder,
  quarter,
  type Drivers,
} from "./harbour-roast";

/** The four cafés whose builders were paid in September open on the first day of October. */
export const NEXT_CAFES = ACTUAL.cafes + 4;

/**
 * The quarter to December, in three cases. Prices and costs stay as they are, and the cases differ
 * in orders per café: the rival opens near more cafés, nothing changes, or the mornings come back.
 */
export const NEXT: Readonly<Record<"downside" | "base" | "upside", Drivers>> = {
  downside: { ...ACTUAL, cafes: NEXT_CAFES, ordersPerDay: 410 },
  base: { ...ACTUAL, cafes: NEXT_CAFES },
  upside: { ...ACTUAL, cafes: NEXT_CAFES, ordersPerDay: 450 },
};

/** What a change in some drivers does to operating profit. A bad driver is a RangeError. */
export function profitChange(d: Drivers, change: Partial<Drivers>): number {
  return (
    quarter({ ...d, ...change }).operatingProfit - quarter(d).operatingProfit
  );
}

/**
 * How many orders a café a day would make `profit`, the other drivers staying as they are. When no
 * number of orders can, because there are no cafés or an order costs more than it sells for, it
 * is a RangeError.
 */
export function ordersForProfit(d: Drivers, profit: number): number {
  if (!Number.isFinite(profit)) {
    throw new RangeError(`a profit must be a number, not ${String(profit)}`);
  }
  const perOrderPerDay =
    d.cafes * DAYS * (d.averageOrder - ingredientsPerOrder(d));
  if (!(perOrderPerDay > 0)) {
    throw new RangeError("more orders would not add profit");
  }
  return (
    d.ordersPerDay + (profit - quarter(d).operatingProfit) / perOrderPerDay
  );
}

/** The four drivers, each as an analyst would name it. */
export type Lever = "cafes" | "orders" | "price" | "ingredients";

/** What profit loses when each driver is 1% worse: fewer cafés and orders, cheaper orders, dearer beans. */
export function onePercentWorse(d: Drivers): Record<Lever, number> {
  return {
    cafes: profitChange(d, { cafes: d.cafes * 0.99 }),
    orders: profitChange(d, { ordersPerDay: d.ordersPerDay * 0.99 }),
    price: profitChange(d, { averageOrder: d.averageOrder * 0.99 }),
    ingredients: profitChange(d, { pricePerKilo: d.pricePerKilo * 1.01 }),
  };
}

/**
 * How far two regions' forecasts of their quarter's sales were from what they then sold, in
 * percent, over eight quarters. Above 0 is a forecast that was too high.
 */
export const REGION_ERRORS = {
  north: [3, -2, -1, 2, 1, -3, 2, -2],
  south: [-2, -3, -1, -2, -3, -2, -1, -2],
} as const;

function checked(errors: readonly number[]): readonly number[] {
  if (errors.length === 0) throw new RangeError("there are no errors to sum");
  for (const e of errors) {
    if (!Number.isFinite(e)) {
      throw new RangeError(`an error must be a number, not ${String(e)}`);
    }
  }
  return errors;
}

const mean = (xs: readonly number[]) =>
  xs.reduce((sum, x) => sum + x, 0) / xs.length;

/** The size of the errors, whatever their sign, and their bias: the average with the sign. */
export function errorSummary(errors: readonly number[]): {
  size: number;
  bias: number;
} {
  const xs = checked(errors);
  return { size: mean(xs.map(Math.abs)), bias: mean(xs) };
}

/** The errors that would be left if the bias were taken off every forecast. */
export function withoutBias(errors: readonly number[]): number[] {
  const { bias } = errorSummary(errors);
  return errors.map((e) => e - bias);
}
