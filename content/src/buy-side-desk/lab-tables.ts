/**
 * The numbers of the course's labs, for every tap, worked out at build time by the model that the
 * decks use and written as the page writes them. The page only looks them up, so it has no sums
 * of its own. Pass or Block is the lab's own piece, and is here and tested too.
 */
import { MANDATE } from "./book";

/** The rows of the pre-trade check, in the order in which it names the first one over. */
export type Limit = "position" | "gross" | "net" | "days";

/** A book as if an order had filled. */
export interface After {
  /** Dollars, below 0 for a short. */
  readonly position: number;
  /** Shares of the capital: 1.4 for 140%. */
  readonly gross: number;
  readonly betaNet: number;
  readonly days: number;
}

/** A limit that is met exactly is not broken, whatever a sum in binary leaves behind. */
const above = (value: number, limit: number) => value - limit > 1e-9;

/** The rows over their limit, in order. A value that cannot be is a RangeError. */
export function overLimits({ position, gross, betaNet, days }: After): Limit[] {
  for (const [name, value, least] of [
    ["position", position, -Infinity],
    ["gross", gross, 0],
    ["betaNet", betaNet, -Infinity],
    ["days", days, 0],
  ] as const) {
    if (!(Number.isFinite(value) && value >= least)) {
      throw new RangeError(`${name} cannot be ${String(value)}`);
    }
  }
  const max =
    (position < 0 ? MANDATE.shortMax : MANDATE.longMax) * MANDATE.capital;
  const checks: [Limit, boolean][] = [
    ["position", above(Math.abs(position), max)],
    ["gross", above(gross, MANDATE.grossMax)],
    ["net", above(Math.abs(betaNet), MANDATE.netMax)],
    ["days", above(days, MANDATE.sellDays)],
  ];
  return checks.filter(([, over]) => over).map(([limit]) => limit);
}

/** What the ticket says: "Pass", or "Block: " and the first row over its limit. */
export function verdict(after: After): string {
  const [first] = overLimits(after);
  return first ? `Block: ${first}` : "Pass";
}
