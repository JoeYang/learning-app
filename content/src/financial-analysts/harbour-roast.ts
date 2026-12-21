/**
 * Harbour Roast, the made-up café chain of the course: its drivers, and the sums that turn them
 * into sales, profit and the causes of a change. Every figure on a slide comes from here, so a
 * slide cannot drift from the model. The quarter is 13 weeks to the end of September.
 */

/** 13 weeks. */
export const DAYS = 91;
/** What a café costs a quarter, besides ingredients: rent, staff and its equipment charge. */
export const CAFE_COST = 150_000;
export const HEAD_OFFICE = 3_000_000;
/** A quarter of 6% a year on a loan of 20 million. */
export const INTEREST = 300_000;
export const TAX_RATE = 0.25;
/** How many shares the owners hold between them. */
export const SHARES = 20_000_000;

/** What a quarter depends on. Money is in dollars. */
export interface Drivers {
  readonly cafes: number;
  /** Orders per café per day. */
  readonly ordersPerDay: number;
  readonly averageOrder: number;
  /** Kilograms of ingredients that one order uses. */
  readonly kilosPerOrder: number;
  readonly pricePerKilo: number;
}

/** The plan that the board approved before the price rise was decided. */
export const PLAN: Drivers = {
  cafes: 120,
  ordersPerDay: 450,
  averageOrder: 6.5,
  kilosPerOrder: 0.39,
  pricePerKilo: 5,
};

/** What happened: two cafés opened late, prices rose, orders fell, and more was wasted. */
export const ACTUAL: Drivers = {
  cafes: 118,
  ordersPerDay: 430,
  averageOrder: 6.8,
  kilosPerOrder: 0.4,
  pricePerKilo: 4.95,
};

/** The same quarter a year before: fewer cafés, each as busy as the plan. */
export const LAST_YEAR: Drivers = { ...PLAN, cafes: 110 };

/** What people outside and inside expected of sales, besides the plan. */
export const CONSENSUS_SALES = 31_600_000;
export const JUNE_FORECAST_SALES = 31_200_000;

/** What outside analysts expected of profit per share, and of sales in the quarter after. */
export const CONSENSUS_PER_SHARE = 0.042;
export const CONSENSUS_NEXT_SALES = 33_400_000;

/** What the company told investors to expect of the next quarter's sales. */
export const GUIDANCE = { low: 31_500_000, high: 32_500_000 } as const;

/** Sam's first estimate of operating profit, on the day after the quarter. */
export const FLASH = { low: 1_300_000, high: 1_700_000 } as const;

/** Orders per café per day, by the time of day: the plan, and what happened. */
export const ORDERS_BY_TIME = {
  morning: { plan: 200, actual: 172 },
  lunch: { plan: 130, actual: 140 },
  later: { plan: 120, actual: 118 },
} as const;

/** The actual quarter in two groups: the cafés with a new rival close by, and the others. */
export const CAFES_BY_RIVAL = {
  near: { cafes: 30, ordersPerDay: 386 },
  far: { cafes: 88, ordersPerDay: 445 },
} as const;

/** Two ways from an average order of 6.50 to one of 6.80: dearer menus, or more meals. */
export const MIX = {
  plan: { drink: 5, meal: 11, mealShare: 0.25 },
  dearer: { drink: 5.23, meal: 11.51, mealShare: 0.25 },
  moreMeals: { drink: 5, meal: 11, mealShare: 0.3 },
} as const;

export interface Quarter {
  readonly orders: number;
  readonly sales: number;
  readonly operatingProfit: number;
  readonly netProfit: number;
  readonly perShare: number;
}

/** What one order costs in ingredients. */
export function ingredientsPerOrder(d: Drivers): number {
  return d.kilosPerOrder * d.pricePerKilo;
}

/** The quarter that the drivers make. A driver below 0, or not a number, is a RangeError. */
export function quarter(d: Drivers): Quarter {
  for (const [name, value] of Object.entries(d)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(`${name} must be 0 or more, not ${String(value)}`);
    }
  }
  const orders = d.cafes * d.ordersPerDay * DAYS;
  const sales = orders * d.averageOrder;
  const operatingProfit =
    sales - orders * ingredientsPerOrder(d) - d.cafes * CAFE_COST - HEAD_OFFICE;
  const beforeTax = operatingProfit - INTEREST;
  const netProfit = beforeTax - Math.max(0, beforeTax) * TAX_RATE;
  return {
    orders,
    sales,
    operatingProfit,
    netProfit,
    perShare: netProfit / SHARES,
  };
}

