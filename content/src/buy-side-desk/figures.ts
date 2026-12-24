/**
 * The drawings of the course, sized for a phone: one blue for the data, labels in the text
 * colour and on the marks, no legend. Every number comes from the book. A deck is one document,
 * so no drawing has an `id` or a `<marker>`, and styles are inline to win over those of the deck.
 */

import { esc, num } from "../course/svg";
import {
  arbitrageTrade,
  type ArbitrageCase,
  aud,
  impactBps,
  shortfall,
  type Order,
} from "./book";

const WIDTH = 340;
const BLUE = "var(--blue)";

const text = (
  x: number,
  y: number,
  words: string,
  anchor: "start" | "middle" | "end" = "start",
  size = 13,
) =>
  `<text x="${num(x)}" y="${num(y)}" text-anchor="${anchor}" style="font-family:var(--font-sans);font-size:${String(size)}px;fill:var(--ink)">${esc(words)}</text>`;

const line = (x1: number, y1: number, x2: number, y2: number) =>
  `<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}" style="stroke:var(--rule-soft);stroke-width:1"/>`;

const drawing = (height: number, title: string, body: string) =>
  `<svg viewBox="0 0 ${String(WIDTH)} ${String(height)}" width="${String(WIDTH)}" role="img"><title>${esc(title)}</title>${body}</svg>`;

/** The share of a day's volume and the impact at the ends of the axes of the curve. */
const [MOST_SHARE, MOST_BPS] = [0.25, 100];
const [LEFT, RIGHT, TOP, BOTTOM] = [34, 326, 34, 214];

/**
 * The square-root rule for one volatility: the curve up to 25% of a day's volume, and a labelled
 * point for each share asked. A share off the axis, or an impact above it, is a RangeError.
 */
export function impactCurve(
  dailyVolatility: number,
  shares: readonly number[],
): string {
  const bps = (share: number) => impactBps(dailyVolatility, share);
  if (
    shares.length === 0 ||
    !shares.every((s) => s > 0 && s <= MOST_SHARE && bps(s) <= MOST_BPS + 1e-9)
  ) {
    throw new RangeError(
      `the curve has points above 0 and up to 25% of volume and 100 bps, not ${shares.join(", ")}`,
    );
  }
  const x = (share: number) => LEFT + (share / MOST_SHARE) * (RIGHT - LEFT);
  const y = (value: number) => BOTTOM - (value / MOST_BPS) * (BOTTOM - TOP);
  const curve = Array.from({ length: 101 }, (_, i) => {
    // More points near zero, where the curve is steep.
    const share = MOST_SHARE * (i / 100) ** 2;
    return `${i === 0 ? "M" : "L"}${num(x(share))} ${num(y(bps(share)))}`;
  }).join("");
  const points = shares.map((share) => {
    const [px, py] = [x(share), y(bps(share))];
    const words = `${num(share * 100)}%: ${num(Math.round(bps(share)))} bps`;
    // Below and right of its point, where the curve is not; the last one goes above and left.
    return (
      `<circle cx="${num(px)}" cy="${num(py)}" r="4" style="fill:${BLUE}"/>` +
      (px > WIDTH - 110
        ? text(px - 6, py - 9, words, "end")
        : text(px + 8, py + 13, words))
    );
  });
  const axes =
    [0, 50, 100]
      .map(
        (v) =>
          line(LEFT, y(v), RIGHT, y(v)) +
          text(LEFT - 5, y(v) + 4, String(v), "end", 12),
      )
      .join("") +
    [0, 0.1, 0.25]
      .map((s) => text(x(s), BOTTOM + 17, `${num(s * 100)}%`, "middle", 12))
      .join("");
  return drawing(
    BOTTOM + 40,
    `Square-root rule, ${num(dailyVolatility * 100)}% daily volatility`,
    axes +
      `<path d="${curve}" style="fill:none;stroke:${BLUE};stroke-width:2.5"/>` +
      points.join("") +
      text(0, 14, "Impact, bps") +
      text(RIGHT, BOTTOM + 35, "Order, share of a day's volume", "end"),
  );
}

const [FROM, SPAN, ROW, BAR] = [4, 332, 42, 14];

/**
 * Where the paper gain went: a bar for the paper gain, a step down for each of the four parts,
 * and a bar for the real gain. It draws an order whose parts are all costs that leave a gain; any
 * other order is a RangeError.
 */
