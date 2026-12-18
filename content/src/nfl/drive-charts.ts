/**
 * The drive charts of sessions 15 and 16: a strip of the field, to scale, with one row for each
 * snap of a drive. Gains run right and losses left, each row starts where the one before it
 * ended, and a flag moves the ball between two rows without a snap. `driveRows` is the data, the
 * yard where each row starts and ends; `driveChart` draws it. The pieces every NFL diagram shares
 * (`esc`, `num`, `stroke`, `head`) come from `svg.ts`. A deck is one document: no `id`, no
 * `<marker>`, and colours inline.
 */

import { HEAD, esc, head, num, stroke } from "./svg";

/** A snap: the down and the yards to go before it, what the offense did, and the yards it gained. */
export interface Snap {
  readonly down: 1 | 2 | 3 | 4;
  /** The yards to go, or "goal" when the first down is the goal line. */
  readonly toGo: number | "goal";
  readonly play: "run" | "pass";
  /** Yards gained: negative for a loss. */
  readonly gain: number;
  /** A few words at the arrow: "pass, 11". */
  readonly word: string;
}

/** A penalty that moves the ball without a snap: negative moves it toward the offense's own goal. */
export interface Flag {
  readonly penalty: number;
  readonly word: string;
}

export type DriveEvent = Snap | Flag;

/** Yards count from the offense's own goal line: 0, the 50 is 50, the opponent's goal line is 100. */
export interface DriveSpec {
  readonly start: number;
  readonly events: readonly DriveEvent[];
  readonly end?: "touchdown" | "field goal";
  /** Words for the kick of a field goal. */
  readonly endWord?: string;
  /** The yards drawn, in tens; by default the yards the drive covers. */
  readonly from?: number;
  readonly to?: number;
}

/** A row of the chart, with the yard where it starts and the yard where it ends. */
export type Row =
  | { kind: "snap"; n: number; snap: Snap; from: number; to: number }
  | { kind: "flag"; flag: Flag; from: number; to: number }
  | { kind: "kick"; word: string; from: number; to: number };

/** The rows of a drive, in order: each starts where the one before it ended. */
export function driveRows(spec: DriveSpec): Row[] {
  const rows: Row[] = [];
  let spot = spec.start;
  let n = 0;
  const onField = (what: string) => {
    if (!Number.isFinite(spot) || spot < 0 || spot > 100) {
      throw new RangeError(`${what} is off the field, at ${String(spot)}`);
    }
  };
  onField("the start of the drive");
  for (const e of spec.events) {
    const from = spot;
    if ("penalty" in e) {
      if (e.penalty === 0) throw new RangeError("a penalty moves the ball");
      spot += e.penalty;
      rows.push({ kind: "flag", flag: e, from, to: spot });
    } else {
      n += 1;
      spot += e.gain;
      rows.push({ kind: "snap", n, snap: e, from, to: spot });
    }
    onField(n === 0 ? "the penalty" : `snap ${String(n)}`);
  }
  if (n === 0) throw new RangeError("a drive has at least one snap");
  if (spec.end === "touchdown" && spot !== 100) {
    throw new RangeError("a touchdown ends on the goal line");
  }
  if (spec.end === "field goal") {
    if (spot >= 100) throw new RangeError("a field goal is kicked short of it");
    rows.push({
      kind: "kick",
      word: spec.endWord ?? "kick",
      from: spot,
      to: 100,
    });
  }
  return rows;
}

const SANS = "font-family:var(--font-sans)";
const BASE = `${SANS};font-size:12px;fill:var(--ink)`;
const BOLD = `${BASE};font-weight:700`;
const QUIET = `${SANS};font-size:12px;fill:var(--ink-muted)`;
const DASH = ";stroke-dasharray:5 4";
const WIDTH = 360;
/** The plot sits after a column for the number and the down, and stops short of the end words. */
const [X0, X1] = [82, 328];
const HEIGHTS = { snap: 28, flag: 22, kick: 28 } as const;
const [TOP, FOOT, GLYPH] = [24, 22, 6.6];

const yardWords = (y: number) =>
  y < 50
    ? `the offense's own ${num(y)}`
    : y === 50
      ? "the 50"
      : `the opponent's ${num(100 - y)}`;
const ORDINAL = ["", "first", "second", "third", "fourth"];

