/**
 * The drawings of the course, sized for a phone: one blue for the data, labels in the text
 * colour and on the marks, no legend. Every number comes from the book. A deck is one document,
 * so no drawing has an `id` or a `<marker>`, and styles are inline to win over those of the deck.
 */

import { esc, num } from "../course/svg";
import { aud, impactBps, shortfall, type Order } from "./book";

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