export function paperGainSteps(order: Order): string {
  const s = shortfall(order);
  const losses = [
    ["Delay", s.delay.dollars],
    ["Impact", s.impact.dollars],
    ["Not filled", s.opportunity.dollars],
    ["Commission", s.commission.dollars],
  ] as const;
  if (!(s.paper > 0 && s.real > 0 && losses.every(([, d]) => d >= 0))) {
    throw new RangeError("the steps need gains, and four parts that are costs");
  }
  const scale = SPAN / s.paper;
  let left = s.paper;
  const steps = losses.map(([name, dollars]) => {
    left -= dollars;
    return { name, words: aud(-dollars), from: left, size: dollars };
  });
  const rows = [
    { name: "Paper gain", words: aud(s.paper), from: 0, size: s.paper },
    ...steps,
    { name: "Real gain", words: aud(s.real), from: 0, size: s.real },
  ];
  const marks = rows.map((r, i) => {
    const top = i * ROW;
    const key = r.name.replaceAll(" ", "");
    return (
      text(FROM, top + 16, `${r.name} ${r.words}`, "start", 14) +
      `<rect data-bar="${key}" x="${num(FROM + r.from * scale)}" y="${num(top + 22)}" width="${num(r.size * scale)}" height="${String(BAR)}" style="fill:${BLUE};fill-opacity:${r.from === 0 ? "1" : "0.55"}"/>`
    );
  });
  return drawing(
    rows.length * ROW,
    "Where the paper gain went",
    marks.join(""),
  );
}

// Session 2

/** One step of the daily loop: its name, who owns it, what it asks and a number to watch. */
export interface LoopStep {
  readonly name: string;
  readonly owner: string;
  readonly question?: string;
  readonly watch?: string;
}

/** The nine steps that a desk repeats every day, in order. */
export const LOOP = [
  {
    name: "Idea",
    owner: "Analyst, PM",
    question: "Why should this make money?",
    watch: "Expected return, hit rate",
  },
  {
    name: "Size",
    owner: "PM",
    question: "How much?",
    watch: "Risk per position",
  },
  {
    name: "Pre-trade check",
    owner: "Risk, compliance",
    question: "Is it allowed?",
    watch: "Limit usage",
  },
  {
    name: "Execute",
    owner: "Trader",
    question: "What did getting in cost?",
    watch: "Implementation shortfall",
  },
  {
    name: "Book",
    owner: "Operations",
    question: "What do we own?",
    watch: "Positions, cash, P&L",
  },
  {
    name: "Reconcile",
    owner: "Operations",
    question: "Do records agree?",
    watch: "Breaks, fails",
  },
  {
    name: "Performance",
    owner: "PM, investors",
    question: "Good for the risk?",
    watch: "Sharpe ratio, drawdown",
  },
  {
    name: "Risk",
    owner: "Risk manager",
    question: "What can we lose?",
    watch: "Exposure, VaR, stress",
  },
  {
    name: "Review",
    owner: "Everyone",
    question: "Money from where?",
    watch: "Attribution",
  },
] as const satisfies readonly LoopStep[];

/** The pitch of the boxes of the loop, their height, their right edge and the way back. */
const [PITCH, BOX, EDGE, BACK] = [36, 26, 304, 328];

const head = (tip: string) =>
  `<path d="${tip}" style="fill:var(--ink);stroke:none"/>`;

/**
 * The loop for a phone: the steps as boxes from the top down, each with its number, name and
 * owner, an arrow from each to the next, and one from the last back to the first. Fewer than two
 * steps, or a step without a name or an owner, is a RangeError.
 */
export function loopDrawing(steps: readonly LoopStep[] = LOOP): string {
  if (
    steps.length < 2 ||
    !steps.every((s) => s.name.trim() !== "" && s.owner.trim() !== "")
  ) {
    throw new RangeError("a loop needs two steps, each with a name and owner");
  }
  const boxes = steps.map((s, i) => {
    const top = 1 + i * PITCH;
    const down =
      i === steps.length - 1
        ? ""
        : line(30, top + BOX, 30, top + PITCH) +
          head(`M26 ${num(top + PITCH - 5)}h8l-4 5z`);
    return (
      `<rect x="2" y="${num(top)}" width="${String(EDGE - 2)}" height="${String(BOX)}" rx="4" style="fill:none;stroke:${BLUE};stroke-width:1.5"/>` +
      text(10, top + 18, `${String(i + 1)} ${s.name}`, "start", 14) +
      text(EDGE - 8, top + 18, s.owner, "end", 12) +
      down
    );
  });
  const first = 1 + BOX / 2;
  const last = first + (steps.length - 1) * PITCH;
  const back =
    `<path data-back="" d="M${String(EDGE)} ${num(last)}H${String(BACK)}V${num(first)}H${String(EDGE + 6)}" style="fill:none;stroke:var(--ink);stroke-width:1.5"/>` +
    head(`M${String(EDGE)} ${num(first)}l8 -4v8z`);
  return drawing(
    (steps.length - 1) * PITCH + BOX + 2,
    "The daily loop",
    boxes.join("") + back,
  );
}

