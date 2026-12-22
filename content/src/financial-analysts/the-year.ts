/**
 * The figures of session 10, what good looks like: two analysts' years in Harbour Roast's finance
 * team, scored on the size and bias of their forecasts (as in `forecast.ts`) and on what no
 * spreadsheet records, and the test of Sam's first step six months after it began.
 */
import { errorSummary } from "./forecast";
import { ACTUAL } from "./harbour-roast";

/** One analyst's year: forecast errors by quarter in percent, and counts out of twelve months. */
export interface Year {
  readonly name: string;
  /** How far each quarter's forecast was from what happened, in percent; above 0 is too high. */
  readonly errors: readonly number[];
  /** Monthly packs sent on the day promised. */
  readonly onTime: number;
  /** Decisions they were asked into before the decision was made. */
  readonly asked: number;
  /** Of those, the decisions their work changed. */
  readonly changed: number;
}

export const KIM: Year = {
  name: "Kim",
  errors: [1, -1, 1, -1],
  onTime: 12,
  asked: 0,
  changed: 0,
};

export const LEE: Year = {
  name: "Lee",
  errors: [2, -1, -2, 1],
  onTime: 11,
  asked: 6,
  changed: 2,
};

const MONTHS = 12;

function count(n: number, most: number, what: string): void {
  if (!Number.isInteger(n) || n < 0 || n > most) {
    throw new RangeError(
      `${what} must be a whole number from 0 to ${String(most)}, not ${String(n)}`,
    );
  }
}

/** A year scored: the size and bias of the errors, and the counts. A count that cannot be is a RangeError. */
export function scorecard(year: Year) {
  count(year.onTime, MONTHS, "packs on time");
  count(year.asked, Number.MAX_SAFE_INTEGER, "decisions asked into");
  count(year.changed, year.asked, "decisions changed");
  const { size, bias } = errorSummary(year.errors);
  return {
    size,
    bias,
    onTime: year.onTime,
    asked: year.asked,
    changed: year.changed,
  };
}

/** The stop rule of Sam's case: the first 15 cafés must average today's 430 orders a day. */
export const STOP_BELOW = ACTUAL.ordersPerDay;

/** What the first 15 cafés averaged after six months. Made up, like the rest of the company. */
export const SIX_MONTHS_ON = 440;

/** Whether the second step goes ahead when the first cafés average `ordersPerDay`. */
export function goesOn(ordersPerDay: number): boolean {
  if (!Number.isFinite(ordersPerDay) || ordersPerDay < 0) {
    throw new RangeError(
      `orders must be a number of 0 or more, not ${String(ordersPerDay)}`,
    );
  }
  return ordersPerDay >= STOP_BELOW;
}
