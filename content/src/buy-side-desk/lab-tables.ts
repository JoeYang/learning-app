/**
 * The numbers of the course's labs, for every tap, worked out at build time by the model that the
 * decks use and written as the page writes them. The page only looks them up, so it has no sums
 * of its own. Pass or Block is the lab's own piece, and is here and tested too.
 */
import {
  DAY,
  EDGE_BPS,
  MANDATE,
  SPI_POINT,
  VOLATILITY,
  aud,
  betaNetAfterBuy,
  betaNetAfterSell,
  cashForGap,
  dayPnl,
  daysToLiquidate,
  drawdownAction,
  futuresToSell,
  impactBps,
  ledgerGap,
  positionByVolatility,
  practiceGrossPercent,
  type DrawdownAction,
} from "./book";

export type Side = "Buy" | "Short";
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

/** The raw inputs of the order-ticket lab. */
export const TICKET = {
  riskBudget: 5_000,
  stocks: [
    { label: "Calm", volatility: 0.0125 },
    { label: "Middling", volatility: 0.025 },
    { label: "Jumpy", volatility: 0.05 },
  ],
  /** The book before the order: deck 14 gives these two, on its Tuesday. */
  grossPercentNow: 140,
  betaNetNow: 0.02,
  /** The stock of step 2: what it trades a day, and its beta. */
  dailyValue: 20_000_000,
  beta: 1,
  sizes: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => n * 100_000),
  /** The buy of steps 3 and 4. */
  buy: 400_000,
  betas: [0.6, 1, 1.5],
  index: 8_000,
  volumes: [20_000_000, 4_000_000, 1_000_000],
} as const;

const SIDES: readonly Side[] = ["Buy", "Short"];

/** The book after an order of one of the control's sizes. */
export function orderAfter(side: Side, size: number): After {
  if (!SIDES.includes(side)) {
    throw new RangeError(`side is Buy or Short, not ${JSON.stringify(side)}`);
  }
  if (!TICKET.sizes.includes(size)) {
    throw new RangeError(`size ${String(size)} is not a step of the control`);
  }
  const net = side === "Buy" ? betaNetAfterBuy : betaNetAfterSell;
  return {
    position: side === "Buy" ? size : -size,
    gross:
      practiceGrossPercent(TICKET.grossPercentNow, size, MANDATE.capital) / 100,
    betaNet: net(TICKET.betaNetNow, size, TICKET.beta, MANDATE.capital),
    days: daysToLiquidate(size, TICKET.dailyValue, MANDATE.volumeShare),
  };
}

const futureValue = SPI_POINT * TICKET.index;

const hedged = TICKET.betas.map((beta) => {
  const netAfter = betaNetAfterBuy(
    TICKET.betaNetNow,
    TICKET.buy,
    beta,
    MANDATE.capital,
  );
  const futures = futuresToSell(netAfter * MANDATE.capital, TICKET.index);
  // A future on the index has a beta of 1 to it.
  const left = betaNetAfterSell(
    netAfter,
    futures * futureValue,
    1,
    MANDATE.capital,
  );
  return { netAfter, futures, left };
});

const sizePositions = TICKET.stocks.map(({ volatility }) =>
  positionByVolatility(TICKET.riskBudget, volatility),
);

const exitDays = TICKET.volumes.map((volume) =>
  daysToLiquidate(TICKET.buy, volume, MANDATE.volumeShare),
);

/** The raw results behind the formatted tables, for the tests and the reasons of the lab. */
export const ticketNumbers = { sizePositions, hedge: hedged, exitDays };

/** A share as "4.4%", "1.25%" or "−2%". */
const percent = (share: number) =>
  `${String(Number((share * 100).toFixed(2))).replace("-", "−")}%`;