// Session 4
import {
  MANDATE,
  REVIEW_MONTH,
  breakEvenHitRate,
  portfolioVolatility,
  reviewAttribution,
  type ReviewMonth,
  volatilityFloor,
} from "./book";

/** The ends of the axes: the average win over the average loss, and the hit rate. */
const [LOW_RATIO, HIGH_RATIO, LOW_HIT, HIGH_HIT] = [0.5, 4, 0.2, 0.8];
const [EDGE_LEFT, EDGE_RIGHT, EDGE_TOP, EDGE_BOTTOM] = [38, 326, 34, 254];

/**
 * The break-even hit rate for each ratio of the average win to the average loss, with the two
 * sides of the line named and one case as a point. A case off the axes is a RangeError.
 */
export function breakEvenLine({
  winToLoss,
  hitRate,
}: {
  readonly winToLoss: number;
  readonly hitRate: number;
}): string {
  if (
    !(winToLoss >= LOW_RATIO && winToLoss <= HIGH_RATIO) ||
    !(hitRate >= LOW_HIT && hitRate <= HIGH_HIT)
  ) {
    throw new RangeError(
      `the axes do not reach a ratio of ${String(winToLoss)} at a hit rate of ${String(hitRate)}`,
    );
  }
  const x = (ratio: number) =>
    EDGE_LEFT +
    ((ratio - LOW_RATIO) / (HIGH_RATIO - LOW_RATIO)) * (EDGE_RIGHT - EDGE_LEFT);
  const y = (hit: number) =>
    EDGE_BOTTOM -
    ((hit - LOW_HIT) / (HIGH_HIT - LOW_HIT)) * (EDGE_BOTTOM - EDGE_TOP);
  const curve = Array.from({ length: 71 }, (_, i) => {
    const ratio = LOW_RATIO + (HIGH_RATIO - LOW_RATIO) * (i / 70);
    return `${i === 0 ? "M" : "L"}${num(x(ratio))} ${num(y(breakEvenHitRate(ratio, 1)))}`;
  }).join("");
  const axes =
    [0.2, 0.4, 0.6, 0.8]
      .map(
        (h) =>
          line(EDGE_LEFT, y(h), EDGE_RIGHT, y(h)) +
          text(EDGE_LEFT - 5, y(h) + 4, `${num(h * 100)}%`, "end", 12),
      )
      .join("") +
    [0.5, 1, 2, 3, 4]
      .map((r) => text(x(r), EDGE_BOTTOM + 17, num(r), "middle", 12))
      .join("");
  const [px, py] = [x(winToLoss), y(hitRate)];
  return drawing(
    EDGE_BOTTOM + 40,
    "The break-even hit rate",
    axes +
      `<path d="${curve}" style="fill:none;stroke:${BLUE};stroke-width:2.5"/>` +
      `<circle cx="${num(px)}" cy="${num(py)}" r="4" style="fill:${BLUE}"/>` +
      text(px + 8, py + 4, `This case: ${num(Math.round(hitRate * 100))}%`) +
      text(EDGE_LEFT + 6, y(0.77), "Often right, small wins") +
      text(EDGE_RIGHT, y(0.31), "Rarely right, big wins", "end") +
      text(EDGE_RIGHT, y(0.66), "Makes money", "end", 14) +
      text(EDGE_LEFT + 6, y(0.24), "Loses money", "start", 14) +
      text(0, 14, "Hit rate") +
      text(EDGE_RIGHT, EDGE_BOTTOM + 35, "Average win ÷ average loss", "end"),
  );
}

// Session 5

/** The drawing of the guide: each position at 30% volatility, up to 60 of them. */
const [SINGLE, TOGETHER, MOST_NAMES, MOST_VOL] = [30, 0.3, 60, 30];
const [VOL_LEFT, VOL_RIGHT, VOL_TOP, VOL_BOTTOM] = [30, 326, 34, 254];

/**
 * The correlation floor: portfolio volatility against the number of equal positions, at a
 * correlation of 0.3 and of 0, with the floor of the first as a dashed line.
 */