const text = (
  x: number,
  y: number,
  words: string,
  anchor: "start" | "middle" | "end" = "start",
  style = BASE,
) =>
  `<text x="${num(x)}" y="${num(y)}" text-anchor="${anchor}" style="${style}">${esc(words)}</text>`;

/** The words of a row go beside its arrow, on the side that has room. */
function beside(
  a: number,
  b: number,
  words: string,
): [number, "start" | "end"] {
  const room = words.length * GLYPH + 6;
  const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
  if (hi + room <= WIDTH - 4) return [hi + 6, "start"];
  if (lo - room >= 4) return [lo - 6, "end"];
  throw new RangeError(`the words ${JSON.stringify(words)} are cut off`);
}

/** An arrow along a row: a dot for no yards, a thick stub if too short for a head. */
function arrow(a: number, b: number, y: number, colour: string, dash = "") {
  const length = Math.abs(b - a);
  if (length === 0) {
    return `<circle cx="${num(a)}" cy="${num(y)}" r="4" style="fill:${colour}"/>`;
  }
  const line = `fill:none;stroke:${colour};stroke-width:2;stroke-linecap:round${dash}`;
  if (length < HEAD + 4) {
    return `<path d="M${num(a)} ${num(y)}L${num(b)} ${num(y)}" style="${line};stroke-width:4"/>`;
  }
  const s = stroke(
    [
      [a, y],
      [b, y],
    ],
    0,
    HEAD,
  );
  return s === undefined
    ? ""
    : `<path d="${s.line}" style="${line}"/>${head(s.tip, s.dir, colour)}`;
}

function said(spec: DriveSpec, rows: readonly Row[], span: [number, number]) {
  const parts = rows.map((r) => {
    if (r.kind === "flag") {
      const way = r.flag.penalty < 0 ? "back" : "ahead";
      return `A flag, ${r.flag.word}: the ball moves ${way} ${num(Math.abs(r.flag.penalty))} yards.`;
    }
    if (r.kind === "kick")
      return `A field goal kick from ${yardWords(r.from)}.`;
    const { down, toGo, play, gain, word } = r.snap;
    const goes =
      gain === 0
        ? "no gain"
        : gain > 0
          ? `a gain of ${num(gain)}`
          : `a loss of ${num(-gain)}`;
    return `${String(r.n)}: ${ORDINAL[down] ?? ""} and ${toGo === "goal" ? "goal" : num(toGo)} at ${yardWords(r.from)}, a ${play}, ${goes} (${word}).`;
  });
  return (
    `A drive chart on the yards from ${yardWords(span[0])} to ${yardWords(span[1])}, one row for each snap: gains run right, losses left, and each snap starts where the one before it ended. ` +
    `The drive starts at ${yardWords(spec.start)}. ${parts.join(" ")}${spec.end === "touchdown" ? " The drive ends in a touchdown." : ""}`
  );
}

/** One row: its number and down, its arrow, its words, and the end of the drive if it is the last. */
function drawRow(r: Row, cy: number, x: (yard: number) => number, tag: string) {
  const [a, b] = [x(r.from), x(r.to)];
  const [words, colour, dash] =
    r.kind === "snap"
      ? [r.snap.word, r.snap.play === "run" ? "var(--ink)" : "var(--blue)", ""]
      : r.kind === "flag"
        ? [r.flag.word, "var(--red)", DASH]
        : [r.word, "var(--ink)", DASH];
  const left =
    r.kind === "snap"
      ? `<circle cx="12" cy="${num(cy)}" r="8" style="fill:var(--ink)"/>` +
        text(
          12,
          cy + 4,
          String(r.n),
          "middle",
          `${BOLD};font-size:11px;fill:var(--paper)`,
        ) +
        text(
          24,
          cy + 4,
          `${["", "1st", "2nd", "3rd", "4th"][r.snap.down] ?? ""} & ${r.snap.toGo === "goal" ? "goal" : num(r.snap.toGo)}`,
          "start",
          `${BASE};font-size:11px`,
        )
      : text(
          22,
          cy + 4,
          r.kind,
          "start",
          r.kind === "flag"
            ? `${BOLD};fill:var(--red);font-size:11px`
            : `${BASE};font-size:11px`,
        );
  const [wx, anchor] = beside(a, b, words);
  const which = r.kind === "snap" ? `snap" data-n="${String(r.n)}` : r.kind;
  return (
    `<g data-row="${which}" data-x1="${num(a)}" data-x2="${num(b)}">${left}${arrow(a, b, cy, colour, dash)}` +
    text(wx, cy + 4, words, anchor) +
    (tag === "" ? "" : text(345, cy + 4, tag, "middle", BOLD)) +
    "</g>"
  );
}