/** One cause of a change, and what it was worth. */
export interface Part {
  readonly driver: "cafes" | "orders" | "price" | "ingredients";
  readonly amount: number;
}

/** Changes one driver at a time, in a fixed order, and takes what each step was worth. */
function walk(
  from: Drivers,
  to: Drivers,
  measure: (q: Quarter) => number,
): Part[] {
  const changes: [Part["driver"], Partial<Drivers>][] = [
    ["cafes", { cafes: to.cafes }],
    ["orders", { ordersPerDay: to.ordersPerDay }],
    ["price", { averageOrder: to.averageOrder }],
    [
      "ingredients",
      { kilosPerOrder: to.kilosPerOrder, pricePerKilo: to.pricePerKilo },
    ],
  ];
  let now = from;
  return changes.map(([driver, change]) => {
    const next = { ...now, ...change };
    const amount = measure(quarter(next)) - measure(quarter(now));
    now = next;
    return { driver, amount };
  });
}

/** What moved sales: cafés, then orders, then price. Ingredients cannot move sales. */
export function salesBridge(from: Drivers, to: Drivers): Part[] {
  return walk(from, to, (q) => q.sales).slice(0, 3);
}

/** What moved operating profit: the same causes, then the ingredients. */
export function profitBridge(from: Drivers, to: Drivers): Part[] {
  return walk(from, to, (q) => q.operatingProfit);
}

/** The change in what the ingredients cost: from the price paid, and from the amount used. */
export function ingredientSplit(
  from: Drivers,
  to: Drivers,
): { pricePaid: number; amountUsed: number } {
  const { orders } = quarter(to);
  return {
    pricePaid:
      orders * to.kilosPerOrder * (to.pricePerKilo - from.pricePerKilo),
    amountUsed:
      orders * from.pricePerKilo * (to.kilosPerOrder - from.kilosPerOrder),
  };
}

/** What some cafés gave or took from profit because their orders differ from the plan. */
export function ordersEffect(group: {
  readonly cafes: number;
  readonly ordersPerDay: number;
}): number {
  const perOrder = PLAN.averageOrder - ingredientsPerOrder(PLAN);
  return (
    group.cafes * (group.ordersPerDay - PLAN.ordersPerDay) * DAYS * perOrder
  );
}

/** How much more one café sells than it did: the growth that new cafés do not explain. */
export function sameCafeGrowth(from: Drivers, to: Drivers): number {
  const perCafe = (d: Drivers) => d.ordersPerDay * d.averageOrder;
  return perCafe(to) / perCafe(from) - 1;
}

/** The amount in millions to two places, without its sign. */
function millions(amount: number): { text: string; sign: -1 | 0 | 1 } {
  if (!Number.isFinite(amount)) {
    throw new RangeError(`an amount must be a number, not ${String(amount)}`);
  }
  const text = (Math.abs(amount) / 1e6).toFixed(2);
  return { text, sign: text === "0.00" ? 0 : amount < 0 ? -1 : 1 };
}

/** An amount for a slide: "$31.40m", and "+$1.39m" for a gain when `sign` is set. */
export function usd(amount: number, options: { sign?: boolean } = {}): string {
  const { text, sign } = millions(amount);
  const mark = sign < 0 ? "−" : sign > 0 && options.sign === true ? "+" : "";
  return `${mark}$${text}m`;
}

/**
 * The same amount for the voice, as a person would say it: "31.4 million dollars", and "200 thousand
 * dollars" below a million. It says the rounded figure of the slide, so the two agree.
 */
export function usdSay(amount: number): string {
  const { text, sign } = millions(amount);
  if (sign === 0) return "nothing";
  const shown = Number(text);
  const said =
    shown < 1
      ? `${String(Math.round(shown * 1000))} thousand`
      : `${String(shown)} million`;
  return `${sign < 0 ? "minus " : ""}${said} dollars`;
}

/** A change for a slide, with its sign: "−1.7%". `digits` is the places after the point. */
export function pct(change: number, digits = 1): string {
  if (!Number.isFinite(change)) {
    throw new RangeError(`a change must be a number, not ${String(change)}`);
  }
  const text = Math.abs(change * 100).toFixed(digits);
  if (Number(text) === 0) return `${text}%`;
  return `${change < 0 ? "−" : "+"}${text}%`;
}