export function correlationFloor(): string {
  const x = (n: number) =>
    VOL_LEFT + ((n - 1) / (MOST_NAMES - 1)) * (VOL_RIGHT - VOL_LEFT);
  const y = (vol: number) =>
    VOL_BOTTOM - (vol / MOST_VOL) * (VOL_BOTTOM - VOL_TOP);
  const curve = (name: string, correlation: number, style: string) => {
    const path = Array.from({ length: MOST_NAMES }, (_, i) => {
      const vol = portfolioVolatility(SINGLE, i + 1, correlation);
      return `${i === 0 ? "M" : "L"}${num(x(i + 1))} ${num(y(vol))}`;
    }).join("");
    return `<path data-curve="${name}" d="${path}" style="fill:none;stroke:${BLUE};${style}"/>`;
  };
  const floor = volatilityFloor(SINGLE, TOGETHER);
  const axes =
    [0, 5, 10, 15, 20, 25, 30]
      .map(
        (v) =>
          line(VOL_LEFT, y(v), VOL_RIGHT, y(v)) +
          text(VOL_LEFT - 5, y(v) + 4, String(v), "end", 12),
      )
      .join("") +
    [10, 20, 30, 40, 50, 60]
      .map((n) => text(x(n), VOL_BOTTOM + 17, String(n), "middle", 12))
      .join("");
  return drawing(
    VOL_BOTTOM + 58,
    "The correlation floor",
    axes +
      `<line data-floor="" x1="${num(VOL_LEFT)}" y1="${num(y(floor))}" x2="${num(VOL_RIGHT)}" y2="${num(y(floor))}" style="stroke:var(--ink);stroke-width:1.5;stroke-dasharray:5 4"/>` +
      curve("together", TOGETHER, "stroke-width:2.5") +
      curve("apart", 0, "stroke-width:2.5;stroke-opacity:0.55") +
      text(VOL_RIGHT, y(21.6), `correlation ${num(TOGETHER)}`, "end") +
      text(
        VOL_RIGHT,
        y(12.3),
        `floor: ${num(SINGLE)}% × √${num(TOGETHER)} = ${num(floor)}%`,
        "end",
      ) +
      text(VOL_RIGHT, y(1.3), "correlation 0", "end") +
      text(0, 14, "Portfolio volatility, %") +
      text(VOL_RIGHT, VOL_BOTTOM + 36, "Number of equal positions,", "end") +
      text(
        VOL_RIGHT,
        VOL_BOTTOM + 53,
        `each with ${num(SINGLE)}% volatility`,
        "end",
      ),
  );
}

// Session 10
import { SERIES, dailyReturns, drawdowns } from "./series";

/** The ends of the axes: the days, the value of 100, and the drawdown in percent. */
const PERFORMANCE_DAYS = 504;
const [LOW_VALUE, HIGH_VALUE, DEEPEST] = [99, 112.5, -7];
const [PERF_LEFT, PERF_RIGHT] = [40, 326];
const [VALUE_TOP, VALUE_BOTTOM, FALL_TOP, FALL_BOTTOM] = [34, 224, 270, 374];

const signed = (value: number) =>
  `${value < 0 ? "−" : ""}${Math.abs(value).toFixed(1)}`;

/**
 * The value of the simulated fund above its drawdown, with the deepest fall marked at its peak,
 * trough and new high, and the line where the mandate halves the capital. A series with no fall,
 * one that never gets back, or one off the axes is a RangeError.
 */