/** The chart of a drive: yard lines and numbers, the red zone, and one row for each event. */
export function driveChart(spec: DriveSpec): string {
  const rows = driveRows(spec);
  const spots = rows.flatMap((r) => [r.from, r.to]);
  const [low, high] = [Math.min(...spots), Math.max(...spots)];
  let from = spec.from ?? Math.floor(low / 10) * 10;
  let to =
    spec.to ?? (spec.end === undefined ? Math.ceil(high / 10) * 10 : 100);
  if (spec.from === undefined && to - from < 20) from = Math.max(0, to - 20);
  if (spec.to === undefined && to - from < 20) to = Math.min(100, from + 20);
  if (
    low < from ||
    high > to ||
    to - from < 20 ||
    (spec.end !== undefined && to !== 100)
  ) {
    throw new RangeError(
      `the drive does not fit the yards ${String(from)} to ${String(to)}`,
    );
  }
  const x = (yard: number) => X0 + ((yard - from) / (to - from)) * (X1 - X0);
  const body = rows.reduce((sum, r) => sum + HEIGHTS[r.kind], 0);
  const [top, bottom, height] = [TOP, TOP + body, TOP + body + FOOT];
  const tens = Array.from(
    { length: (to - from) / 10 + 1 },
    (_, i) => from + i * 10,
  ).filter((y) => y % 10 === 0);
  const lines = tens.map((y) => {
    const goal = y === 0 || y === 100;
    return (
      `<line data-yard="${num(y)}" x1="${num(x(y))}" y1="${num(top)}" x2="${num(x(y))}" y2="${num(bottom)}" style="stroke:${goal ? "var(--ink)" : "var(--rule-soft)"};stroke-width:${goal ? "2" : "1"}"/>` +
      (goal
        ? ""
        : text(x(y), top - 6, num(Math.min(y, 100 - y)), "middle", QUIET))
    );
  });
  const [red0, red1] = [x(Math.max(from, 80)), x(to)];
  const red = to - Math.max(from, 80) >= 5;
  const tops = rows.reduce<number[]>(
    (ys, r) => [...ys, (ys.at(-1) ?? top) + HEIGHTS[r.kind]],
    [],
  );
  const centres = rows.map((r, i) => (tops[i] ?? 0) - HEIGHTS[r.kind] / 2);
  const last = rows.findLast((r) => r.kind === "snap");
  const marks = rows.map((r, i) =>
    drawRow(
      r,
      centres[i] ?? 0,
      x,
      r.kind === "kick"
        ? "FG"
        : spec.end === "touchdown" && r === last
          ? "TD"
          : "",
    ),
  );
  const links = rows
    .slice(1)
    .map(
      (r, i) =>
        `<line data-link="${String(i + 1)}" x1="${num(x(r.from))}" y1="${num((centres[i] ?? 0) + 5)}" x2="${num(x(r.from))}" y2="${num((centres[i + 1] ?? 0) - 5)}" style="stroke:var(--ink-muted);stroke-dasharray:1 3"/>`,
    );
  return (
    `<svg viewBox="0 0 ${num(WIDTH)} ${num(height)}" width="${num(WIDTH)}" role="img" aria-label="${esc(said(spec, rows, [from, to]))}">` +
    `<rect width="${num(WIDTH)}" height="${num(height)}" style="fill:var(--paper-shade);stroke:var(--rule-soft)"/>` +
    `<rect x="${num(X0)}" y="${num(top)}" width="${num(X1 - X0)}" height="${num(body)}" style="fill:var(--paper)"/>` +
    (red
      ? `<rect data-zone="red" x="${num(red0)}" y="${num(top)}" width="${num(red1 - red0)}" height="${num(body)}" style="fill:var(--red-tint)"/>`
      : "") +
    lines.join("") +
    links.join("") +
    marks.join("") +
    (red && red1 - red0 >= 54
      ? text((red0 + red1) / 2, bottom + 15, "red zone", "middle", QUIET)
      : "") +
    "</svg>"
  );
}
