/**
 * The diagrams of the NFL course, as inline SVG made from data, so a picture cannot disagree with
 * its words: the offense comes from a personnel code, the defense from its name, and the
 * `aria-label` from the same data. Offense is circles (the center a square), defenders are X marks.
 * No arrows yet. A deck is one document: no `id`, no `<marker>`, and sizes and colours inline,
 * because `.slide svg text` sets 15px (`packages/kits/src/deck/deck.css`).
 */

export const WIDTH = 360;
/** The width of a marker: no two players stand closer than this. */
export const MARKER = 22;
/** How far below the line of scrimmage the offensive line stands. */
export const LINE = 13;

export const DEFENSES = ["base", "nickel", "dime"] as const;
export type Defense = (typeof DEFENSES)[number];

export type Personnel = Record<"backs" | "tightEnds" | "receivers", number>;

export interface Player {
  readonly side: "offense" | "defense";
  readonly role: string;
  readonly x: number;
  /** Down the page from the line of scrimmage: negative on the defense's side. */
  readonly dy: number;
  readonly label: string;
}

export interface Scene {
  readonly height: number;
  /** Where the line of scrimmage is, down the view box. */
  readonly losY: number;
  readonly legend: boolean;
  readonly players: readonly Player[];
}

export interface FieldSpec {
  /** A personnel code such as "21". */
  readonly offense: string;
  readonly defense?: Defense;
  /** The last back or tight end is split out wide, and is still what he is. */
  readonly out?: "RB" | "TE" | undefined;
  readonly legend?: boolean;
}

const esc = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const WORDS = ["no", "one", "two", "three", "four", "five"];
const count = (n: number, one: string, many: string) =>
  `${WORDS[n] ?? String(n)} ${n === 1 ? one : many}`;

/** Backs, then tight ends; the receivers are what is left of 5. */
export function parsePersonnel(code: string): Personnel {
  const digits = /^([0-5])([0-5])$/.exec(code);
  const backs = Number(digits?.[1]);
  const tightEnds = Number(digits?.[2]);
  if (digits === null || backs + tightEnds > 5) {
    throw new RangeError(`bad personnel code ${JSON.stringify(code)}`);
  }
  return { backs, tightEnds, receivers: 5 - backs - tightEnds };
}

/** "two backs, one tight end, two receivers" */
export function describePersonnel(code: string): string {
  const p = parsePersonnel(code);
  return [
    count(p.backs, "back", "backs"),
    count(p.tightEnds, "tight end", "tight ends"),
    count(p.receivers, "receiver", "receivers"),
  ].join(", ");
}

const at = (
  side: Player["side"],
  role: string,
  x: number,
  dy: number,
  label = "",
): Player => ({ side, role, x, dy, label });

/**
 * The 11 of an offense for a code, with 2 backs, 3 tight ends and 4 receivers at most. A tight end
 * stands on each end of the line and the receiver beside him a step off it, so none is covered.
 */
export function offenseFormation(
  code: string,
  options: { out?: "RB" | "TE" | undefined } = {},
): Player[] {
  const { backs, tightEnds, receivers } = parsePersonnel(code);
  const out = options.out;
  const have = { RB: backs, TE: tightEnds };
  if (
    backs > 2 ||
    tightEnds > 3 ||
    receivers > 4 ||
    (out && (receivers === 4 || have[out] === 0))
  ) {
    throw new RangeError(
      `the drawings do not take ${code} with ${out ?? "none"} out`,
    );
  }
  const p = (role: string, x: number, dy: number, label?: string) =>
    at("offense", role, x, dy, label);
  const roles = ["FB", "RB"].slice(2 - backs);
  const ends = tightEnds - (out === "TE" ? 1 : 0);
  return [
    ...[132, 156, 204, 228].map((x) => p("OL", x, LINE)),
    p("C", 180, LINE),
    p("QB", 180, 37, "QB"),
    ...(out === "RB" ? roles.slice(0, -1) : roles).map((role, i) =>
      p(role, 180, 63 + 26 * i, role),
    ),
    ...(out ? [p(out, 300, 37, out)] : []),
    ...[252, 108].slice(0, ends).map((x) => p("TE", x, LINE, "TE")),
    ...(ends > 2 ? [p("TE", 276, 37, "TE")] : []),
    ...[
      p("WR", 30, ends > 1 ? 37 : LINE, "X"),
      p("WR", 330, ends > 0 ? 37 : LINE, "Z"),
    ].slice(0, receivers),
    ...[78, 300]
      .slice(0, Math.max(0, receivers - 2))
      .map((x) => p("WR", x, 37, "slot")),
  ];
}

/** The 11 of a defense: 4 linemen, linebackers, corners and safeties. Base has 4 defensive backs, nickel 5, dime 6. */
export function defenseFormation(kind: Defense): Player[] {
  const extra = DEFENSES.indexOf(kind);
  const q = (role: string, x: number, dy: number, label?: string) =>
    at("defense", role, x, dy, label);
  return [
    ...[112, 160, 200, 248].map((x) => q("DL", x, -LINE)),
    ...Array.from({ length: 3 - extra }, (_, i) =>
      q("LB", 180 + (i - (2 - extra) / 2) * 70, -46),
    ),
    ...[30, 330].map((x) => q("CB", x, -30)),
    ...[78, 282]
      .slice(0, extra)
      .map((x, i) => q("NB", x, -30, ["nickel", "dime"][i])),
    ...[120, 240].map((x) => q("S", x, -80)),
  ];
}

const below = (p: Player) => p.side === "offense" && p.label.length > 2;