export function performanceChart(values: readonly number[] = SERIES): string {
  const falls = drawdowns(values).map((f) => f * 100);
  const trough = falls.indexOf(Math.min(...falls));
  if (!((falls[trough] ?? 0) < 0)) {
    throw new RangeError("the series has no fall to mark");
  }
  const top = Math.max(100, ...values.slice(0, trough + 1));
  const peak = values.indexOf(top);
  const newHigh = values.findIndex((v, i) => i > trough && v >= top);
  if (peak === -1 || newHigh === -1) {
    throw new RangeError("the series needs a peak and a new high after it");
  }
  if (
    values.length > PERFORMANCE_DAYS ||
    values.some((v) => v < LOW_VALUE || v > HIGH_VALUE) ||
    (falls[trough] ?? 0) < DEEPEST
  ) {
    throw new RangeError("the series does not fit the axes");
  }
  const x = (day: number) =>
    PERF_LEFT + (day / PERFORMANCE_DAYS) * (PERF_RIGHT - PERF_LEFT);
  const y = (value: number) =>
    VALUE_BOTTOM -
    ((value - LOW_VALUE) / (HIGH_VALUE - LOW_VALUE)) *
      (VALUE_BOTTOM - VALUE_TOP);
  const fallY = (fall: number) =>
    FALL_TOP + (fall / DEEPEST) * (FALL_BOTTOM - FALL_TOP);
  const curve = (
    name: string,
    series: readonly number[],
    at: (v: number) => number,
  ) =>
    `<path data-curve="${name}" d="M${series
      .map((v, i) => `${num(x(i + 1))} ${num(at(v))}`)
      .join(
        "L",
      )}" style="fill:none;stroke:${BLUE};stroke-width:1.5;stroke-linejoin:round"/>`;
  const axis = (value: number, at: number) =>
    line(PERF_LEFT, at, PERF_RIGHT, at) +
    text(PERF_LEFT - 5, at + 4, signed(value), "end", 12);
  const mark = (
    name: string,
    index: number,
    dx: number,
    dy: number,
    anchor: "start" | "middle" | "end",
  ) => {
    const [px, py] = [x(index + 1), y(values[index] ?? 0)];
    return (
      `<circle data-mark="${name}" cx="${num(px)}" cy="${num(py)}" r="4" style="fill:var(--ink)"/>` +
      text(px + dx, py + dy, name, anchor)
    );
  };
  const limit = fallY(-MANDATE.cut * 100);
  return drawing(
    FALL_BOTTOM + 40,
    "Value and drawdown",
    [100, 102.5, 105, 107.5, 110, 112.5].map((v) => axis(v, y(v))).join("") +
      [0, -2.5, -5].map((v) => axis(v, fallY(v))).join("") +
      [0, 100, 200, 300, 400, 500]
        .map((d) => text(x(d), FALL_BOTTOM + 17, String(d), "middle", 12))
        .join("") +
      curve("value", values, y) +
      curve("drawdown", falls, fallY) +
      `<line data-limit="" x1="${num(PERF_LEFT)}" y1="${num(limit)}" x2="${num(PERF_RIGHT)}" y2="${num(limit)}" style="stroke:var(--ink);stroke-width:1.5;stroke-dasharray:5 4"/>` +
      mark("peak", peak, -4, -8, "end") +
      mark("trough", trough, 6, 16, "start") +
      mark("new high", newHigh, -8, -2, "end") +
      text(0, 14, "Value of 100") +
      text(0, FALL_TOP - 14, "Drawdown, %") +
      text(PERF_RIGHT, limit + 23, "−5% line: capital halved", "end") +
      text(PERF_RIGHT, FALL_BOTTOM + 35, "Trading days", "end"),
  );
}

// Session 11

/** The ends of the axes: the daily return in % of NAV, and the days in one bar's count. */
const [RISK_LOW, RISK_HIGH, RISK_DAYS, RISK_BINS] = [-1.5, 1.5, 50, 40];
const [RISK_LEFT, RISK_RIGHT, RISK_TOP, RISK_BOTTOM] = [30, 326, 72, 254];
/** The two lines of the guide's drawing, in % of NAV. */
const [RISK_VAR, RISK_ES] = [-0.62, -0.87];

/**
 * The daily returns of the simulated book as a histogram, with a line at the 95% VaR and one at
 * the expected shortfall. Returns are shares (0.01 for 1%). A return off the axis, or none at all,
 * is a RangeError.
 */
