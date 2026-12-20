/**
 * The charts of the financial analysts course. Every bar starts at a true zero, so its length can
 * be compared. A bar says its amount beside it, and a loss and a gain differ by side as well as by
 * colour. Colours are the tokens of the deck, inline, so they follow the theme. A deck is one
 * document: no `id` and no `<marker>`.
 */

import { esc, num } from "../course/svg";
import { usd } from "./harbour-roast";

const WIDTH = 440;
const ROW = 44;
const BAR = 20;

const drawing = (height: number, label: string, body: string) =>
  `<svg viewBox="0 0 ${String(WIDTH)} ${String(height)}" width="100%" role="img" aria-label="${esc(label)}">${body}</svg>`;

const text = (x: number, y: number, words: string, bold = false) =>
  `<text x="${num(x)}" y="${num(y)}"${bold ? ' font-weight="700"' : ""}>${esc(words)}</text>`;

const bar = (x: number, y: number, width: number, fill: string) =>
  `<rect x="${num(x)}" y="${num(y)}" width="${num(width)}" height="${String(BAR)}" rx="3" fill="${fill}"/>`;

export interface Cause {
  readonly label: string;
  /** In dollars: below 0 for a loss. */
  readonly amount: number;
}

/**
 * The causes of a change, one bar each, then their sum under a line: losses run left of zero and
 * gains right. `total` names the sum. No causes, or causes that are all nothing, is a RangeError.
 */
export function causeBars(spec: {
  readonly rows: readonly Cause[];
  readonly total: string;
}): string {
  const sum = spec.rows.reduce((s, r) => s + r.amount, 0);
  const all = [...spec.rows, { label: spec.total, amount: sum }];
  const most = Math.max(0, ...all.map((r) => Math.abs(r.amount)));
  if (!Number.isFinite(sum) || most === 0) {
    throw new RangeError("a chart of causes needs amounts, and one above 0");
  }
  // The label is above its bar, so the bars have the whole width.
  const side = WIDTH / 2 - 70;
  const zero = WIDTH / 2;
  const row = (r: Cause, i: number) => {
    const last = i === spec.rows.length;
    const top = i * ROW + (last ? 12 : 0);
    const width = (Math.abs(r.amount) / most) * side;
    const x = r.amount < 0 ? zero - width : zero;
    const amount = usd(r.amount, { sign: true });
    return (
      text(0, top + 15, r.label, last) +
      bar(x, top + 21, width, r.amount < 0 ? "var(--amber)" : "var(--blue)") +
      (r.amount < 0
        ? `<text x="${num(x - 6)}" y="${num(top + 36)}" text-anchor="end">${amount}</text>`
        : text(x + width + 6, top + 36, amount))
    );
  };
  const ruler = spec.rows.length * ROW + 4;
  const height = all.length * ROW + 14;
  return drawing(
    height,
    all.map((r) => `${r.label} ${usd(r.amount, { sign: true })}`).join("; "),
    all.map(row).join("") +
      `<line x1="${num(zero)}" y1="16" x2="${num(zero)}" y2="${num(height)}" class="soft zero"/>` +
      `<line x1="0" y1="${num(ruler)}" x2="${String(WIDTH)}" y2="${num(ruler)}" class="soft"/>`,
  );
}

export interface Level {
  readonly label: string;
  readonly value: number;
}

/**
 * Levels as bars from zero, with a dashed line at `mark` to compare them with, such as the plan.
 * `unit` follows each level in the words for a screen reader, and may be empty. No levels, a level
 * below 0 or a line at 0 or less is a RangeError.
 */
export function levelBars(spec: {
  readonly rows: readonly Level[];
  readonly mark: Level;
  readonly unit: string;
}): string {
  const { rows, mark, unit } = spec;
  const values = rows.map((r) => r.value);
  if (
    rows.length === 0 ||
    !(mark.value > 0) ||
    !values.every((v) => Number.isFinite(v) && v >= 0)
  ) {
    throw new RangeError("a chart of levels needs levels, and a line above 0");
  }
  const scale = (WIDTH - 60) / Math.max(mark.value, ...values);
  const line = mark.value * scale;
  const height = rows.length * ROW + 30;
  return drawing(
    height,
    [
      ...rows.map((r) => `${r.label} ${String(r.value)} ${unit}`.trim()),
      mark.label,
    ].join("; "),
    `<text x="${num(line)}" y="13" text-anchor="end">${esc(mark.label)}</text>` +
      rows
        .map((r, i) => {
          const top = 18 + i * ROW;
          return (
            text(0, top + 15, r.label) +
            bar(0, top + 21, r.value * scale, "var(--blue)") +
            text(Math.max(line, r.value * scale) + 8, top + 36, String(r.value))
          );
        })
        .join("") +
      `<line x1="${num(line)}" y1="18" x2="${num(line)}" y2="${num(height)}" class="line mark" stroke-dasharray="4 3"/>`,
  );
}
