/**
 * Money over time: what a later amount is worth today, what a run of equal yearly amounts is worth,
 * and how long they take to repay a cost. Sessions 7 and 8 value a café and a share with these.
 * Amounts arrive at the end of each year. A rate is a fraction a year: 0.1 is 10%.
 */

function finite(name: string, value: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a number, not ${String(value)}`);
  }
  return value;
}

function checkRate(rate: number): number {
  if (!(finite("a rate", rate) > -1)) {
    throw new RangeError(`a rate must be above −100%, not ${String(rate)}`);
  }
  return rate;
}

function checkYears(years: number): number {
  if (!Number.isInteger(years) || years < 0) {
    throw new RangeError(
      `years must be a whole number from 0, not ${String(years)}`,
    );
  }
  return years;
}

/** What `amount`, paid `years` from now, is worth today at `rate` a year. */
export function presentValue(
  amount: number,
  rate: number,
  years: number,
): number {
  return (
    finite("an amount", amount) / (1 + checkRate(rate)) ** checkYears(years)
  );
}

/** What `perYear`, paid at the end of each of `years` years, is worth today. */
export function valueOfYears(
  perYear: number,
  rate: number,
  years: number,
): number {
  let sum = 0;
  for (let year = 1; year <= checkYears(years); year++) {
    sum += presentValue(perYear, rate, year);
  }
  return sum;
}

/** The value today of the yearly cash, less the cost paid today. Above 0, it earns more than `rate`. */
export function netPresentValue(
  cost: number,
  perYear: number,
  rate: number,
  years: number,
): number {
  if (!(finite("a cost", cost) >= 0)) {
    throw new RangeError(`a cost must be 0 or more, not ${String(cost)}`);
  }
  return valueOfYears(perYear, rate, years) - cost;
}

/** Years until the yearly cash has repaid the cost, ignoring when it arrives. No cash in is a RangeError. */
export function paybackYears(cost: number, perYear: number): number {
  if (!(finite("a cost", cost) >= 0)) {
    throw new RangeError(`a cost must be 0 or more, not ${String(cost)}`);
  }
  if (!(finite("a year's cash", perYear) > 0)) {
    throw new RangeError("a project with no cash coming in never pays back");
  }
  return cost / perYear;
}