export function riskReturnHistogram(
  returns: readonly number[] = dailyReturns(),
): string {
  const percents = returns.map((r) => r * 100);
  if (
    percents.length === 0 ||
    !percents.every((r) => r >= RISK_LOW && r < RISK_HIGH)
  ) {
    throw new RangeError(
      "the histogram needs returns from −1.5% to below 1.5%",
    );
  }
  const width = (RISK_HIGH - RISK_LOW) / RISK_BINS;
  const counts = Array.from({ length: RISK_BINS }, () => 0);
  for (const r of percents) {
    const bin = Math.floor((r - RISK_LOW) / width);
    counts[bin] = (counts[bin] ?? 0) + 1;
  }
  if (Math.max(...counts) > RISK_DAYS) {
    throw new RangeError(`a bar cannot pass ${String(RISK_DAYS)} days`);
  }
  const x = (r: number) =>
    RISK_LEFT +
    ((r - RISK_LOW) / (RISK_HIGH - RISK_LOW)) * (RISK_RIGHT - RISK_LEFT);
  const y = (days: number) =>
    RISK_BOTTOM - (days / RISK_DAYS) * (RISK_BOTTOM - RISK_TOP);
  const minus = (value: string) => value.replace("-", "−");
  const axes =
    [0, 10, 20, 30, 40, 50]
      .map(
        (d) =>
          line(RISK_LEFT, y(d), RISK_RIGHT, y(d)) +
          text(RISK_LEFT - 5, y(d) + 4, String(d), "end", 12),
      )
      .join("") +
    [-1.5, -1, -0.5, 0, 0.5, 1, 1.5]
      .map((r) =>
        text(x(r), RISK_BOTTOM + 17, minus(r.toFixed(1)), "middle", 12),
      )
      .join("");
  const bar = (
    data: string,
    [left, right]: readonly [number, number],
    top: number,
    opacity: string,
  ) =>
    `<rect${data} x="${num(left)}" y="${num(top)}" width="${num(right - left)}" height="${num(RISK_BOTTOM - top)}" style="fill:${BLUE};fill-opacity:${opacity}"/>`;
  const cut = x(RISK_VAR);
  const bars = counts
    .map((count, i) => {
      if (count === 0) return "";
      const from = RISK_LOW + i * width;
      const [left, right, top] = [x(from), x(from + width) - 1, y(count)];
      const data = ` data-count="${String(count)}"`;
      if (left >= cut) return bar(data, [left, right], top, "0.55");
      if (right <= cut) return bar(data, [left, right], top, "1");
      // The line runs through this bar: only the part before it is beyond the VaR.
      return (
        bar(data, [left, cut], top, "1") + bar("", [cut, right], top, "0.55")
      );
    })
    .join("");
  const mark = (name: string, at: number, dash: string) =>
    `<line data-line="${name}" x1="${num(x(at))}" y1="22" x2="${num(x(at))}" y2="${num(RISK_BOTTOM)}" style="stroke:var(--ink);stroke-width:1.5;stroke-dasharray:${dash}"/>`;
  return drawing(
    RISK_BOTTOM + 40,
    "Daily returns and the 95% VaR",
    axes +
      bars +
      mark("var", RISK_VAR, "5 4") +
      mark("es", RISK_ES, "2 3") +
      text(x(RISK_VAR) + 4, 34, "95% VaR") +
      text(x(RISK_VAR) + 4, 50, minus(RISK_VAR.toFixed(2)) + "%") +
      text(x(RISK_ES) - 4, 34, "expected", "end") +
      text(x(RISK_ES) - 4, 50, "shortfall", "end") +
      text(x(RISK_ES) - 4, 66, minus(RISK_ES.toFixed(2)) + "%", "end") +
      text(0, 14, "Number of days") +
      text(RISK_RIGHT, RISK_BOTTOM + 35, "Daily return, % of NAV", "end"),
  );
}

// Session 12

/** The top of the axis of the month's result, in thousands, and the edges of the plot. */
const REVIEW_MOST = 100;
const [REVIEW_LEFT, REVIEW_RIGHT, REVIEW_TOP, REVIEW_BOTTOM] = [
  34, 336, 34, 214,
];

/**
 * The month's result as a chart of bars in A$ thousand: the market after the hedge, the long picks,
 * the short picks and the costs, each from where the one before ended, then the total. A month that
 * leaves the axis of 0 to 100 is a RangeError.
 */
