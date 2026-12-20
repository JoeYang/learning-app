/**
 * The charts of the financial analysts course. Every bar starts at a true zero, so its length can
 * be compared. A bar says its amount beside it, and a loss and a gain differ by side as well as by
 * colour. Colours are the tokens of the deck, inline, so they follow the theme. A deck is one
 * document: no `id` and no `<marker>`.
 */

import { HEAD, esc, head, num, stroke, type Pt } from "../course/svg";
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
 * gains right. `total` names the sum, and `show` writes an amount, in millions if left out. No
 * causes, or causes that are all nothing, is a RangeError.
 */
export function causeBars(spec: {
  readonly rows: readonly Cause[];
  readonly total: string;
  readonly show?: (amount: number) => string;
}): string {
  const { show = (amount: number) => usd(amount, { sign: true }) } = spec;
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
    const amount = show(r.amount);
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
    all.map((r) => `${r.label} ${show(r.amount)}`).join("; "),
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
 * Levels as bars from zero, with a dashed line at `mark` to compare them with, such as the plan;
 * without a mark there is no line. `unit` follows each level in the words for a screen reader,
 * and `show` writes a level, as "47%" for a share. No levels, a level below 0, a line at 0 or
 * less, or nothing above 0 to set the scale, is a RangeError.
 */
export function levelBars(spec: {
  readonly rows: readonly Level[];
  readonly mark?: Level;
  readonly unit?: string;
  readonly show?: (value: number) => string;
}): string {
  const { rows, mark, unit = "", show = String } = spec;
  const values = rows.map((r) => r.value);
  const most = Math.max(mark?.value ?? 0, ...values);
  if (
    rows.length === 0 ||
    !(most > 0) ||
    (mark !== undefined && !(mark.value > 0)) ||
    !values.every((v) => Number.isFinite(v) && v >= 0)
  ) {
    throw new RangeError("a chart of levels needs levels, and a line above 0");
  }
  const scale = (WIDTH - 60) / most;
  const line = (mark?.value ?? 0) * scale;
  const first = mark === undefined ? 0 : 18;
  const height = first + rows.length * ROW + 12;
  return drawing(
    height,
    [
      ...rows.map((r) => `${r.label} ${show(r.value)} ${unit}`.trim()),
      ...(mark === undefined ? [] : [mark.label]),
    ].join("; "),
    (mark === undefined
      ? ""
      : `<text x="${num(line)}" y="13" text-anchor="end">${esc(mark.label)}</text>`) +
      rows
        .map((r, i) => {
          const top = first + i * ROW;
          return (
            text(0, top + 15, r.label) +
            bar(0, top + 21, r.value * scale, "var(--blue)") +
            text(Math.max(line, r.value * scale) + 8, top + 36, show(r.value))
          );
        })
        .join("") +
      (mark === undefined
        ? ""
        : `<line x1="${num(line)}" y1="18" x2="${num(line)}" y2="${num(height)}" class="line mark" stroke-dasharray="4 3"/>`),
  );
}

/** The colour of a cell of a calendar: the kind of work. The words say it too. */
export type Tone = "blue" | "amber" | "green";

export interface Cell {
  /** "Day 4", "Week 1". */
  readonly when: string;
  /** The work, in one line or two. */
  readonly what: string;
  readonly tone?: Tone;
}

const GAP = 4;
const CELL = 58;
/** The width of an average letter of the drawings, and of one in the small sans face. */
const LETTER = 7;

/**
 * Days or weeks in rows of `perRow`, each with its work. No cells, or words that do not fit in a
 * cell, is a RangeError.
 */
export function calendar(spec: {
  readonly cells: readonly Cell[];
  readonly perRow: number;
}): string {
  const { cells, perRow } = spec;
  if (cells.length === 0 || !Number.isInteger(perRow) || perRow < 1) {
    throw new RangeError("a calendar needs cells, and 1 or more in a row");
  }
  const width = (WIDTH - GAP * (perRow - 1)) / perRow;
  const draw = ({ when, what, tone }: Cell, i: number) => {
    const lines = what.split("\n");
    if (lines.length > 2 || lines.some((l) => l.length * LETTER > width - 8)) {
      throw new RangeError(`"${what}" does not fit in a cell of the calendar`);
    }
    const x = (i % perRow) * (width + GAP);
    const y = Math.floor(i / perRow) * (CELL + GAP);
    const fill = tone === undefined ? "var(--paper)" : `var(--${tone}-tint)`;
    return (
      `<rect x="${num(x)}" y="${num(y)}" width="${num(width)}" height="${String(CELL)}" rx="2" fill="${fill}" stroke="var(--rule-soft)"/>` +
      `<text x="${num(x + 6)}" y="${num(y + 15)}" class="sans">${esc(when)}</text>` +
      lines.map((l, n) => text(x + 6, y + 33 + n * 17, l)).join("")
    );
  };
  return drawing(
    Math.ceil(cells.length / perRow) * (CELL + GAP) - GAP,
    cells.map((c) => `${c.when} ${c.what.replace("\n", " ")}`).join("; "),
    cells.map(draw).join(""),
  );
}

export interface Box {
  readonly title: string;
  readonly lines: readonly string[];
}

const BETWEEN = 40;

/**
 * Boxes from top to bottom, each joined to the next by an arrow with the words of its link.
 * Fewer than two boxes, or a link too many or too few, is a RangeError.
 */
export function chain(spec: {
  readonly boxes: readonly Box[];
  readonly links: readonly string[];
}): string {
  const { boxes, links } = spec;
  if (boxes.length < 2 || links.length !== boxes.length - 1) {
    throw new RangeError("a chain needs two boxes or more, and a link between");
  }
  const heightOf = (b: Box) => 30 + b.lines.length * 19;
  const tops = boxes.map((_, i) =>
    boxes.slice(0, i).reduce((y, b) => y + heightOf(b) + BETWEEN, 0),
  );
  const middle = 60;
  const body = boxes.map((b, i) => {
    const y = tops[i] ?? 0;
    const bottom = y + heightOf(b);
    const link = links[i];
    const box =
      `<rect x="0.5" y="${num(y + 0.5)}" width="${String(WIDTH - 1)}" height="${num(heightOf(b))}" rx="3" fill="var(--paper-shade)" stroke="var(--rule-soft)"/>` +
      text(12, y + 20, b.title, true) +
      b.lines.map((l, n) => text(12, y + 40 + n * 19, l)).join("");
    if (link === undefined) return box;
    const ends: Pt[] = [
      [middle, bottom + 4],
      [middle, bottom + BETWEEN - 3],
    ];
    const arrow = stroke(ends, 0, HEAD);
    return (
      box +
      (arrow === undefined
        ? ""
        : `<path d="${arrow.line}" class="line"/>` +
          head(arrow.tip, arrow.dir, "var(--ink)")) +
      text(middle + 14, bottom + BETWEEN / 2 + 5, link)
    );
  });
  const words = boxes.flatMap((b, i) => {
    const link = links[i];
    const said = `${b.title}: ${b.lines.join(", ")}`;
    return link === undefined ? [said] : [said, `then ${link}`];
  });
  const last = boxes.at(-1);
  const height = (tops.at(-1) ?? 0) + (last ? heightOf(last) : 0) + 1;
  return drawing(height, words.join("; "), body.join(""));
}
