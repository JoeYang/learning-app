/**
 * The three statements of Harbour Roast: the lines of its profit statement, its balance sheet in
 * June and September, and the cash flow that joins them. The drivers and the profit are those of
 * `harbour-roast.ts`; here is what it owns, owes and pays. Money is in dollars.
 */

import {
  CAFE_COST,
  HEAD_OFFICE,
  INTEREST,
  ingredientsPerOrder,
  quarter,
  type Drivers,
} from "./harbour-roast";

/** What it costs to fit out and equip a café, and how many years it is charged over. */
export const OPENING_COST = 800_000;
export const EQUIPMENT_YEARS = 10;

/** The equipment of one café, charged to one quarter. It is part of what a café costs. */
export const EQUIPMENT_CHARGE = OPENING_COST / EQUIPMENT_YEARS / 4;

/** The rest of what a café costs a quarter: rent and staff, which are paid in cash. */
export const CAFE_RUNNING_COST = CAFE_COST - EQUIPMENT_CHARGE;

export interface ProfitLines {
  readonly sales: number;
  readonly ingredients: number;
  readonly cafes: number;
  readonly headOffice: number;
  readonly operatingProfit: number;
  readonly interest: number;
  readonly tax: number;
  readonly netProfit: number;
}

/** The profit statement of a quarter, line by line. Costs are above 0. */
export function profitLines(d: Drivers): ProfitLines {
  const { orders, sales, operatingProfit, netProfit } = quarter(d);
  return {
    sales,
    ingredients: orders * ingredientsPerOrder(d),
    cafes: d.cafes * CAFE_COST,
    headOffice: HEAD_OFFICE,
    operatingProfit,
    interest: INTEREST,
    tax: operatingProfit - INTEREST - netProfit,
    netProfit,
  };
}

/** What happened to the balance sheet in a quarter, besides the profit. */
export interface Moves {
  /** How much more stock there is, and how much more customers owe. */
  readonly stock: number;
  readonly owedToUs: number;
  /** How much more is owed to suppliers: below 0 when bills were paid sooner. */
  readonly billsToPay: number;
  /** Paid for equipment, and paid back on the loan. */
  readonly newEquipment: number;
  readonly loanRepaid: number;
}

/**
 * The quarter that happened: beans were bought early while the price was low, office customers
 * took longer to pay, suppliers were paid sooner, and the builders of four cafés were paid.
 */
export const MOVES: Moves = {
  stock: 900_000,
  owedToUs: 300_000,
  billsToPay: -500_000,
  newEquipment: 4 * OPENING_COST,
  loanRepaid: 500_000,
};

export interface CashFlow {
  readonly netProfit: number;
  readonly equipmentCharge: number;
  /** Stock, customers and suppliers together. */
  readonly working: number;
  /** The three above, summed: cash from running the cafés. */
  readonly operations: number;
  readonly newEquipment: number;
  readonly loan: number;
  readonly change: number;
}

/** From the profit of a quarter to the change in its cash. A minus is cash that went out. */
export function cashFlow(d: Drivers, moves: Moves): CashFlow {
  for (const [name, value] of Object.entries(moves)) {
    if (!Number.isFinite(value)) {
      throw new RangeError(`${name} must be a number, not ${String(value)}`);
    }
  }
  const { netProfit } = quarter(d);
  const equipmentCharge = d.cafes * EQUIPMENT_CHARGE;
  const working = moves.billsToPay - moves.stock - moves.owedToUs;
  const operations = netProfit + equipmentCharge + working;
  return {
    netProfit,
    equipmentCharge,
    working,
    operations,
    newEquipment: -moves.newEquipment,
    loan: -moves.loanRepaid,
    change: operations - moves.newEquipment - moves.loanRepaid,
  };
}

/** What the company owns, then what it owes. The owners' part is what is left. */
export interface Balance {
  readonly cash: number;
  readonly stock: number;
  readonly owedToUs: number;
  readonly equipment: number;
  readonly billsToPay: number;
  readonly loan: number;
}

/** The day before the quarter began. */
export const JUNE: Balance = {
  cash: 6_000_000,
  stock: 1_000_000,
  owedToUs: 400_000,
  equipment: 52_000_000,
  billsToPay: 5_000_000,
  loan: 20_000_000,
};

export function totalAssets(b: Balance): number {
  return b.cash + b.stock + b.owedToUs + b.equipment;
}

/** What is left for the owners when every debt is paid, at the amounts in the books. */
export function ownersPart(b: Balance): number {
  return totalAssets(b) - b.billsToPay - b.loan;
}

/** The balance sheet a quarter later. Spending more cash than there is, is a RangeError. */
export function balanceAfter(start: Balance, d: Drivers, moves: Moves) {
  const flow = cashFlow(d, moves);
  const cash = start.cash + flow.change;
  if (cash < 0)
    throw new RangeError("the quarter spends more cash than it has");
  const after: Balance = {
    cash,
    stock: start.stock + moves.stock,
    owedToUs: start.owedToUs + moves.owedToUs,
    equipment: start.equipment + moves.newEquipment - flow.equipmentCharge,
    billsToPay: start.billsToPay + moves.billsToPay,
    loan: start.loan - moves.loanRepaid,
  };
  return after;
}

/** One new café, as busy as the average of the drivers, after four quarters and before tax. */
export function newCafe(d: Drivers) {
  const { orders, sales } = quarter({ ...d, cafes: 1 });
  const ingredients = 4 * orders * ingredientsPerOrder(d);
  const runningCost = 4 * CAFE_RUNNING_COST;
  const charge = 4 * EQUIPMENT_CHARGE;
  const cashIn = 4 * sales - ingredients - runningCost;
  return {
    sales: 4 * sales,
    ingredients,
    runningCost,
    charge,
    profit: cashIn - charge,
    cashIn,
    /** Since the day before it opened: the opening cost is out, a year of cash is in. */
    cashSoFar: cashIn - OPENING_COST,
    equipment: OPENING_COST - charge,
  };
}

/** How many times operating profit pays the interest, with `loan` more borrowed at `rate`. */
export function coverAfterBorrowing(
  d: Drivers,
  loan: number,
  rate: number,
): number {
  if (!(loan >= 0) || !(rate >= 0) || !Number.isFinite(loan * rate)) {
    throw new RangeError("a loan and its rate must be 0 or more");
  }
  return quarter(d).operatingProfit / (INTEREST + (loan * rate) / 4);
}