export function reviewAttributionChart(
  month: ReviewMonth = REVIEW_MONTH,
): string {
  const a = reviewAttribution(month);
  const changes = [
    { key: "market", words: ["Market", "(hedged)"], size: a.market },
    { key: "long", words: ["Long", "picks"], size: a.longs.selection },
    { key: "short", words: ["Short", "picks"], size: a.shorts.selection },
    { key: "costs", words: ["Costs"], size: -a.costs },
  ];
  const whole = (dollars: number) => Math.round(dollars / 1000);
  const signed = (value: number) =>
    value > 0 ? `+${String(value)}` : String(value).replace("-", "−");
  let level = 0;
  const bars = changes.map((c) => {
    const from = level;
    level += c.size;
    return { ...c, from, to: level, label: signed(whole(c.size)) };
  });
  bars.push({
    key: "total",
    words: ["Total", "P&L"],
    size: a.total,
    from: 0,
    to: a.total,
    label: String(whole(a.total)),
  });
  // The ends are sums of fractions: a cent either side of the axis is on it.
  const off = (v: number) => v < -0.01 || v > REVIEW_MOST * 1000 + 0.01;
  if (bars.some((b) => off(b.from) || off(b.to))) {
    throw new RangeError(
      `the axis runs from 0 to ${String(REVIEW_MOST)} thousand, and the month leaves it`,
    );
  }
  const y = (dollars: number) =>
    REVIEW_BOTTOM -
    (dollars / (REVIEW_MOST * 1000)) * (REVIEW_BOTTOM - REVIEW_TOP);
  const column = (REVIEW_RIGHT - REVIEW_LEFT) / bars.length;
  const axis = [0, 20, 40, 60, 80, 100]
    .map(
      (v) =>
        line(REVIEW_LEFT, y(v * 1000), REVIEW_RIGHT, y(v * 1000)) +
        text(REVIEW_LEFT - 5, y(v * 1000) + 4, String(v), "end", 12),
    )
    .join("");
  const marks = bars.map((b, i) => {
    const middle = REVIEW_LEFT + (i + 0.5) * column;
    const top = y(Math.max(b.from, b.to));
    return (
      `<rect data-bar="${b.key}" x="${num(middle - 19)}" y="${num(top)}" width="38" height="${num(y(Math.min(b.from, b.to)) - top)}" style="fill:${b.key === "costs" ? "var(--red)" : BLUE};fill-opacity:${b.key === "long" || b.key === "short" ? "0.55" : "1"}"/>` +
      text(middle, top - 5, b.label, "middle") +
      b.words
        .map((word, row) =>
          text(middle, REVIEW_BOTTOM + 17 + row * 16, word, "middle"),
        )
        .join("")
    );
  });
  return drawing(
    REVIEW_BOTTOM + 40,
    "The month's result",
    axis + marks.join("") + text(0, 14, "A$ thousand"),
  );
}

// Session 13

const [BASIS_DAYS, BASIS_LOW, BASIS_HIGH] = [60, -5, 25];
const [BASIS_LEFT, BASIS_RIGHT, BASIS_TOP, BASIS_BOTTOM] = [34, 326, 34, 274];

/**
 * Basis to expiry: fair value less the index, drawn straight to 0 at expiry, the band of the
 * costs around it, and today's future. A case that does not fit the axes (60 days at most, -5 to
 * 25 points) is a RangeError.
 */
export function arbitrageBasisChart(c: ArbitrageCase): string {
  const gap = arbitrageTrade(c).fair - c.index;
  const basis = c.future - c.index;
  const fits = (v: number) => v >= BASIS_LOW && v <= BASIS_HIGH;
  if (
    c.days > BASIS_DAYS ||
    ![-c.costs, c.costs, gap - c.costs, gap + c.costs, basis].every(fits)
  ) {
    throw new RangeError(
      `the axis has ${String(BASIS_DAYS)} days and ${String(BASIS_LOW)} to ${String(BASIS_HIGH)} points, not ${String(c.days)} days, a gap of ${num(gap)} and ${num(basis)}`,
    );
  }
  // Time runs left to right: the most days at the left edge, expiry at the right.
  const x = (day: number) =>
    BASIS_RIGHT - (day / BASIS_DAYS) * (BASIS_RIGHT - BASIS_LEFT);
  const y = (points: number) =>
    BASIS_BOTTOM -
    ((points - BASIS_LOW) / (BASIS_HIGH - BASIS_LOW)) *
      (BASIS_BOTTOM - BASIS_TOP);
  const at = (day: number, points: number) =>
    `${num(x(day))},${num(y(points))}`;
  const grid = [-5, 0, 5, 10, 15, 20, 25]
    .map(
      (v) =>
        line(BASIS_LEFT, y(v), BASIS_RIGHT, y(v)) +
        text(BASIS_LEFT - 5, y(v) + 4, String(v).replace("-", "−"), "end", 12),
    )
    .join("");
  const days = [0, 10, 20, 30, 40, 50, 60]
    .map((d) => text(x(d), BASIS_BOTTOM + 17, String(d), "middle", 12))
    .join("");
  const [px, py] = [x(c.days), y(basis)];
  return drawing(
    BASIS_BOTTOM + 40,
    "Futures minus index, by days to expiry",
    `<polygon data-mark="band" points="${at(0, c.costs)} ${at(c.days, gap + c.costs)} ${at(c.days, gap - c.costs)} ${at(0, -c.costs)}" style="fill:${BLUE};fill-opacity:0.15"/>` +
      grid +
      days +
      `<path data-mark="fair" d="M${at(0, 0)}L${at(c.days, gap)}" style="fill:none;stroke:${BLUE};stroke-width:2.5"/>` +
      `<circle data-mark="today" cx="${num(px)}" cy="${num(py)}" r="4" style="fill:${BLUE}"/>` +
      text(px + 10, py - 13, "futures today:") +
      text(px + 10, py + 3, `${num(basis)} points over the index`) +
      text(x(23), y(9), "fair value") +
      text(BASIS_LEFT + 4, y(-1.5), "shaded: cost band,") +
      text(BASIS_LEFT + 4, y(-3.8), "no trade inside it") +
      text(0, 14, "Futures minus index, points") +
      text(BASIS_RIGHT, BASIS_BOTTOM + 35, "Days to expiry", "end"),
  );
}