export function scene(spec: FieldSpec): Scene {
  const players = [
    ...offenseFormation(spec.offense, spec),
    ...(spec.defense === undefined ? [] : defenseFormation(spec.defense)),
  ];
  const legend = spec.legend ?? false;
  const losY = spec.defense === undefined ? 22 : 98;
  const low = Math.max(
    ...players.map((p) => p.dy + MARKER / 2 + (below(p) ? 14 : 0)),
  );
  return { height: losY + low + 6 + (legend ? 24 : 0), losY, legend, players };
}

const SANS = "font-family:var(--font-sans);font-weight:700";
const num = (n: number) => String(n);
const INK = "stroke:var(--ink);stroke-width:1.5";
const SOLID = `fill:var(--paper);${INK}`;
const cross = (x: number, y: number) =>
  `<path d="M${num(x - 6)} ${num(y - 6)}l12 12m0-12l-12 12" style="fill:none;stroke-linecap:round;stroke-width:2.5;stroke:var(--ink)"/>`;
const square = (x: number, y: number) =>
  `<rect x="${num(x - 10)}" y="${num(y - 10)}" width="20" height="20" style="${SOLID}"/>`;
const circle = (x: number, y: number) =>
  `<circle cx="${num(x)}" cy="${num(y)}" r="10" style="${SOLID}"/>`;
const text = (x: number, y: number, words: string, style = SANS) =>
  `<text x="${num(x)}" y="${num(y)}" text-anchor="middle" style="${style};font-size:11px">${words}</text>`;

function drawPlayer(p: Player, losY: number): string {
  const y = losY + p.dy;
  const shape = p.side === "defense" ? cross : p.role === "C" ? square : circle;
  const labelY = p.side === "defense" ? y - 14 : below(p) ? y + 22 : y + 4;
  const label = p.label === "" ? "" : text(p.x, labelY, esc(p.label));
  return `<g data-side="${p.side}" data-role="${esc(p.role)}">${shape(p.x, y)}${label}</g>`;
}

export function renderScene(s: Scene, aria: string): string {
  const quiet = "font-family:var(--font-sans);fill:var(--ink-muted)";
  const key = (x: number, mark: string, words: string) =>
    `${mark}<text x="${num(x + 16)}" y="${num(s.height - 8)}" style="${quiet};font-size:11px">${words}</text>`;
  const y = s.height - 12;
  const legend =
    key(24, circle(24, y), "offense") +
    key(124, square(124, y), "center") +
    (s.players.some((p) => p.side === "defense")
      ? key(214, cross(214, y), "defender")
      : "");
  return (
    `<svg viewBox="0 0 ${num(WIDTH)} ${num(s.height)}" width="${num(WIDTH)}" role="img" aria-label="${esc(aria)}">` +
    `<rect width="${num(WIDTH)}" height="${num(s.height)}" style="fill:var(--paper-shade);stroke:var(--rule-soft)"/>` +
    `<line x1="0" y1="${num(s.losY)}" x2="${num(WIDTH)}" y2="${num(s.losY)}" style="stroke:var(--ink);stroke-width:2"/>` +
    `<text x="6" y="${num(s.losY - 5)}" style="${quiet};font-size:10px">line of scrimmage</text>` +
    s.players.map((p) => drawPlayer(p, s.losY)).join("") +
    (s.legend ? legend : "") +
    "</svg>"
  );
}

export function describeField(spec: FieldSpec): string {
  const out = { RB: "back", TE: "tight end" };
  const wide = spec.out ? `, with a ${out[spec.out]} split out wide` : "";
  const backs = defenseFormation(spec.defense ?? "base").filter((p) =>
    ["CB", "NB", "S"].includes(p.role),
  ).length;
  const against = ` Against it, a ${String(spec.defense)} defense with ${count(backs, "defensive back", "defensive backs")}.`;
  return `Offense in ${spec.offense} personnel: ${describePersonnel(spec.offense)}${wide}.${spec.defense === undefined ? "" : against} Circles are offensive players, the square is the center, X marks are defenders.`;
}

/** An offense, and a defense across the line of scrimmage if there is one. */
export function fieldDiagram(spec: FieldSpec): string {
  return renderScene(scene(spec), describeField(spec));
}

/** One row for each code: five boxes, the backs, then the tight ends, then the receivers. */
export function personnelStrip(codes: readonly string[]): string {
  const tint = { back: "--amber-tint", te: "--blue-tint", wr: "--paper" };
  const name = { back: "back", te: "TE", wr: "WR" };
  type Kind = keyof typeof tint;
  const rows = codes.map((code, row) => {
    const { backs, tightEnds, receivers } = parsePersonnel(code);
    const kinds = [
      ...Array<Kind>(backs).fill("back"),
      ...Array<Kind>(tightEnds).fill("te"),
      ...Array<Kind>(receivers).fill("wr"),
    ];
    const top = 2 + row * 34;
    const gaps = [...new Set([backs, backs + tightEnds])].filter((n) => n > 0);
    const boxes = kinds.map((kind, i) => {
      const x = 56 + i * 54 + gaps.filter((n) => n <= i).length * 8;
      return `<g data-box="${kind}"><rect x="${num(x)}" y="${num(top)}" width="50" height="28" style="fill:var(${tint[kind]});${INK}"/>${text(x + 25, top + 19, name[kind], "font-family:var(--font-sans)")}</g>`;
    });
    return `<text x="2" y="${num(top + 21)}" style="font-size:20px;font-weight:700">${esc(code)}</text>${boxes.join("")}`;
  });
  const said = codes.map((c) => `${c}: ${describePersonnel(c)}`).join(". ");
  const aria = `Personnel groups, five boxes each: backs, then tight ends, then receivers. ${said}.`;
  return `<svg viewBox="0 0 360 ${num(codes.length * 34 + 2)}" width="360" role="img" aria-label="${esc(aria)}">${rows.join("")}</svg>`;
}
