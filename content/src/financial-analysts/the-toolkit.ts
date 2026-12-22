/**
 * The sums of session 9, the toolkit: a change measured on the average of two numbers and the
 * slip that divides by their sum (as in JPMorgan's spreadsheet in 2012), a total that misses the
 * newest cafés and the check that catches it, and one monthly report done by copy and paste or
 * by a query. The cafés and sales are those of `forecast.ts`.
 */
import { NEXT } from "./forecast";
import { quarter } from "./harbour-roast";

function amounts(...xs: readonly number[]): void {
  for (const x of xs) {
    if (!Number.isFinite(x)) {
      throw new RangeError(`an amount must be a number, not ${String(x)}`);
    }
  }
}

function pair(before: number, after: number): void {
  amounts(before, after);
  if (before < 0 || after < 0 || before + after <= 0) {
    throw new RangeError(
      `a change from ${String(before)} to ${String(after)} cannot be measured`,
    );
  }
}

/** A change from `before` to `after`, as a share of their average. */
export function changeOnAverage(before: number, after: number): number {
  pair(before, after);
  return (after - before) / ((before + after) / 2);
}

/** The slip: the same change divided by the sum of the two, so it is always exactly half. */
export function changeOnSum(before: number, after: number): number {
  pair(before, after);
  return (after - before) / (before + after);
}

/** Next quarter's sales of one café in the base case, when every café sells the same. */
export const salesPerCafe = quarter(NEXT.base).sales / NEXT.base.cafes;

/** The four cafés that open in October, added as rows below the sum of the others. */
export const NEW_ROWS = 4;

/** What a sum shows when it takes in only the first `rows` cafés of the sheet. */
export function rowsTotal(rows: number): number {
  if (!Number.isInteger(rows) || rows < 0 || rows > NEXT.base.cafes) {
    throw new RangeError(
      `a sum can take 0 to ${String(NEXT.base.cafes)} rows, not ${String(rows)}`,
    );
  }
  return rows * salesPerCafe;
}

/** A check: what the sheet shows minus what it should show. Anything but 0 must shout. */
export function checkGap(shown: number, expected: number): number {
  amounts(shown, expected);
  return shown - expected;
}

/** Copy and paste: one export a café, three minutes each, every month. */
export const COPY_MINUTES_A_CAFE = 3;
export const copyMinutes = COPY_MINUTES_A_CAFE * NEXT.base.cafes;

/** A query: two working days to build, then ten minutes a month to run and check. */
export const QUERY_BUILD_HOURS = 16;
export const QUERY_MINUTES = 10;

/** The hours a year of a task that takes `minutes` once a month. */
export function hoursAYear(minutes: number): number {
  amounts(minutes);
  if (minutes < 0) {
    throw new RangeError(`minutes cannot be below 0, not ${String(minutes)}`);
  }
  return (minutes * 12) / 60;
}