// Session 14

/** One box of the pieces of the practice desk: its name and the lines that describe it. */
export interface PracticeBox {
  readonly name: string;
  readonly lines: readonly string[];
}

/** The five rows of the guide's drawing, from the top down, with its own words. */
export const PRACTICE_PIECES: readonly (readonly PracticeBox[])[] = [
  [
    { name: "Prices and reference data", lines: [] },
    { name: "Idea cards", lines: [] },
  ],
  [
    { name: "Sizing", lines: ["risk units"] },
    { name: "Pre-trade checks", lines: ["your mandate"] },
    { name: "Order ticket", lines: ["pass, flag, block"] },
  ],
  [
    {
      name: "Paper broker, or your own fill simulator",
      lines: ["plus your cost model"],
    },
  ],
  [
    { name: "Ledger", lines: ["trades, positions, cash"] },
    { name: "Reconcile", lines: ["ledger against", "broker statement"] },
  ],
  [
    { name: "P&L and NAV", lines: ["explained daily"] },
    { name: "Risk report", lines: ["limits, VaR, stress"] },
    { name: "Review", lines: ["weekly, monthly"] },
  ],
];

/** The space between two boxes and between two rows, and the height of one line of text. */
const [PIECE_GAP, PIECE_DROP, PIECE_LINE] = [4, 22, 15];

/**
 * The pieces of the practice desk for a phone: rows of boxes across the width, and one arrow from
 * the middle of each row to the middle of the next. Fewer than two rows, an empty row or a box
 * without a name is a RangeError.
 */
export function practicePiecesDrawing(
  rows: readonly (readonly PracticeBox[])[] = PRACTICE_PIECES,
): string {
  if (rows.length < 2) {
    throw new RangeError("the drawing needs two rows or more");
  }
  if (!rows.every((r) => r.length > 0)) {
    throw new RangeError("every row needs a box");
  }
  if (!rows.flat().every((b) => b.name.trim() !== "")) {
    throw new RangeError("every box needs a name");
  }
  const words = (x: number, y: number, what: string, style: string) =>
    `<text x="${num(x)}" y="${num(y)}" text-anchor="middle" style="font-family:var(--font-sans);${style};fill:var(--ink)">${esc(what)}</text>`;
  const middle = WIDTH / 2;
  let top = 1;
  const marks = rows.map((row, i) => {
    const height =
      12 + PIECE_LINE * (1 + Math.max(...row.map((b) => b.lines.length)));
    const width = (WIDTH - 2 - PIECE_GAP * (row.length - 1)) / row.length;
    const boxes = row.map((box, j) => {
      const left = 1 + j * (width + PIECE_GAP);
      const centre = left + width / 2;
      return (
        `<rect data-row="${String(i)}" x="${num(left)}" y="${num(top)}" width="${num(width)}" height="${num(height)}" rx="4" style="fill:none;stroke:${BLUE};stroke-width:1.5"/>` +
        words(centre, top + 18, box.name, "font-size:12px;font-weight:700") +
        box.lines
          .map((what, k) =>
            words(
              centre,
              top + 18 + PIECE_LINE * (k + 1),
              what,
              "font-size:11.5px",
            ),
          )
          .join("")
      );
    });
    const bottom = top + height;
    const next = bottom + PIECE_DROP;
    const arrow =
      i === rows.length - 1
        ? ""
        : `<line data-arrow="" x1="${num(middle)}" y1="${num(bottom)}" x2="${num(middle)}" y2="${num(next)}" style="stroke:var(--ink);stroke-width:1.5"/>` +
          head(`M${num(middle - 4)} ${num(next - 6)}h8l-4 6z`);
    top = next;
    return boxes.join("") + arrow;
  });
  return drawing(
    top - PIECE_DROP + 1,
    "The pieces of the practice desk",
    marks.join(""),
  );
}
