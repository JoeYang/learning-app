/**
 * The arithmetic of the course "How a buy-side desk works": every worked number of its slides is
 * computed here, never typed. Money is in Australian dollars. One part of the file for each
 * session. A value that cannot be is a RangeError that names it.
 */

/** A number as "A$11,203", to the whole dollar, with a minus sign before a loss. */
export function aud(dollars: number): string {
  if (!Number.isFinite(dollars)) {
    throw new RangeError(`there is no amount of ${String(dollars)} dollars`);
  }
  const whole = Math.round(dollars);
  return `${whole < 0 ? "−" : ""}A$${Math.abs(whole).toLocaleString("en-US")}`;
}

/** Basis points in a whole. */
const BPS = 10_000;

function above0(value: number, name: string): void {
  if (!(Number.isFinite(value) && value > 0)) {
    throw new RangeError(`${name} must be above 0, and is ${String(value)}`);
  }
}

// Session 7: execution, what getting in costs.

/** A buy order, from the decision to the close. */
export interface Order {
  /** Shares the manager decided to buy. */
  readonly decided: number;
  readonly decisionPrice: number;
  /** The price when the order reached the market. */
  readonly arrivalPrice: number;
  /** Shares filled by the close. */
  readonly filled: number;
  readonly averageFill: number;
  readonly close: number;
  /** Commission, in basis points of the value filled. */
  readonly commissionBps: number;
}

/** The order of the guide's worked case. */
export const ORDER: Order = {
  decided: 100_000,
  decisionPrice: 20,
  arrivalPrice: 20.02,
  filled: 80_000,
  averageFill: 20.08,
  close: 20.2,
  commissionBps: 5,
};

/** The day's VWAP in the worked case, the volume-weighted average price. */
export const VWAP = 20.1;
/** The stock of the drawing and of the capacity example: 2% daily volatility. */
export const VOLATILITY = 0.02;
/** The edge of the capacity example, in basis points a trade. */
export const EDGE_BPS = 30;

/** A cost, in dollars and in basis points of the value decided. */
export interface Cost {
  readonly dollars: number;
  readonly bps: number;
}

export interface Shortfall {
  /** What the shares were worth at the decision price. */
  readonly decidedValue: number;
  /** The gain of the paper portfolio: all the shares, at the decision price, for free. */
  readonly paper: number;
  /** The gain of the real one, after commission. */
  readonly real: number;
  /** Paper less real: the sum of the four parts. */
  readonly total: Cost;
  readonly delay: Cost;
  readonly impact: Cost;
  readonly opportunity: Cost;
  readonly commission: Cost;
}

/** Implementation shortfall of a buy order, and its four parts. */
export function shortfall(order: Order): Shortfall {
  const { decided, decisionPrice, arrivalPrice, filled, averageFill } = order;
  const { close, commissionBps } = order;
  for (const [name, value] of Object.entries({
    decided,
    decisionPrice,
    arrivalPrice,
    filled,
    averageFill,
    close,
  })) {
    above0(value, name);
  }
  if (!(Number.isFinite(commissionBps) && commissionBps >= 0)) {
    throw new RangeError(`commissionBps is ${String(commissionBps)}`);
  }
  if (filled > decided) {
    throw new RangeError(
      `filled ${String(filled)} shares, more than the ${String(decided)} decided`,
    );
  }
  const decidedValue = decided * decisionPrice;
  const cost = (dollars: number): Cost => ({
    dollars,
    bps: (dollars / decidedValue) * BPS,
  });
  const commission = (filled * averageFill * commissionBps) / BPS;
  const paper = decided * (close - decisionPrice);
  const real = filled * (close - averageFill) - commission;
  return {
    decidedValue,
    paper,
    real,
    total: cost(paper - real),
    delay: cost(filled * (arrivalPrice - decisionPrice)),
    impact: cost(filled * (averageFill - arrivalPrice)),
    opportunity: cost((decided - filled) * (close - decisionPrice)),
    commission: cost(commission),
  };
}

/**
 * The square-root rule: the expected impact in basis points of an order that is `share` of a
 * day's volume (0.04 for 4%), in a stock with this daily volatility (0.02 for 2%). The constant
 * in front is taken as one.
 */
export function impactBps(dailyVolatility: number, share: number): number {
  above0(dailyVolatility, "dailyVolatility");
  if (!(share >= 0 && share <= 1)) {
    throw new RangeError(
      `a share of volume is from 0 to 1, and is ${String(share)}`,
    );
  }
  return dailyVolatility * Math.sqrt(share) * BPS;
}