/** Days or a beta, with at least one decimal: "0.05", "1.0". */
const decimal = (value: number) =>
  value.toLocaleString("en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
const millions = (dollars: number) => `A$${String(dollars / 1_000_000)}m`;

function ticketOf(side: Side, size: number) {
  const after = orderAfter(side, size);
  const over = overLimits(after);
  const max =
    side === "Buy"
      ? MANDATE.longMax * MANDATE.capital
      : -MANDATE.shortMax * MANDATE.capital;
  const row = (
    limit: Limit,
    label: string,
    now: string,
    then: string,
    most: string,
  ) => ({ label, now, after: then, limit: most, over: over.includes(limit) });
  return {
    rows: [
      row("position", "Position", aud(0), aud(after.position), aud(max)),
      row(
        "gross",
        "Gross",
        percent(TICKET.grossPercentNow / 100),
        percent(after.gross),
        percent(MANDATE.grossMax),
      ),
      row(
        "net",
        "Net, beta-adjusted",
        percent(TICKET.betaNetNow),
        percent(after.betaNet),
        `±${percent(MANDATE.netMax)}`,
      ),
      row(
        "days",
        "Days to sell or cover",
        "",
        decimal(after.days),
        decimal(MANDATE.sellDays),
      ),
    ],
    result: verdict(after),
    blocked: over.length > 0,
  };
}

/** The order-ticket lab: each step's control, where it starts and what each position shows. */
export const ticketLab = {
  size: {
    budget: aud(TICKET.riskBudget),
    start: 1,
    stocks: TICKET.stocks.map(({ label, volatility }, i) => {
      const position = sizePositions[i] ?? NaN;
      return {
        label,
        volatility: percent(volatility),
        position: aud(position),
        move: aud(position * volatility),
      };
    }),
  },
  check: {
    sides: SIDES,
    stock: {
      beta: decimal(TICKET.beta),
      volume: millions(TICKET.dailyValue),
    },
    sizes: TICKET.sizes.map(aud),
    startSide: 1,
    startSize: 1,
    /** By side, then by size. */
    tickets: SIDES.map((side) =>
      TICKET.sizes.map((size) => ticketOf(side, size)),
    ),
  },
  hedge: {
    netBefore: percent(TICKET.betaNetNow),
    buy: aud(TICKET.buy),
    index: TICKET.index.toLocaleString("en-US"),
    pointValue: aud(SPI_POINT),
    future: aud(futureValue),
    start: 1,
    betas: hedged.map(({ netAfter, futures, left }, i) => ({
      beta: decimal(TICKET.betas[i] ?? NaN),
      netAfter: percent(netAfter),
      futures: String(futures),
      netLeft: percent(left),
    })),
  },
  exit: {
    order: aud(TICKET.buy),
    start: 0,
    volumes: TICKET.volumes.map((volume, i) => {
      const days = exitDays[i] ?? NaN;
      // The same check as step 2, on the same buy: only the days change with the volume.
      const after = { ...orderAfter("Buy", TICKET.buy), days };
      return {
        volume: millions(volume),
        days: decimal(days),
        limit: decimal(MANDATE.sellDays),
        result: verdict(after),
        blocked: overLimits(after).length > 0,
      };
    }),
  },
};

const [abc, xyz] = DAY.positions;
const [def] = DAY.trades;
if (!abc || !xyz || !def) throw new Error("the worked day has lost a holding");

/** The raw inputs of the evening-close lab. The day itself is the book's `DAY`. */
export const CLOSE = {
  /** The order's share of a day's volume. */
  shares: [0.0025, 0.01, 0.0225, 0.04, 0.09, 0.16],
  /** The broker's shares are the lab's own: it has not booked 600 shares of DEF. */
  holdings: [
    { name: "ABC", ledger: abc.shares, broker: 20_000 },
    { name: "XYZ", ledger: xyz.shares, broker: -10_000 },
    { name: "DEF", ledger: def.shares, broker: 4_400 },
  ],
  peak: 10_400_000,
  values: [104, 103, 102, 101, 100, 99, 98, 97, 96].map((n) => n * 100_000),
  /** The night that the lab's question asks about. */
  asked: 10_050_000,
} as const;

const ACTIONS: Readonly<Record<DrawdownAction, string>> = {
  none: "Nothing",
  flag: "Flag: write down why",
  cut: "Halve every position",
  stop: "Stop: close everything and review",
};

/** What the mandate says of a book worth `value` tonight, after this peak. */
export function mandateOn(peak: number, value: number) {
  const action = ACTIONS[drawdownAction(peak, value)];
  return {
    value: millions(value),
    fall: `${(((peak - value) / peak) * 100).toFixed(1)}%`,
    action,
  };
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const impacts = CLOSE.shares.map((share) => impactBps(VOLATILITY, share));
const pnl = dayPnl(DAY);
const explained = {
  total: pnl.total,
  positions: sum(pnl.position),
  trading: sum(pnl.trading),
  carry: pnl.interest + pnl.borrowFee + pnl.commission,
};
const gap = sum(CLOSE.holdings.map((h) => ledgerGap(h.ledger, h.broker)));
// Only DEF has a gap, so its fill price is the price of the whole of it.
const cash = cashForGap(gap, def.fill);

/** The raw results behind the formatted tables, for the tests and the reasons of the lab. */
export const closeNumbers = {
  impacts,
  left: impacts.map((impact) => EDGE_BPS - impact),
  pnl: explained,
  gap,
  cash,
  actions: CLOSE.values.map((value) => drawdownAction(CLOSE.peak, value)),
};

/** Dollars or basis points with their sign, as the decks sign a gain. */
const plus = (value: number) => (Math.round(value) > 0 ? "+" : "");
const signed = (dollars: number) => `${plus(dollars)}${aud(dollars)}`;
const bps = (value: number) =>
  `${String(Math.round(value)).replace("-", "−")} bps`;
const count = (shares: number) =>
  shares.toLocaleString("en-US").replace("-", "−");

/** A share's price, to the cent. */
const price = (dollars: number) => `A$${dollars.toFixed(2)}`;

/** The reconciliation's table: the three holdings, then the cash. */
function ledgerRows(brokers: readonly number[], cashShort: number) {
  return [
    ...CLOSE.holdings.map(({ name, ledger }, i) => {
      const broker = brokers[i] ?? NaN;
      return {
        holding: name,
        ledger: count(ledger),
        broker: count(broker),
        matches: ledgerGap(ledger, broker) === 0,
      };
    }),
    {
      holding: "Cash",
      ledger: cashShort === 0 ? "Equal" : `${aud(cashShort)} lower`,
      broker: "",
      matches: cashShort === 0,
    },
  ];
}

/** The evening-close lab: what each step shows, and where its control starts. */
export const closeLab = {
  impact: {
    volatility: percent(VOLATILITY),
    edge: bps(EDGE_BPS),
    start: 1,
    orders: CLOSE.shares.map((share, i) => {
      const cost = impacts[i] ?? NaN;
      return {
        share: percent(share),
        impact: bps(cost),
        left: `${plus(EDGE_BPS - cost)}${bps(EDGE_BPS - cost)}`,
      };
    }),
  },
  explain: {
    trade: {
      shares: count(def.shares),
      price: price(def.fill),
      close: price(def.close),
    },
    total: signed(explained.total),
    lines: [
      { label: "Positions", amount: signed(explained.positions) },
      { label: "Trading", amount: signed(explained.trading) },
      { label: "Carry and costs", amount: signed(explained.carry) },
    ],
  },
  reconcile: {
    rows: ledgerRows(
      CLOSE.holdings.map((h) => h.broker),
      cash,
    ),
    rejected: { shares: count(gap), price: price(def.fill), cash: aud(cash) },
    /** The broker has the fill: its records are the ledger's. */
    repaired: ledgerRows(
      CLOSE.holdings.map((h) => h.ledger),
      0,
    ),
  },
  mandate: {
    peak: millions(CLOSE.peak),
    capital: millions(MANDATE.capital),
    levels: {
      flag: percent(MANDATE.flag),
      cut: percent(MANDATE.cut),
      stop: percent(MANDATE.stop),
    },
    start: 0,
    nights: CLOSE.values.map((value) => mandateOn(CLOSE.peak, value)),
    question: mandateOn(CLOSE.peak, CLOSE.asked),
  },
};
