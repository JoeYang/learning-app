/**
 * The diagrams of the NFL course, as inline SVG made from data, so a picture cannot disagree with
 * its words: the offense comes from a personnel code, the defense from its name, and the
 * `aria-label` from the same data. Offense is circles (the center a square), defenders are X marks.
 * Arrows are paths with a small triangle for a head: dashed for motion before the snap, solid for a
 * player's path. A deck is one document: no `id`, no `<marker>`, and sizes and colours inline,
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

type Pt = readonly [number, number];

/** A path that starts at a player, in view box points, drawn from the edge of his marker. */
export interface Arrow {
  /** The index in `players` of the player it starts at. */
  readonly player: number;
  /** The first point is the player's spot, the last is the tip of the head. */
  readonly points: readonly Pt[];
  readonly motion: boolean;
}

/** An arrow, as a drawing asks for it. */
export interface ArrowSpec {
  /** The label or role of its player: "slot", "RB", "CB". */
  readonly who: string;
  readonly side?: Player["side"];
  /** The x of the one wanted, when the label is on both sides of the field. */
  readonly near?: number;
  /** Where it goes after the player, as [x, down the page from the line of scrimmage]. */
  readonly via: readonly Pt[];
  /** Motion before the snap is dashed; a path after it is solid. */
  readonly motion?: boolean;
  /** In words, for the `aria-label`. */
  readonly note: string;
}

export interface Scene {
  readonly height: number;
  /** Where the line of scrimmage is, down the view box. */
  readonly losY: number;
  readonly legend: boolean;
  readonly players: readonly Player[];
  readonly arrows?: readonly Arrow[];
}

export interface FieldSpec {
  /** A personnel code such as "21". */
  readonly offense: string;
  readonly defense?: Defense;
  /** The last back or tight end is split out wide, and is still what he is. */
  readonly out?: "RB" | "TE" | undefined;
  readonly legend?: boolean;
  readonly arrows?: readonly ArrowSpec[];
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

/** Room for a head, and for its start, at the two ends of an arrow. */
const HEAD = 9;
const GAP = MARKER / 2 + 3;
const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function resolveArrow(
  spec: ArrowSpec,
  players: readonly Player[],
  losY: number,
): Arrow {
  const side = spec.side ?? "offense";
  const matches = players
    .map((p, player) => ({ p, player }))
    .filter(({ p }) => p.side === side && [p.label, p.role].includes(spec.who));
  const near = spec.near;
  const chosen =
    near === undefined
      ? matches.at(0)
      : matches.toSorted(
          (a, b) => Math.abs(a.p.x - near) - Math.abs(b.p.x - near),
        )[0];
  if (chosen === undefined) {
    throw new RangeError(`no ${side} player ${JSON.stringify(spec.who)}`);
  }
  const from: Pt = [chosen.p.x, losY + chosen.p.dy];
  const points = [from, ...spec.via.map(([x, dy]): Pt => [x, losY + dy])];
  const lengths = points.slice(1).map((b, i) => dist(points[i] ?? b, b));
  if ((lengths.at(0) ?? 0) < GAP + HEAD || (lengths.at(-1) ?? 0) < 2 * HEAD) {
    throw new RangeError(`the arrow of ${spec.who} is too short to draw`);
  }
  return { player: chosen.player, points, motion: spec.motion ?? false };
}

const below = (p: Player) => p.side === "offense" && p.label.length > 2;

export function scene(spec: FieldSpec): Scene {
  const players = [
    ...offenseFormation(spec.offense, spec),
    ...(spec.defense === undefined ? [] : defenseFormation(spec.defense)),
  ];
  const legend = spec.legend ?? false;
  const losY = spec.defense === undefined ? 22 : 98;
  const arrows = (spec.arrows ?? []).map((a) => resolveArrow(a, players, losY));
  const low = Math.max(
    ...players.map((p) => p.dy + MARKER / 2 + (below(p) ? 14 : 0)),
    ...arrows.flatMap((a) => a.points.map(([, y]) => y - losY + HEAD / 2)),
  );
  return {
    height: losY + low + 6 + (legend ? 24 : 0),
    losY,
    legend,
    players,
    arrows,
  };
}

const SANS = "font-family:var(--font-sans);font-weight:700";
const num = (n: number) => String(Math.round(n * 10) / 10);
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

const pt = ([x, y]: Pt) => `${num(x)} ${num(y)}`;
const toward = (a: Pt, b: Pt): Pt => {
  const d = dist(a, b);
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
};

/**
 * The path bends smoothly through its points, and ends in a head drawn as a small triangle:
 * a deck is one document, so there is no `<marker>` to point at.
 */
function drawArrow(a: Arrow): string {
  const [from, second] = a.points;
  const tip = a.points.at(-1);
  const prev = a.points.at(-2);
  if (!from || !second || !tip || !prev) return "";
  const [sx, sy] = toward(from, second);
  const start: Pt = [from[0] + sx * GAP, from[1] + sy * GAP];
  const [dx, dy] = toward(prev, tip);
  const base: Pt = [tip[0] - dx * HEAD, tip[1] - dy * HEAD];
  const bends = a.points.slice(1, -1).map((p, i) => {
    const next = a.points[i + 2] ?? tip;
    return `Q${pt(p)} ${pt([(p[0] + next[0]) / 2, (p[1] + next[1]) / 2])}`;
  });
  const wing = (k: number): Pt => [
    base[0] - dy * 4.5 * k,
    base[1] + dx * 4.5 * k,
  ];
  const colour = a.motion ? "var(--blue)" : "var(--ink)";
  const dash = a.motion ? ";stroke-dasharray:5 4" : "";
  return (
    `<g data-arrow="${a.motion ? "motion" : "route"}">` +
    `<path d="M${pt(start)}${bends.join("")}L${pt(base)}" style="fill:none;stroke:${colour};stroke-width:2;stroke-linecap:round${dash}"/>` +
    `<path d="M${pt(tip)}L${pt(wing(1))}L${pt(wing(-1))}Z" style="fill:${colour};stroke:${colour};stroke-width:1;stroke-linejoin:round"/></g>`
  );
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
    (s.arrows ?? []).map(drawArrow).join("") +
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
  const arrows =
    spec.arrows === undefined || spec.arrows.length === 0
      ? ""
      : ` Dashed arrows are motion before the snap; solid arrows are a path.${spec.arrows.map((a) => ` ${a.note.replace(/^./, (c) => c.toUpperCase())}.`).join("")}`;
  return `Offense in ${spec.offense} personnel: ${describePersonnel(spec.offense)}${wide}.${spec.defense === undefined ? "" : against} Circles are offensive players, the square is the center, X marks are defenders.${arrows}`;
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