/** Capacity: the share of a day's volume at which the impact reaches an edge of this many bps. */
export function shareWhereImpactIs(
  edgeBps: number,
  dailyVolatility: number,
): number {
  above0(edgeBps, "edgeBps");
  above0(dailyVolatility, "dailyVolatility");
  const share = (edgeBps / (dailyVolatility * BPS)) ** 2;
  if (share > 1) {
    throw new RangeError(
      `an edge of ${String(edgeBps)} bps outlasts a whole day's volume`,
    );
  }
  return share;
}

/**
 * The price paid on a buy against a benchmark price, in basis points of the benchmark: above 0 is
 * a cost, below 0 is a buy that beat it.
 */
export function slippageBps(price: number, benchmark: number): number {
  above0(price, "price");
  above0(benchmark, "benchmark");
  return ((price - benchmark) / benchmark) * BPS;
}

// Session 1: what the investor keeps, and what is left after the market.

/** How a fund is paid, for one year. Returns and charges are percent of assets. */
export interface Fees {
  /** The fund's return before fees and costs. */
  readonly gross: number;
  /** The management fee, or the costs passed through. */
  readonly assetCharge: number;
  /** The share of the profit that remains, from 0 to 1. */
  readonly profitShare: number;
}

function finite(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a number, and is ${String(value)}`);
  }
}

/** The investor's return: the charge comes off first, then the share of any profit left. */
export function investorKeeps({
  gross,
  assetCharge,
  profitShare,
}: Fees): number {
  finite(gross, "gross");
  if (!(Number.isFinite(assetCharge) && assetCharge >= 0)) {
    throw new RangeError(`assetCharge is ${String(assetCharge)}`);
  }
  if (!(profitShare >= 0 && profitShare <= 1)) {
    throw new RangeError(
      `profitShare is from 0 to 1, and is ${String(profitShare)}`,
    );
  }
  const left = gross - assetCharge;
  return left - Math.max(left, 0) * profitShare;
}

/** Alpha, roughly: the fund's return less its beta times the market's return, in percent. */
export function alphaPercent(
  fund: number,
  beta: number,
  market: number,
): number {
  finite(fund, "fund");
  finite(beta, "beta");
  finite(market, "market");
  return fund - beta * market;
}

// Session 2: the people and the daily loop.

/** The share of a position limit in use once a buy is added: above 1 is over the limit. */
export function limitUsage(held: number, buy: number, limit: number): number {
  if (!(Number.isFinite(held) && held >= 0)) {
    throw new RangeError(`held cannot be ${String(held)}`);
  }
  above0(buy, "buy");
  above0(limit, "limit");
  return (held + buy) / limit;
}

/**
 * The reconciliation of one holding: the shares that the fund, the prime broker and the
 * administrator each show. The answer is the largest gap between two of them, 0 when all agree.
 */
export function recordGap(
  fund: number,
  primeBroker: number,
  administrator: number,
): number {
  const records = [fund, primeBroker, administrator];
  for (const shares of records) {
    if (!(Number.isInteger(shares) && shares >= 0)) {
      throw new RangeError(`a record cannot show ${String(shares)} shares`);
    }
  }
  return Math.max(...records) - Math.min(...records);
}

function wholeShares(value: number, name: string): void {
  if (!Number.isInteger(value)) {
    throw new RangeError(
      `${name} must be a whole number of shares, and is ${String(value)}`,
    );
  }
}

/** The ledger's shares of one holding less the broker's. Shares below 0 are a short. */
export function ledgerGap(ledger: number, broker: number): number {
  wholeShares(ledger, "ledger");
  wholeShares(broker, "broker");
  return ledger - broker;
}

/**
 * The cash that a gap in shares explains, at the price of the fill: above 0, the ledger has paid
 * this much that the broker has not.
 */
export function cashForGap(gap: number, price: number): number {
  wholeShares(gap, "gap");
  above0(price, "price");
  return gap * price;
}

// Session 3: the mandate, rules before trades.

/** The mandate of the practice book. A limit is a share of the capital, a fall a share of the peak. */
export const MANDATE = {
  capital: 10_000_000,
  grossMax: 2,
  /** Net exposure, adjusted for beta, either side of zero. */
  netMax: 0.1,
  longMax: 0.05,
  shortMax: 0.03,
  /** A position can be sold in this many days, at `volumeShare` of normal volume. */
  sellDays: 2,
  volumeShare: 0.1,
  /** Daily 95% VaR. */
  varMax: 0.01,
  flag: 0.03,
  cut: 0.05,
  stop: 0.075,
} as const;

/** The gain that wins back a fall, both as shares: 0.25 after a fall of 0.2. */
export function gainToRecover(fall: number): number {
  if (!(fall >= 0 && fall < 1)) {
    throw new RangeError(`a fall is from 0 to below 1, and is ${String(fall)}`);
  }
  return fall / (1 - fall);
}

export type DrawdownAction = "none" | "flag" | "cut" | "stop";

/** What the mandate says of a book that was worth `peak` at its highest and is worth `value` now. */
export function drawdownAction(peak: number, value: number): DrawdownAction {
  above0(peak, "peak");
  if (!(Number.isFinite(value) && value >= 0)) {
    throw new RangeError(`a book cannot be worth ${String(value)}`);
  }
  const fall = (peak - value) / peak;
  if (fall >= MANDATE.stop) return "stop";
  if (fall >= MANDATE.cut) return "cut";
  return fall >= MANDATE.flag ? "flag" : "none";
}

/**
 * The largest long position in a share that trades `dailyValue` dollars in a normal day: the
 * smaller of the limit on one position and the limit on liquidity.
 */
export function largestLong(dailyValue: number): number {
  above0(dailyValue, "dailyValue");
  return Math.min(
    MANDATE.capital * MANDATE.longMax,
    dailyValue * MANDATE.volumeShare * MANDATE.sellDays,
  );
}

// Session 4: what an edge is.

function within0And1(value: number, name: string): void {
  if (!(value >= 0 && value <= 1)) {
    throw new RangeError(`${name} is from 0 to 1, and is ${String(value)}`);
  }
}

/**
 * Expectancy: the average result of one trade, from the share of trades that win (0.48 for 48%)
 * and the average win and loss. The loss is given as a size above 0, in the unit of the win.
 */
export function expectancy(
  hitRate: number,
  averageWin: number,
  averageLoss: number,
): number {
  within0And1(hitRate, "hitRate");
  above0(averageWin, "averageWin");
  above0(averageLoss, "averageLoss");
  return hitRate * averageWin - (1 - hitRate) * averageLoss;
}

/** The hit rate at which the expectancy is nothing. */
export function breakEvenHitRate(
  averageWin: number,
  averageLoss: number,
): number {
  above0(averageWin, "averageWin");
  above0(averageLoss, "averageLoss");
  return averageLoss / (averageWin + averageLoss);
}

/**
 * The fundamental law of active management: skill (the correlation of forecasts with what
 * happened) times the square root of the independent bets a year, times the share of what the
 * forecasts want that limits and costs let through.
 */
export function informationRatio(
  skill: number,
  bets: number,
  carried = 1,
): number {
  if (!(skill > 0 && skill <= 1)) {
    throw new RangeError(
      `skill is above 0 and at most 1, and is ${String(skill)}`,
    );
  }
  if (!(Number.isInteger(bets) && bets > 0)) {
    throw new RangeError(
      `bets is a whole number above 0, and is ${String(bets)}`,
    );
  }
  within0And1(carried, "carried");
  return skill * Math.sqrt(bets) * carried;
}

// Session 5: sizing, how much.

/** Volatility sizing: the dollar position whose move on a typical day is the risk budget. */
export function positionByVolatility(
  riskBudget: number,
  dailyVolatility: number,
): number {
  above0(riskBudget, "riskBudget");
  above0(dailyVolatility, "dailyVolatility");
  return riskBudget / dailyVolatility;
}

/** Stop sizing: the dollar position that loses this much when the price falls to the stop. */
export function positionByStop(
  lossAccepted: number,
  stopDistance: number,
): number {
  above0(lossAccepted, "lossAccepted");
  above0(stopDistance, "stopDistance");
  return lossAccepted / stopDistance;
}

function correlationWithin(correlation: number): void {
  within0And1(correlation, "correlation");
}

/**
 * The volatility of equal positions of one volatility with one average correlation between each
 * pair, in the unit of the volatility given.
 */
export function portfolioVolatility(
  volatility: number,
  positions: number,
  correlation: number,
): number {
  above0(volatility, "volatility");
  if (!(Number.isInteger(positions) && positions > 0)) {
    throw new RangeError(
      `positions is a whole number above 0, and is ${String(positions)}`,
    );
  }
  correlationWithin(correlation);
  return (
    volatility * Math.sqrt((1 + (positions - 1) * correlation) / positions)
  );
}

/** The volatility that no number of positions gets below: one volatility × √correlation. */
export function volatilityFloor(
  volatility: number,
  correlation: number,
): number {
  above0(volatility, "volatility");
  correlationWithin(correlation);
  return volatility * Math.sqrt(correlation);
}

/**
 * The Kelly size of a simple bet, as a share of capital: the edge divided by the odds. At odds
 * of 1 a win pays what a loss costs.
 */
export function kellyBet(winChance: number, odds: number): number {
  within0And1(winChance, "winChance");
  above0(odds, "odds");
  const size = winChance - (1 - winChance) / odds;
  if (!(size > 0)) {
    throw new RangeError("a bet with no edge has no Kelly size");
  }
  return size;
}

/** The Kelly leverage of an investment: expected return above cash divided by its variance. */
export function kellyLeverage(
  excessReturn: number,
  volatility: number,
): number {
  above0(excessReturn, "excessReturn");
  above0(volatility, "volatility");
  return excessReturn / volatility ** 2;
}

/** The long-run growth a year above cash at a leverage, as a share (0.125 for 12.5%). */
export function logGrowth(
  excessReturn: number,
  volatility: number,
  leverage: number,
): number {
  above0(excessReturn, "excessReturn");
  above0(volatility, "volatility");
  above0(leverage, "leverage");
  return leverage * excessReturn - (leverage * volatility) ** 2 / 2;
}

// Session 6: exposure and the pre-trade check.

/** The dollars of one index point of a SPI 200 future (ASX contract specification). */
export const SPI_POINT = 25;

/** A position, or one side of the book: its value and how strongly it moves with the market. */
export interface Leg {
  readonly value: number;
  readonly beta: number;
}

/** An exposure, in dollars and as a share of the capital (1.4 for 140%). */
export interface Exposed {
  readonly dollars: number;
  readonly share: number;
}

export interface Exposure {
  /** Longs plus shorts. */
  readonly gross: Exposed;
  /** Longs less shorts. */
  readonly net: Exposed;
  /** Longs less shorts, each weighted by its beta. */
  readonly betaNet: Exposed;
}

/** The exposure numbers of a book. */
export function exposure(
  capital: number,
  longs: readonly Leg[],
  shorts: readonly Leg[],
): Exposure {
  above0(capital, "capital");
  for (const { value, beta } of [...longs, ...shorts]) {
    above0(value, "value");
    finite(beta, "beta");
  }
  const sum = (legs: readonly Leg[], of: (leg: Leg) => number) =>
    legs.reduce((total, leg) => total + of(leg), 0);
  const value = (leg: Leg) => leg.value;
  const moves = (leg: Leg) => leg.value * leg.beta;
  const exposed = (dollars: number): Exposed => ({
    dollars,
    share: dollars / capital,
  });
  return {
    gross: exposed(sum(longs, value) + sum(shorts, value)),
    net: exposed(sum(longs, value) - sum(shorts, value)),
    betaNet: exposed(sum(longs, moves) - sum(shorts, moves)),
  };
}

/**
 * The beta-adjusted net, as a share of the capital, if a buy of this value had already filled.
 * `netNow` is the share before it.
 */
export function betaNetAfterBuy(
  netNow: number,
  buy: number,
  beta: number,
  capital: number,
): number {
  finite(netNow, "netNow");
  above0(buy, "buy");
  finite(beta, "beta");
  above0(capital, "capital");
  return netNow + (buy * beta) / capital;
}

/**
 * The beta-adjusted net, as a share of the capital, if a sell or a short of this value had already
 * filled. `netNow` is the share before it.
 */
export function betaNetAfterSell(
  netNow: number,
  sell: number,
  beta: number,
  capital: number,
): number {
  finite(netNow, "netNow");
  above0(sell, "sell");
  finite(beta, "beta");
  above0(capital, "capital");
  return netNow - (sell * beta) / capital;
}

/** Whole SPI 200 futures to sell to bring a long beta-adjusted net, in dollars, to about zero. */
export function futuresToSell(betaNet: number, indexLevel: number): number {
  if (!(Number.isFinite(betaNet) && betaNet >= 0)) {
    throw new RangeError(
      `betaNet is ${String(betaNet)}: selling futures hedges a long book only`,
    );
  }
  above0(indexLevel, "indexLevel");
  return Math.round(betaNet / (SPI_POINT * indexLevel));
}

/** Days to sell a position while being at most `volumeShare` of the average daily value traded. */
export function daysToLiquidate(
  position: number,
  dailyValue: number,
  volumeShare: number,
): number {
  above0(position, "position");
  above0(dailyValue, "dailyValue");
  if (!(volumeShare > 0 && volumeShare <= 1)) {
    throw new RangeError(
      `volumeShare is above 0 and at most 1, and is ${String(volumeShare)}`,
    );
  }
  return position / (volumeShare * dailyValue);
}

// Session 9

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** The day shares and cash change hands, this many business days on, with no holidays. */
export function settlementDay(trade: Weekday, businessDays: number): Weekday {
  const from = WEEKDAYS.indexOf(trade);
  if (from < 0) {
    throw new RangeError(`no market trades on a ${trade}`);
  }
  if (!(Number.isInteger(businessDays) && businessDays >= 1)) {
    throw new RangeError(
      `a cycle is 1 or more business days, and is ${String(businessDays)}`,
    );
  }
  return WEEKDAYS[(from + businessDays) % WEEKDAYS.length] ?? trade;
}

// Session 8: booking, P&L and NAV.

/** The days of a year, for one day of a yearly rate. */
const YEAR_DAYS = 365;

/** A holding from yesterday, and its two closing prices. Short shares are below 0. */
export interface Holding {
  readonly shares: number;
  readonly from: number;
  readonly to: number;
}

/** A trade of today. Shares sold are below 0. */
export interface Trade {
  readonly shares: number;
  readonly fill: number;
  readonly close: number;
}

/** Money or shares borrowed, with the yearly rate paid on them (0.044 for 4.4%). */
export interface Borrowed {
  readonly amount: number;
  readonly rate: number;
}

export interface Day {
  readonly positions: readonly Holding[];
  readonly trades: readonly Trade[];
  readonly borrowedCash: Borrowed;
  readonly borrowedShares: Borrowed;
  /** Commission, in basis points of the value traded. */
  readonly commissionBps: number;
}

/** One day's profit and loss, line by line. A loss or a cost is below 0. */
export interface DayPnl {
  readonly position: readonly number[];
  readonly trading: readonly number[];
  readonly interest: number;
  readonly borrowFee: number;
  readonly commission: number;
  readonly total: number;
}

/** The capital of the worked day. */
export const CAPITAL = 10_000_000;

/** The day of the guide's worked case: ABC long, XYZ short, DEF bought. */
export const DAY: Day = {
  positions: [
    { shares: 20_000, from: 25, to: 25.4 },
    { shares: -10_000, from: 40, to: 40.3 },
  ],
  trades: [{ shares: 5_000, fill: 10.1, close: 10.05 }],
  borrowedCash: { amount: 1_000_000, rate: 0.044 },
  borrowedShares: { amount: 400_000, rate: 0.03 },
  commissionBps: 5,
};

function notBelow0(value: number, name: string): void {
  if (!(Number.isFinite(value) && value >= 0)) {
    throw new RangeError(
      `${name} must not be below 0, and is ${String(value)}`,
    );
  }
}

/** One day's cost of something borrowed, below 0. */
function oneDayCost({ amount, rate }: Borrowed): number {
  notBelow0(amount, "amount");
  notBelow0(rate, "rate");
  return (-amount * rate) / YEAR_DAYS;
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

/** The day's P&L from the bottom up: positions, trades, carry and costs. */
export function dayPnl(day: Day): DayPnl {
  const position = day.positions.map(({ shares, from, to }) => {
    finite(shares, "shares");
    above0(from, "from");
    above0(to, "to");
    return shares * (to - from);
  });
  const trading = day.trades.map(({ shares, fill, close }) => {
    finite(shares, "shares");
    above0(fill, "fill");
    above0(close, "close");
    return shares * (close - fill);
  });
  notBelow0(day.commissionBps, "commissionBps");
  const traded = sum(day.trades.map((t) => Math.abs(t.shares) * t.fill));
  const interest = oneDayCost(day.borrowedCash);
  const borrowFee = oneDayCost(day.borrowedShares);
  const commission = (-traded * day.commissionBps) / BPS;
  const total =
    sum(position) + sum(trading) + interest + borrowFee + commission;
  return { position, trading, interest, borrowFee, commission, total };
}

/** The two yearly returns of the guide's fund. */
export const FUND_YEARS: readonly number[] = [0.2, -0.1];
/** What the guide's investor paid in, at the start of each year. */
export const PAID_IN: readonly number[] = [1_000_000, 9_000_000];

/** The time-weighted return: the years chained, whatever money came in or went out. */
export function timeWeighted(returns: readonly number[]): {
  readonly total: number;
  readonly yearly: number;
} {
  if (returns.length === 0) {
    throw new RangeError("returns must hold a year");
  }
  let growth = 1;
  for (const value of returns) {
    above0(1 + value, "1 + a return");
    growth *= 1 + value;
  }
  return { total: growth - 1, yearly: growth ** (1 / returns.length) - 1 };
}

/**
 * What an investor got who paid `paidIn[i]` in at the start of year i. `yearly` is the
 * money-weighted return: the one rate at which the payments grow to the final value.
 */
export function investorResult(
  returns: readonly number[],
  paidIn: readonly number[],
): {
  readonly paidIn: number;
  readonly value: number;
  readonly gain: number;
  readonly yearly: number;
} {
  timeWeighted(returns);
  if (paidIn.length !== returns.length) {
    throw new RangeError("paidIn must have one amount for each year");
  }
  paidIn.forEach((amount) => {
    notBelow0(amount, "paidIn");
  });
  const put = sum(paidIn);
  above0(put, "the total of paidIn");
  const value = returns.reduce(
    (held, r, i) => (held + (paidIn[i] ?? 0)) * (1 + r),
    0,
  );
  const grown = (rate: number) =>
    paidIn.reduce((held, amount) => (held + amount) * (1 + rate), 0);
  let low = -1;
  let high = 1;
  while (grown(high) < value) high *= 2;
  for (let step = 0; step < 100; step++) {
    const middle = (low + high) / 2;
    if (grown(middle) < value) low = middle;
    else high = middle;
  }
  return { paidIn: put, value, gain: value - put, yearly: (low + high) / 2 };
}

// Session 10: performance, and whether it was skill.

/** The two simulated years of the guide's worked case, as its table prints them. */
export const PERFORMANCE = {
  years: 2,
  days: 504,
  trueSharpe: 0.9,
  trueVolatility: 6,
  totalReturn: 10.2,
  yearReturn: 5,
  volatility: 6.1,
  sharpe: 0.82,
  sortino: 1.2,
  maxDrawdown: -6.1,
  calmar: 0.81,
  upDays: 52.4,
  upToDown: 1.05,
  bestDay: 1.24,
  worstDay: -1.34,
  confidence: 1.16,
} as const;

/** The Sharpe ratio: return above cash over volatility, both per year in percent. */
export function performanceSharpe(
  returnAboveCash: number,
  volatility: number,
): number {
  finite(returnAboveCash, "the return above cash");
  above0(volatility, "the volatility");
  return returnAboveCash / volatility;
}

/** Roughly how sure a track record is: the Sharpe ratio times √years. 2 is the usual bar. */
export function performanceConfidence(sharpe: number, years: number): number {
  finite(sharpe, "the Sharpe ratio");
  above0(years, "the years");
  return sharpe * Math.sqrt(years);
}

/** The years a Sharpe ratio above 0 needs to score 2: (2 ÷ Sharpe ratio)². */
export function performanceYearsNeeded(sharpe: number): number {
  above0(sharpe, "the Sharpe ratio");
  return (2 / sharpe) ** 2;
}

/** The Calmar ratio: a year's return over the size of the maximum drawdown, which is below 0. */
export function performanceCalmar(
  yearReturn: number,
  maxDrawdown: number,
): number {
  finite(yearReturn, "the return");
  above0(-maxDrawdown, "the size of the maximum drawdown");
  return yearReturn / -maxDrawdown;
}

/** Return above the benchmark over tracking error, all per year in percent. */
export function performanceInformationRatio(
  fundReturn: number,
  benchmarkReturn: number,
  trackingError: number,
): number {
  finite(fundReturn, "the return");
  finite(benchmarkReturn, "the benchmark's return");
  above0(trackingError, "the tracking error");
  return (fundReturn - benchmarkReturn) / trackingError;
}

// Session 11: risk, how much can it lose.

/** The practice book of the risk report: its volatility and its two sides before the hedge. */
export const RISK = {
  annualVolatility: 0.06,
  /** Daily volatilities from the middle to the 95% and 99% lines of a normal curve. */
  z95: 1.645,
  z99: 2.326,
  longs: 8_000_000,
  shorts: 6_000_000,
} as const;

/** Trading days in a year. */
const RISK_YEAR = 252;

/** The volatility of one day, from that of a year, both as shares. */
export function riskDailyVolatility(annual: number): number {
  above0(annual, "annual volatility");
  return annual / Math.sqrt(RISK_YEAR);
}

/** Value at risk in dollars: the multiplier times daily volatility times √days times capital. */
export function riskValueAtRisk(
  capital: number,
  dailyVolatility: number,
  multiplier: number,
  days = 1,
): number {
  above0(capital, "capital");
  above0(dailyVolatility, "daily volatility");
  above0(multiplier, "multiplier");
  above0(days, "days");
  return multiplier * dailyVolatility * Math.sqrt(days) * capital;
}

/**
 * The loss in dollars, above 0 for a loss, when the longs move by one share of their value and
 * the shorts by another (−0.05 is a fall of 5%).
 */
export function riskSpreadLoss(
  longs: number,
  shorts: number,
  longMove: number,
  shortMove: number,
): number {
  above0(longs, "longs");
  above0(shorts, "shorts");
  finite(longMove, "longMove");
  finite(shortMove, "shortMove");
  return shorts * shortMove - longs * longMove;
}

/** Expected shortfall: the average loss of the days whose loss is beyond the line. */
export function riskExpectedShortfall(
  losses: readonly number[],
  line: number,
): number {
  for (const loss of losses) finite(loss, "loss");
  const beyond = losses.filter((loss) => loss > line);
  if (beyond.length === 0) {
    throw new RangeError(`no day lost more than ${String(line)}`);
  }
  return sum(beyond) / beyond.length;
}

/** How many of these days should lose more than a VaR of this level (0.95 for 95%). */
export function riskBreachesExpected(days: number, level: number): number {
  above0(days, "days");
  if (!(level > 0 && level < 1)) {
    throw new RangeError(
      `level is above 0 and below 1, and is ${String(level)}`,
    );
  }
  return days * (1 - level);
}

// Session 12: review, where the P&L came from.

/** One side of the book over a period: its value (below 0 for shorts), its beta and its result. */
export interface ReviewSide {
  readonly value: number;
  readonly beta: number;
  readonly actual: number;
}

/** A period to attribute. The market's move is a share (0.02 for up 2%). */
export interface ReviewMonth {
  readonly capital: number;
  readonly market: number;
  readonly longs: ReviewSide;
  readonly shorts: ReviewSide;
  /** What the futures hedge made: all of it is the market. */
  readonly hedge: number;
  /** A size, 0 or above. */
  readonly costs: number;
}

/** The month of the guide's worked case, on the A$10m practice book. */
export const REVIEW_MONTH: ReviewMonth = {
  capital: MANDATE.capital,
  market: 0.02,
  longs: { value: 8_000_000, beta: 1.1, actual: 248_000 },
  shorts: { value: -6_000_000, beta: 0.9, actual: -84_000 },
  hedge: -68_000,
  costs: 22_000,
};

/** A result, split into the part the market explains and the rest. */
export interface ReviewPart {
  readonly actual: number;
  readonly market: number;
  readonly selection: number;
}

export interface Attribution {
  readonly longs: ReviewPart;
  readonly shorts: ReviewPart;
  readonly hedge: ReviewPart;
  readonly costs: number;
  /** All the results, less costs. */
  readonly total: number;
  readonly market: number;
  readonly selection: number;
}

/** Each side split into beta times the market's move, and selection; the hedge; less costs. */
export function reviewAttribution(month: ReviewMonth): Attribution {
  const { market, longs, shorts, hedge, costs } = month;
  finite(market, "market");
  if (!(longs.value > 0)) {
    throw new RangeError(`longs are worth above 0, not ${String(longs.value)}`);
  }
  if (!(shorts.value < 0)) {
    throw new RangeError(
      `shorts are worth below 0, not ${String(shorts.value)}`,
    );
  }
  finite(hedge, "hedge");
  if (!(Number.isFinite(costs) && costs >= 0)) {
    throw new RangeError(`costs cannot be ${String(costs)}`);
  }
  const part = ({ value, beta, actual }: ReviewSide): ReviewPart => {
    finite(value, "value");
    finite(beta, "beta");
    finite(actual, "actual");
    const explained = value * beta * market;
    return { actual, market: explained, selection: actual - explained };
  };
  const long = part(longs);
  const short = part(shorts);
  return {
    longs: long,
    shorts: short,
    hedge: { actual: hedge, market: hedge, selection: 0 },
    costs,
    total: long.actual + short.actual + hedge - costs,
    market: long.market + short.market + hedge,
    selection: long.selection + short.selection,
  };
}

/** Costs as a share of the selection profit (0.23 for 23%). */
export function reviewCostShare(costs: number, selection: number): number {
  if (!(Number.isFinite(costs) && costs >= 0)) {
    throw new RangeError(`costs cannot be ${String(costs)}`);
  }
  above0(selection, "selection");
  return costs / selection;
}

/**
 * The selection of a short book, in percent of its value: what the market should have cost it
 * (beta times the market's rise) less what the shares shorted did cost it.
 */
export function reviewShortSelection(
  rise: number,
  beta: number,
  market: number,
): number {
  return -alphaPercent(rise, beta, market);
}

// Session 13

/** One arbitrage of a future against the basket of shares of its index. */
export interface ArbitrageCase {
  readonly index: number;
  /** Your own funding rate for a year, as a share. */
  readonly rate: number;
  /** Days to expiry. */
  readonly days: number;
  /** Dividends expected before expiry, in index points. */
  readonly dividends: number;
  readonly future: number;
  /** All trading costs, in and out, in index points. */
  readonly costs: number;
  readonly contracts: number;
  /** Dollars for each point of one contract. */
  readonly pointValue: number;
}

/** The guide's case of sixty days to expiry. */
export const ARBITRAGE: ArbitrageCase = {
  index: 8_000,
  rate: 0.044,
  days: 60,
  dividends: 45,
  future: 8_021,
  costs: 3,
  contracts: 100,
  pointValue: 25,
};

function atLeast0(value: number, name: string): void {
  if (!(Number.isFinite(value) && value >= 0)) {
    throw new RangeError(`${name} must be 0 or more, and is ${String(value)}`);
  }
}

/** Fair value: the index, plus simple interest to expiry, less the dividends before it. */
export function arbitrageFairValue(
  index: number,
  rate: number,
  days: number,
  dividends: number,
): number {
  above0(index, "index");
  atLeast0(rate, "rate");
  atLeast0(days, "days");
  atLeast0(dividends, "dividends");
  return index * (1 + (rate * days) / 365) - dividends;
}

/** The gap of a future to fair value, and what a rich one earns after costs. */
export function arbitrageTrade(c: ArbitrageCase) {
  above0(c.days, "days");
  above0(c.contracts, "contracts");
  above0(c.pointValue, "point value");
  atLeast0(c.costs, "costs");
  const fair = arbitrageFairValue(c.index, c.rate, c.days, c.dividends);
  const rich = c.future - fair;
  const net = rich - c.costs;
  const perContract = net * c.pointValue;
  const profit = perContract * c.contracts;
  const basket = c.index * c.pointValue * c.contracts;
  const bps = (profit / basket) * BPS;
  return {
    interest: (c.index * c.rate * c.days) / 365,
    fair,
    rich,
    net,
    perContract,
    profit,
    basket,
    bps,
    yearlyBps: (bps * 365) / c.days,
  };
}

/** The cash that short futures call when the index rises by a share of itself. */
export function arbitrageMarginCall(
  index: number,
  rise: number,
  contracts: number,
  pointValue: number,
): number {
  above0(index, "index");
  atLeast0(rise, "rise");
  above0(contracts, "contracts");
  above0(pointValue, "point value");
  return index * rise * pointValue * contracts;
}

/** What to do with the future, for its gap to fair value: inside the costs, nothing. */
export function arbitrageSide(gap: number, costs: number) {
  if (!Number.isFinite(gap)) {
    throw new RangeError(`there is no gap of ${String(gap)} points`);
  }
  atLeast0(costs, "costs");
  if (Math.abs(gap) <= costs) return "no trade";
  return gap > 0 ? "sell the future" : "buy the future";
}

// Session 14

/** The price of a buy on the spreadsheet desk: the next open plus the cost model. */
export function practiceFillPrice(nextOpen: number, costBps: number): number {
  above0(nextOpen, "next open");
  atLeast0(costBps, "cost model");
  return nextOpen * (1 + costBps / BPS);
}

/** Gross exposure in % of capital after an order of so many dollars. */
export function practiceGrossPercent(
  grossPercent: number,
  orderDollars: number,
  capital: number,
): number {
  atLeast0(grossPercent, "gross");
  atLeast0(orderDollars, "order");
  above0(capital, "capital");
  return grossPercent + (orderDollars / capital) * 100;
}
