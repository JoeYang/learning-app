/**
 * What the lab page shows: every figure of `lab-tables.ts` as the words and the figures that the
 * page writes, for every position of its sliders, and the labels of session 5's drivers. The page
 * looks these up and does no formatting of its own, so a figure on it is written as on a slide.
 */
import {
  ACTUAL,
  CAFES_BY_RIVAL,
  HEAD_OFFICE,
  type Part,
} from "./harbour-roast";
import {
  AVERAGE_ORDER,
  CAFE_ORDERS,
  DOWNSIDE_NEAR,
  ORDERS,
  RATE,
  RIVAL,
  cafeAt,
  money,
  movesAt,
  positions,
  rivalAt,
  sheet,
  switches,
} from "./lab-tables";

const DRIVER_LABELS: Readonly<Record<Part["driver"], string>> = {
  cafes: "Two cafés open late",
  orders: "Fewer orders per café",
  price: "Higher prices",
  ingredients: "Ingredients",
};

const years = (y: number) =>
  Number.isFinite(y) ? `${y.toFixed(1)} years` : "never";
const dollars = (amount: number) =>
  `$${Math.round(amount).toLocaleString("en-US")}`;

/** Everything the page shows, as the words and figures it shows them in. */
export const tables = {
  moves: {
    orders: ORDERS,
    averageOrder: AVERAGE_ORDER,
    start: { orders: ACTUAL.ordersPerDay, averageOrder: ACTUAL.averageOrder },
    sales: positions(ORDERS).map((o) =>
      positions(AVERAGE_ORDER).map((a) => money(movesAt(o, a).sales)),
    ),
    profit: positions(ORDERS).map((o) =>
      positions(AVERAGE_ORDER).map((a) => money(movesAt(o, a).profit)),
    ),
  },
  switches: {
    start: money(switches.start),
    steps: switches.steps.map((s) => ({
      driver: s.driver,
      label: DRIVER_LABELS[s.driver],
      amount: money(s.amount),
      after: money(s.after),
    })),
  },
  sheet: {
    orders: Math.round(sheet.orders).toLocaleString("en-US"),
    sales: dollars(sheet.sales),
    cafeCosts: dollars(sheet.cafeCosts),
    headOffice: dollars(HEAD_OFFICE),
    ingredients: {
      right: dollars(sheet.right.ingredients),
      wrong: dollars(sheet.wrong.ingredients),
    },
    profit: {
      right: dollars(sheet.right.profit),
      wrong: dollars(sheet.wrong.profit),
    },
    check: {
      right: `$${sheet.right.perOrder.toFixed(2)}`,
      wrong: `$${sheet.wrong.perOrder.toFixed(2)}`,
    },
  },
  rival: {
    cafes: RIVAL,
    downside: DOWNSIDE_NEAR,
    orders: positions(RIVAL).map((n) => rivalAt(n).orders.toFixed(1)),
    profit: positions(RIVAL).map((n) => money(rivalAt(n).profit)),
  },
  cafe: {
    orders: CAFE_ORDERS,
    rate: RATE,
    start: { orders: CAFES_BY_RIVAL.near.ordersPerDay, rate: 0.1 },
    npv: positions(CAFE_ORDERS).map((o) =>
      positions(RATE).map((r) => money(cafeAt(o, r).npv)),
    ),
    payback: positions(CAFE_ORDERS).map((o) =>
      positions(RATE).map((r) => years(cafeAt(o, r).payback)),
    ),
  },
};
