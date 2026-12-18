/**
 * The diagrams of the NFL course, as inline SVG made from data, so a picture cannot disagree with
 * its words: the offense comes from a personnel code, the defense from its name, and the
 * `aria-label` from the same data. Offense is circles (the center a square), defenders are X marks.
 * A look is named as the coach names it: where the quarterback and the backs stand (under center,
 * shotgun, pistol; I, offset, split) and the receiver set (2x2, 3x1, bunch, stack, empty).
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
  /** The first point is the player's spot, the last is the tip of the head, or the bar of a block. */
  readonly points: readonly Pt[];
  readonly motion: boolean;
  /** A block ends in a bar at its defender, not in a head. */
  readonly end?: "bar";
  /** The index in `players` of the defender a block ends at. */
  readonly target?: number;
  /** A fake, or a step after another: drawn as dots. */
  readonly dotted?: boolean;
  /** A word at the tip: "bang", "fake". */
  readonly label?: string;
}

/** A player named in a drawing: by label or role, as "slot", "RB", "CB". */
export interface PlayerRef {
  readonly who: string;
  readonly side?: Player["side"];
  /** The x of the one wanted, when the label is on both sides of the field. */
  readonly near?: number;
}

/** An arrow, as a drawing asks for it. */
export interface ArrowSpec extends PlayerRef {
  /** Where it goes after the player, as [x, down the page from the line of scrimmage]. */
  readonly via: readonly Pt[];
  /** Motion before the snap is dashed; a path after it is solid. */
  readonly motion?: boolean;
  /** A block: after `via` it ends in a bar just short of this defender. */
  readonly to?: Omit<PlayerRef, "side">;
  /** Dotted: a fake, or a step after another. */
  readonly dotted?: boolean;
  /** A word at the tip. */
  readonly label?: string;
  /** In words, for the `aria-label`. */
  readonly note: string;
}

/** A defender with a ring around him: the one a play is aimed at. */
export interface RingSpec extends Omit<PlayerRef, "side"> {
  readonly note: string;
}

export interface Scene {
  readonly height: number;
  /** Where the line of scrimmage is, down the view box. */
  readonly losY: number;
  readonly legend: boolean;
  readonly players: readonly Player[];
  readonly arrows?: readonly Arrow[];
  readonly zones?: readonly Zone[];
  /** The indexes in `players` of the defenders with a ring. */
  readonly rings?: readonly number[];
  readonly title?: string;
}

export const BACKFIELDS = [
  "under",
  "shotgun",
  "pistol",
  "I",
  "offset",
  "split",
  "none",
] as const;
export type Backfield = (typeof BACKFIELDS)[number];
export const SETS = ["pro", "2x2", "3x1", "bunch", "stack", "empty"] as const;
export type ReceiverSet = (typeof SETS)[number];

/** A shaded patch of the field, with its name in it: "strong side", "space". */
export interface Zone {
  readonly x: number;
  /** Down the page from the line of scrimmage. */
  readonly dy: number;
  readonly w: number;
  readonly h: number;
  readonly label: string;
  readonly tone: "blue" | "amber";
}

export interface Look {
  readonly backfield?: Backfield;
  readonly set?: ReceiverSet;
  /** Receivers split closer to the ball. */
  readonly tight?: boolean;
  /** Left for right. */
  readonly mirror?: boolean;
}

export interface FieldSpec extends Look {
  /** A personnel code such as "21", arranged plainly; or else give a look. */
  readonly offense?: string;
  readonly defense?: Defense;
  /** The defense leans toward a side: linebackers and safeties move that way. */
  readonly shade?: "left" | "right";
  /** The last back or tight end is split out wide, and is still what he is. */
  readonly out?: "RB" | "TE" | undefined;
  readonly legend?: boolean;
  /** A word in the corner: "2x2". */
  readonly title?: string;
  readonly zones?: readonly Zone[];
  readonly arrows?: readonly ArrowSpec[];
  /** Defenders with a ring around them. */
  readonly rings?: readonly RingSpec[];
  /** Words under or over a player: "MIKE". */
  readonly tags?: readonly (PlayerRef & { readonly text: string })[];
  /** Extra room above the line of scrimmage; the defense stands this much farther back. */
  readonly room?: number;
  /** Roles or labels left out of the picture, to show only part of the formation: "CB", "S", "WR". */
  readonly omit?: readonly string[];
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

/**
 * The 11 of a defense: 4 linemen, linebackers, corners and safeties. Base has 4 defensive backs,
 * nickel 5, dime 6. A shade moves the linebackers and the safeties toward a side.
 */
export function defenseFormation(
  kind: Defense,
  shade?: "left" | "right",
): Player[] {
  const extra = DEFENSES.indexOf(kind);
  const lean = shade === "left" ? -1 : shade === "right" ? 1 : 0;
  const q = (role: string, x: number, dy: number, label?: string) =>
    at("defense", role, x, dy, label);
  return [
    ...[112, 160, 200, 248].map((x) => q("DL", x, -LINE)),
    ...Array.from({ length: 3 - extra }, (_, i) =>
      q("LB", 180 + (i - (2 - extra) / 2) * 70 + 24 * lean, -46),
    ),
    ...[30, 330].map((x) => q("CB", x, -30)),
    // the nickel back goes where the receivers are: to the side a defense leans toward
    ...(lean > 0 && extra === 1 ? [282] : [78, 282])
      .slice(0, extra)
      .map((x, i) => q("NB", x, -30, ["nickel", "dime"][i])),
    ...[120, 240].map((x) => q("S", x + 30 * lean, -80)),
  ];
}

/** Where a player stands: his role, x, down from the line of scrimmage, and his label. */
type Spot = readonly [role: string, x: number, dy: number, label: string];

/** The quarterback and the backs. */
const BACKFIELD: Record<Backfield, readonly Spot[]> = {
  under: [
    ["QB", 180, 37, "QB"],
    ["RB", 180, 63, "RB"],
  ],
  shotgun: [
    ["QB", 180, 83, "QB"],
    ["RB", 212, 83, "RB"],
  ],
  pistol: [
    ["QB", 180, 61, "QB"],
    ["RB", 180, 87, "RB"],
  ],
  I: [
    ["QB", 180, 37, "QB"],
    ["FB", 180, 63, "FB"],
    ["RB", 180, 89, "RB"],
  ],
  offset: [
    ["QB", 180, 37, "QB"],
    ["FB", 208, 63, "FB"],
    ["RB", 180, 89, "RB"],
  ],
  split: [
    ["QB", 180, 37, "QB"],
    ["FB", 150, 63, "FB"],
    ["RB", 210, 63, "RB"],
  ],
  none: [["QB", 180, 83, "QB"]],
};

/** The tight end and the receivers. No one stands on the line outside a tight end. */
const RECEIVERS: Record<ReceiverSet, readonly Spot[]> = {
  pro: [
    ["TE", 252, LINE, "TE"],
    ["WR", 30, LINE, "X"],
    ["WR", 330, 37, "Z"],
  ],
  "2x2": [
    ["TE", 252, LINE, "TE"],
    ["WR", 30, LINE, "X"],
    ["WR", 78, 37, "slot"],
    ["WR", 330, 37, "Z"],
  ],
  "3x1": [
    ["TE", 108, LINE, "TE"],
    ["WR", 330, LINE, "X"],
    ["WR", 294, 37, "slot"],
    ["WR", 258, 37, "slot"],
  ],
  bunch: [
    ["TE", 108, LINE, "TE"],
    ["WR", 306, LINE, "X"],
    ["WR", 288, 37, "slot"],
    ["WR", 324, 37, "slot"],
  ],
  stack: [
    ["TE", 108, LINE, "TE"],
    ["WR", 30, 37, "Z"],
    ["WR", 330, LINE, "X"],
    ["WR", 330, 39, "slot"],
  ],
  empty: [
    ["TE", 252, LINE, "TE"],
    ["WR", 30, LINE, "X"],
    ["WR", 78, 37, "slot"],
    ["RB", 294, 37, "RB"],
    ["WR", 330, 37, "Z"],
  ],
};

/** Which backfields each set goes with: two backs for the pro set, none for empty, else one. */
const WITH: Record<ReceiverSet, readonly Backfield[]> = {
  pro: ["I", "offset", "split"],
  "2x2": ["under", "shotgun", "pistol"],
  "3x1": ["under", "shotgun", "pistol"],
  bunch: ["under", "shotgun", "pistol"],
  stack: ["under", "shotgun", "pistol"],
  empty: ["none"],
};

/** Receivers split this much closer to the ball on a tight split. */
const TIGHT = 0.75;

/** What a half is, when the other half is named and this one is left out. */
const SET_OF: Record<Backfield, ReceiverSet> = {
  under: "2x2",
  shotgun: "2x2",
  pistol: "2x2",
  I: "pro",
  offset: "pro",
  split: "pro",
  none: "empty",
};
const BACKFIELD_OF: Record<ReceiverSet, Backfield> = {
  pro: "I",
  "2x2": "shotgun",
  "3x1": "shotgun",
  bunch: "shotgun",
  stack: "shotgun",
  empty: "none",
};

/** The backfield and the receiver set of a look, with what was left out filled in. */
export function resolveLook(look: Look): {
  backfield: Backfield;
  set: ReceiverSet;
} {
  const set =
    look.set ??
    (look.backfield === undefined ? undefined : SET_OF[look.backfield]);
  const backfield =
    look.backfield ?? (set === undefined ? undefined : BACKFIELD_OF[set]);
  if (set === undefined || backfield === undefined) {
    throw new RangeError("a look needs a backfield or a receiver set");
  }
  if (!WITH[set].includes(backfield)) {
    throw new RangeError(
      `no look has the ${backfield} backfield and the ${set} set`,
    );
  }
  return { backfield, set };
}

/** The 11 of an offense in a named look: a quarterback and backs, then the receiver set. */
export function lookFormation(look: Look): Player[] {
  const { backfield, set } = resolveLook(look);
  const flip = (x: number) => (look.mirror === true ? WIDTH - x : x);
  const spot = ([role, x, dy, label]: Spot): Player => {
    // a back split wide is a receiver for this: he comes in with the rest
    const tight =
      look.tight === true &&
      (role === "WR" || (role === "RB" && Math.abs(x - 180) > 90));
    return at(
      "offense",
      role,
      flip(tight ? 180 + (x - 180) * TIGHT : x),
      dy,
      label,
    );
  };
  return [
    ...[132, 156, 204, 228].map((x) => at("offense", "OL", flip(x), LINE)),
    at("offense", "C", flip(180), LINE),
    ...BACKFIELD[backfield].map(spot),
    ...RECEIVERS[set].map(spot),
  ];
}

/** Receivers on each side of the center, and the side that is strong. */
export interface Strength {
  readonly left: number;
  readonly right: number;
  readonly strong: "left" | "right" | "even";
}

/**
 * Count the receivers on each side, tight ends and backs split wide too. On a tie the tight
 * end's side is strong. Teams define it differently; this is the common way.
 */
export function strength(players: readonly Player[]): Strength {
  const catchers = players.filter(
    (p) =>
      p.side === "offense" &&
      (p.role === "WR" ||
        p.role === "TE" ||
        ((p.role === "RB" || p.role === "FB") && Math.abs(p.x - 180) > 90)),
  );
  const on = (list: readonly Player[], sign: number) =>
    list.filter((p) => Math.sign(p.x - 180) === sign).length;
  const left = on(catchers, -1);
  const right = on(catchers, 1);
  const ends = catchers.filter((p) => p.role === "TE");
  const by = (a: number, b: number) =>
    a > b ? "left" : a < b ? "right" : "even";
  return {
    left,
    right,
    strong: left === right ? by(on(ends, -1), on(ends, 1)) : by(left, right),
  };
}

/** Room for a head, and for its start, at the two ends of an arrow. */
const HEAD = 9;
const GAP = MARKER / 2 + 3;
/** How far a bar stops short of the centre of the defender it blocks: just off his X. */
const STOP = 10.5;
/** The least length of a block that is drawn, past the start. */
const BLOCK_MIN = 6;
const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const toward = (a: Pt, b: Pt): Pt => {
  const d = dist(a, b);
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
};

/** The index of the player a reference names; the nearest to `near` when two share the name. */
function find(players: readonly Player[], ref: PlayerRef): number {
  const side = ref.side ?? "offense";
  const matches = players
    .map((p, player) => ({ p, player }))
    .filter(({ p }) => p.side === side && [p.label, p.role].includes(ref.who));
  const near = ref.near;
  const chosen =
    near === undefined
      ? matches.at(0)
      : matches.toSorted(
          (a, b) => Math.abs(a.p.x - near) - Math.abs(b.p.x - near),
        )[0];
  if (chosen === undefined) {
    throw new RangeError(`no ${side} player ${JSON.stringify(ref.who)}`);
  }
  return chosen.player;
}

function resolveArrow(
  spec: ArrowSpec,
  players: readonly Player[],
  losY: number,
): Arrow {
  const player = find(players, spec);
  const chosen = players[player];
  if (chosen === undefined) throw new RangeError("no player");
  const from: Pt = [chosen.x, losY + chosen.dy];
  const via = spec.via.map(([x, dy]): Pt => [x, losY + dy]);
  const extra = {
    ...(spec.dotted === true ? { dotted: true } : {}),
    ...(spec.label === undefined ? {} : { label: spec.label }),
  };
  if (spec.to !== undefined) {
    const target = find(players, { ...spec.to, side: "defense" });
    const d = players[target];
    const spot: Pt = [d?.x ?? 0, losY + (d?.dy ?? 0)];
    const [ux, uy] = toward(via.at(-1) ?? from, spot);
    const end: Pt = [spot[0] - ux * STOP, spot[1] - uy * STOP];
    const points = [from, ...via, end];
    const lengths = points.slice(1).map((b, i) => dist(points[i] ?? b, b));
    if (
      (lengths.at(0) ?? 0) < GAP + BLOCK_MIN ||
      (lengths.at(-1) ?? 0) < BLOCK_MIN
    ) {
      throw new RangeError(`the block of ${spec.who} is too short to draw`);
    }
    return { player, points, motion: false, end: "bar", target, ...extra };
  }
  const points = [from, ...via];
  const lengths = points.slice(1).map((b, i) => dist(points[i] ?? b, b));
  if ((lengths.at(0) ?? 0) < GAP + HEAD || (lengths.at(-1) ?? 0) < 2 * HEAD) {
    throw new RangeError(`the arrow of ${spec.who} is too short to draw`);
  }
  return { player, points, motion: spec.motion ?? false, ...extra };
}

/** The middle of the word at the tip of an arrow: beyond the head, in the way it points. */
function labelSpot(a: Arrow): Pt | undefined {
  const tip = a.points.at(-1);
  const prev = a.points.at(-2);
  if (a.label === undefined || !tip || !prev) return undefined;
  const [dx, dy] = toward(prev, tip);
  const off = 8 + Math.abs(dx) * a.label.length * 3.4 + Math.abs(dy) * 4;
  return [tip[0] + dx * off, tip[1] + dy * off];
}

const below = (p: Player) => p.side === "offense" && p.label.length > 2;

const named = (spec: FieldSpec) =>
  spec.backfield !== undefined || spec.set !== undefined;

/** The code of a group of players: the backs, then the tight ends. */
function codeOf(players: readonly Player[]): string {
  const n = (...names: string[]) =>
    players.filter((p) => names.includes(p.role)).length;
  return `${String(n("RB", "FB"))}${String(n("TE"))}`;
}

function offenseOf(spec: FieldSpec): Player[] {
  if (named(spec)) {
    const players = lookFormation(spec);
    if (spec.offense !== undefined && codeOf(players) !== spec.offense) {
      throw new RangeError(
        `that look is ${codeOf(players)} personnel, not ${spec.offense}`,
      );
    }
    return players;
  }
  if (spec.offense === undefined) {
    throw new RangeError("a drawing needs a personnel code or a look");
  }
  const players = offenseFormation(spec.offense, spec);
  return spec.mirror === true
    ? players.map((p) => ({ ...p, x: WIDTH - p.x }))
    : players;
}

export function scene(spec: FieldSpec): Scene {
  const room = spec.room ?? 0;
  const tagged = [
    ...offenseOf(spec),
    ...(spec.defense === undefined
      ? []
      : defenseFormation(spec.defense, spec.shade).map((p) => ({
          ...p,
          dy: p.dy - room,
        }))),
  ];
  const omit = spec.omit ?? [];
  const players = tagged
    .filter((p) => !omit.includes(p.role) && !omit.includes(p.label))
    .map((p) => ({ ...p }));
  for (const t of spec.tags ?? []) {
    const i = find(players, t);
    const p = players[i];
    if (p !== undefined) players[i] = { ...p, label: t.text };
  }
  const legend = spec.legend ?? false;
  // with players left out the top comes down to the highest one left, and his name or ring
  const ringed = (spec.rings ?? []).length > 0;
  const named = players.some((p) => p.side === "defense" && p.label !== "");
  const lift = named ? (ringed ? 35 : 28) : ringed ? 18 : 16;
  const top = Math.max(...players.map((p) => -p.dy)) + lift;
  const losY =
    omit.length > 0
      ? Math.max(22 + room, top)
      : (spec.defense === undefined ? 22 : 98) + room;
  const arrows = (spec.arrows ?? []).map((a) => resolveArrow(a, players, losY));
  for (const a of arrows) {
    const [x] = labelSpot(a) ?? [WIDTH / 2];
    const half = (a.label?.length ?? 0) * 3.4;
    if (x - half < 2 || x + half > WIDTH - 2) {
      throw new RangeError(`the label ${JSON.stringify(a.label)} is cut off`);
    }
  }
  const rings = (spec.rings ?? []).map((r) =>
    find(players, { ...r, side: "defense" }),
  );
  const zones = spec.zones ?? [];
  for (const z of zones) {
    if (
      z.x < 0 ||
      z.x + z.w > WIDTH ||
      losY + z.dy < 0 ||
      z.w < 20 ||
      z.h < 16
    ) {
      throw new RangeError(
        `the zone ${JSON.stringify(z.label)} is outside the field`,
      );
    }
  }
  const low = Math.max(
    ...players.map((p) => p.dy + MARKER / 2 + (below(p) ? 14 : 0)),
    ...arrows.flatMap((a) => a.points.map(([, y]) => y - losY + HEAD / 2)),
    ...arrows.flatMap((a) => {
      const spot = labelSpot(a);
      return spot === undefined ? [] : [spot[1] - losY + 8];
    }),
    ...zones.map((z) => z.dy + z.h),
  );
  return {
    height: losY + low + 6 + (legend ? 24 : 0),
    losY,
    legend,
    players,
    arrows,
    zones,
    ...(rings.length === 0 ? {} : { rings }),
    ...(spec.title === undefined ? {} : { title: spec.title }),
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

function drawPlayer(p: Player, losY: number, ringed = false): string {
  const y = losY + p.dy;
  const shape = p.side === "defense" ? cross : p.role === "C" ? square : circle;
  // above his ring, if he has one
  const above = ringed ? 21 : 14;
  const labelY = p.side === "defense" ? y - above : below(p) ? y + 22 : y + 4;
  const label = p.label === "" ? "" : text(p.x, labelY, esc(p.label));
  return `<g data-side="${p.side}" data-role="${esc(p.role)}">${shape(p.x, y)}${label}</g>`;
}

const pt = ([x, y]: Pt) => `${num(x)} ${num(y)}`;

/**
 * The path bends smoothly through its points, and ends in a head drawn as a small triangle, or
 * in a bar if it is a block: a deck is one document, so there is no `<marker>` to point at.
 */
function drawArrow(a: Arrow): string {
  const [from, second] = a.points;
  const tip = a.points.at(-1);
  const prev = a.points.at(-2);
  if (!from || !second || !tip || !prev) return "";
  const [sx, sy] = toward(from, second);
  const start: Pt = [from[0] + sx * GAP, from[1] + sy * GAP];
  const [dx, dy] = toward(prev, tip);
  const bar = a.end === "bar";
  const lead = bar ? 0 : HEAD;
  const base: Pt = [tip[0] - dx * lead, tip[1] - dy * lead];
  const bends = a.points.slice(1, -1).map((p, i) => {
    const next = a.points[i + 2] ?? tip;
    return `Q${pt(p)} ${pt([(p[0] + next[0]) / 2, (p[1] + next[1]) / 2])}`;
  });
  const wing = (k: number): Pt => [
    base[0] - dy * 4.5 * k,
    base[1] + dx * 4.5 * k,
  ];
  const colour = a.motion ? "var(--blue)" : "var(--ink)";
  const dash = a.motion
    ? ";stroke-dasharray:5 4"
    : a.dotted === true
      ? ";stroke-dasharray:1 5"
      : "";
  const kind = bar
    ? "block"
    : a.motion
      ? "motion"
      : a.dotted === true
        ? "dotted"
        : "route";
  const end = bar
    ? `<path d="M${pt([tip[0] - dy * 7, tip[1] + dx * 7])}L${pt([tip[0] + dy * 7, tip[1] - dx * 7])}" style="fill:none;stroke:${colour};stroke-width:3;stroke-linecap:round"/>`
    : `<path d="M${pt(tip)}L${pt(wing(1))}L${pt(wing(-1))}Z" style="fill:${colour};stroke:${colour};stroke-width:1;stroke-linejoin:round"/>`;
  const spot = labelSpot(a);
  const word =
    spot === undefined || a.label === undefined
      ? ""
      : text(spot[0], spot[1] + 4, esc(a.label), `${SANS};fill:var(--ink)`);
  return (
    `<g data-arrow="${kind}">` +
    `<path d="M${pt(start)}${bends.join("")}L${pt(base)}" style="fill:none;stroke:${colour};stroke-width:2;stroke-linecap:round${dash}"/>` +
    end +
    word +
    "</g>"
  );
}

function drawZone(z: Zone, losY: number): string {
  const tone = z.tone === "blue" ? "--blue-tint" : "--amber-tint";
  // a name stays clear of the line of scrimmage's own: at the top of a zone above it
  const labelY = z.dy + z.h <= 0 ? z.dy + 12 : z.dy + z.h - 5;
  // and at the outer corner, away from the quarterback and the backs in the middle
  const right = z.x + z.w / 2 > WIDTH / 2;
  return (
    `<rect x="${num(z.x)}" y="${num(losY + z.dy)}" width="${num(z.w)}" height="${num(z.h)}" style="fill:var(${tone});stroke:var(--rule-soft);stroke-dasharray:4 3"/>` +
    `<text x="${num(right ? z.x + z.w - 5 : z.x + 5)}" y="${num(losY + labelY)}" text-anchor="${right ? "end" : "start"}" style="${SANS};font-size:11px;fill:var(--ink)">${esc(z.label)}</text>`
  );
}

/**
 * The line of scrimmage names itself on the left; on the right if a path crosses the left; and
 * not at all if paths cross both ends, since the heavy line says it already.
 */
function losLabel(s: Scene, quiet: string): string {
  const crossed = (from: number, to: number) =>
    (s.arrows ?? []).some((a) =>
      a.points.slice(1).some((b, i) => {
        const a0 = a.points[i] ?? b;
        const n = Math.ceil(dist(a0, b) / 3);
        return Array.from({ length: n + 1 }, (_, k): Pt => [
          a0[0] + ((b[0] - a0[0]) * k) / n,
          a0[1] + ((b[1] - a0[1]) * k) / n,
        ]).some(
          ([x, y]) =>
            x >= from && x <= to && y >= s.losY - 16 && y <= s.losY + 2,
        );
      }),
    );
  const word = (x: number, anchor: string) =>
    `<text x="${num(x)}" y="${num(s.losY - 5)}" text-anchor="${anchor}" style="${quiet};font-size:10px">line of scrimmage</text>`;
  return !crossed(2, 94)
    ? word(6, "start")
    : !crossed(WIDTH - 94, WIDTH - 2)
      ? word(WIDTH - 6, "end")
      : "";
}

function drawRing(p: Player | undefined, losY: number): string {
  return p === undefined
    ? ""
    : `<circle data-ring="${esc(p.role)}" cx="${num(p.x)}" cy="${num(losY + p.dy)}" r="16" style="fill:var(--amber-tint);stroke:var(--amber);stroke-width:2.5"/>`;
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
    (s.zones ?? []).map((z) => drawZone(z, s.losY)).join("") +
    `<line x1="0" y1="${num(s.losY)}" x2="${num(WIDTH)}" y2="${num(s.losY)}" style="stroke:var(--ink);stroke-width:2"/>` +
    losLabel(s, quiet) +
    (s.title === undefined
      ? ""
      : `<text x="${num(WIDTH - 6)}" y="15" text-anchor="end" style="${SANS};font-size:13px">${esc(s.title)}</text>`) +
    (s.rings ?? []).map((i) => drawRing(s.players[i], s.losY)).join("") +
    s.players
      .map((p, i) => drawPlayer(p, s.losY, s.rings?.includes(i) === true))
      .join("") +
    (s.arrows ?? []).map(drawArrow).join("") +
    (s.legend ? legend : "") +
    "</svg>"
  );
}

const BACKFIELD_WORDS: Record<Backfield, string> = {
  under: "quarterback under center",
  shotgun: "shotgun",
  pistol: "pistol",
  I: "I formation",
  offset: "offset backs",
  split: "split backs",
  none: "empty backfield",
};
const SET_WORDS: Record<ReceiverSet, string> = {
  pro: "",
  "2x2": "two by two",
  "3x1": "three by one",
  bunch: "bunch",
  stack: "stack",
  empty: "",
};

export function describeField(spec: FieldSpec): string {
  const players = offenseOf(spec);
  const code = codeOf(players);
  const out = { RB: "back", TE: "tight end" };
  const wide = spec.out ? `, with a ${out[spec.out]} split out wide` : "";
  const backs = defenseFormation(spec.defense ?? "base").filter((p) =>
    ["CB", "NB", "S"].includes(p.role),
  ).length;
  const against = ` Against it, a ${String(spec.defense)} defense with ${count(backs, "defensive back", "defensive backs")}.`;
  const look = named(spec)
    ? (({ backfield, set }) =>
        `, ${[
          BACKFIELD_WORDS[backfield],
          SET_WORDS[set],
          spec.tight === true ? "tight splits" : "",
        ]
          .filter((w) => w !== "")
          .join(", ")}`)(resolveLook(spec))
    : "";
  const { left, right, strong } = strength(players);
  const sides = `${count(left, "receiver", "receivers")} to the left and ${WORDS[right] ?? String(right)} to the right`;
  const lean = {
    left: "so the strength is to the left",
    right: "so the strength is to the right",
    even: "so neither side is strong",
  }[strong];
  const counted = named(spec)
    ? ` Counting a tight end and a back split wide: ${sides}, ${lean}.`
    : "";
  const zones =
    spec.zones === undefined || spec.zones.length === 0
      ? ""
      : ` Shaded: ${spec.zones.map((z) => z.label).join(", ")}.`;
  const lines = spec.arrows ?? [];
  const arrows =
    lines.length === 0
      ? ""
      : ` Dashed arrows are motion before the snap; solid arrows are a path.${lines.some((a) => a.to !== undefined) ? " A line ending in a bar is a block." : ""}${lines.some((a) => a.dotted === true) ? " A dotted line is a fake, or a step after another." : ""}${lines.map((a) => ` ${a.note.replace(/^./, (c) => c.toUpperCase())}.`).join("")}`;
  const rings =
    spec.rings === undefined || spec.rings.length === 0
      ? ""
      : ` Ringed: ${spec.rings.map((r) => r.note).join(", ")}.`;
  const title = spec.title === undefined ? "" : `${spec.title}. `;
  const part =
    spec.omit === undefined || spec.omit.length === 0
      ? ""
      : " Only part of the formation is drawn.";
  return `${title}Offense in ${code} personnel${look}: ${describePersonnel(code)}${wide}.${spec.defense === undefined ? "" : against}${part}${counted} Circles are offensive players, the square is the center, X marks are defenders.${zones}${rings}${arrows}`;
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

const PANEL_TITLES: Record<Backfield, string> = {
  under: "under center",
  shotgun: "shotgun",
  pistol: "pistol",
  I: "I formation",
  offset: "offset",
  split: "split",
  none: "empty",
};
const PANEL_WORDS: Record<Backfield, string> = {
  under:
    "The quarterback stands right behind the center, with one back behind him.",
  shotgun: "The quarterback stands well back, with one back beside him.",
  pistol:
    "The quarterback stands partway back, with one back directly behind him.",
  I: "The quarterback stands right behind the center, with two backs in a line behind him.",
  offset:
    "The quarterback stands right behind the center, with one back a step to one side and the other behind him.",
  split:
    "The quarterback stands right behind the center, with two backs side by side behind him.",
  none: "The quarterback stands well back, alone.",
};

/**
 * One to three backfields side by side, each with the center, two guards, the quarterback and
 * the backs at the depths of `lookFormation`, and its name below.
 */
export function backfieldPanels(names: readonly Backfield[]): string {
  if (names.length < 1 || names.length > 3) {
    throw new RangeError("the panels take one to three backfields");
  }
  const width = WIDTH / names.length;
  const losY = 20;
  const deepest = Math.max(
    ...names.flatMap((n) => BACKFIELD[n].map(([, , dy]) => dy)),
  );
  const height = losY + deepest + MARKER / 2 + 26;
  const panels = names.map((name, i) => {
    const mid = (i + 0.5) * width;
    const line = [-24, 24].map((dx) => at("offense", "OL", mid + dx, LINE));
    const backs = BACKFIELD[name].map(([role, x, dy, label]) =>
      at("offense", role, mid + x - 180, dy, label),
    );
    const players = [...line, at("offense", "C", mid, LINE), ...backs];
    return (
      (i === 0
        ? ""
        : `<line x1="${num(i * width)}" y1="0" x2="${num(i * width)}" y2="${num(height)}" style="stroke:var(--rule-soft)"/>`) +
      `<line x1="${num(i * width + 6)}" y1="${num(losY)}" x2="${num((i + 1) * width - 6)}" y2="${num(losY)}" style="stroke:var(--ink);stroke-width:2"/>` +
      players.map((p) => drawPlayer(p, losY)).join("") +
      `<text x="${num(mid)}" y="${num(height - 8)}" text-anchor="middle" style="${SANS};font-size:12px">${esc(PANEL_TITLES[name])}</text>`
    );
  });
  const aria = `Backfields, side by side, behind the center and two guards. ${names.map((n) => `${PANEL_TITLES[n]}: ${PANEL_WORDS[n]}`).join(" ")}`;
  return (
    `<svg viewBox="0 0 ${num(WIDTH)} ${num(height)}" width="${num(WIDTH)}" role="img" aria-label="${esc(aria)}">` +
    `<rect width="${num(WIDTH)}" height="${num(height)}" style="fill:var(--paper-shade);stroke:var(--rule-soft)"/>` +
    panels.join("") +
    "</svg>"
  );
}

/** A place on a yard strip: a dot with a name, and if asked an arrow to it from the line of scrimmage. */
export interface Mark {
  readonly yard: number;
  readonly label: string;
  readonly side?: "top" | "bottom";
  readonly arrow?: boolean;
}

/** Yard lines count from the offense's own goal line: 0, then 50 in the middle, then 100. */
export interface YardSpec {
  readonly from: number;
  readonly to: number;
  /** The line of scrimmage, and the yards to the line to gain. */
  readonly los?: number;
  readonly toGo?: number;
  readonly marks?: readonly Mark[];
  /** Shade backed up, red zone and goal line, and name them. */
  readonly zones?: boolean;
}

const yardWords = (y: number) =>
  y < 50
    ? `the offense's own ${num(y)}`
    : y === 50
      ? "the 50"
      : `the opponent's ${num(100 - y)}`;

/**
 * A strip of the field to scale, the offense driving to the right: yard lines, the numbers as a
 * field is numbered, the line of scrimmage and the line to gain.
 */
export function yardStrip(spec: YardSpec): string {
  const { from, to, los, toGo } = spec;
  const marks = spec.marks ?? [];
  const gain = los === undefined || toGo === undefined ? undefined : los + toGo;
  if (
    from < 0 ||
    to > 100 ||
    to - from < 10 ||
    (los !== undefined && (los < from || los > to)) ||
    (toGo !== undefined &&
      (los === undefined || toGo < 1 || (gain ?? 0) > to)) ||
    marks.some(
      (m) =>
        m.yard < from || m.yard > to || (m.arrow === true && los === undefined),
    )
  ) {
    throw new RangeError(
      `cannot draw the yards ${String(from)} to ${String(to)} as asked`,
    );
  }
  const x = (yard: number) => 10 + ((yard - from) / (to - from)) * 340;
  const [top, bottom] = [24, 68];
  const quiet = "font-family:var(--font-sans);fill:var(--ink-muted)";
  const word = (px: number, py: number, words: string, style: string) => {
    const anchor = px < 60 ? "start" : px > 300 ? "end" : "middle";
    const tx = anchor === "start" ? px - 4 : anchor === "end" ? px + 4 : px;
    return `<text x="${num(tx)}" y="${num(py)}" text-anchor="${anchor}" style="${style}">${esc(words)}</text>`;
  };
  const band = (a: number, b: number, tone: string, extra = "") => {
    const [lo, hi] = [Math.max(a, from), Math.min(b, to)];
    return lo >= hi
      ? ""
      : `<rect x="${num(x(lo))}" y="${num(top)}" width="${num(x(hi) - x(lo))}" height="${num(bottom - top)}" style="fill:${tone};${extra}"/>`;
  };
  const named = (a: number, b: number, words: string, py: number) => {
    const [lo, hi] = [Math.max(a, from), Math.min(b, to)];
    return lo >= hi
      ? ""
      : word(x((lo + hi) / 2), py, words, `${quiet};font-size:12px`);
  };
  const zones = spec.zones === true;
  const yards = Array.from(
    { length: Math.floor(to / 5) - Math.ceil(from / 5) + 1 },
    (_, i) => (Math.ceil(from / 5) + i) * 5,
  );
  const lines = yards.map((y) => {
    const full = y % 10 === 0;
    const goal = y === 0 || y === 100;
    const [y1, y2] = full || goal ? [top, bottom] : [top, top + 6];
    return (
      `<line x1="${num(x(y))}" y1="${num(y1)}" x2="${num(x(y))}" y2="${num(y2)}" style="stroke:${goal ? "var(--ink)" : "var(--rule-soft)"};stroke-width:${goal ? "2" : "1"}"/>` +
      (full || goal
        ? ""
        : `<line x1="${num(x(y))}" y1="${num(bottom - 6)}" x2="${num(x(y))}" y2="${num(bottom)}" style="stroke:var(--rule-soft)"/>`) +
      (full && !goal
        ? `<text data-yard="${num(y)}" x="${num(x(y))}" y="${num(bottom + 15)}" text-anchor="middle" style="${quiet};font-size:13px">${num(Math.min(y, 100 - y))}</text>`
        : "")
    );
  });
  const line = (kind: string, yard: number, style: string) =>
    `<line data-line="${kind}" x1="${num(x(yard))}" y1="${num(top - 6)}" x2="${num(x(yard))}" y2="${num(bottom + 4)}" style="${style}"/>`;
  const arrows = marks
    .filter((m) => m.arrow === true && los !== undefined)
    .map((m) => {
      const points: Pt[] = [
        [x(los ?? 0), 46],
        [x(m.yard) - 8, 46],
      ];
      if (dist(points[0] ?? [0, 0], points[1] ?? [0, 0]) < GAP + HEAD + 4) {
        throw new RangeError(`the mark ${m.label} is too close for an arrow`);
      }
      return drawArrow({ player: -1, points, motion: false });
    });
  const dots = marks.map(
    (m) =>
      `<circle cx="${num(x(m.yard))}" cy="46" r="5" style="fill:var(--ink)"/>` +
      word(
        x(m.yard),
        m.side === "bottom" ? 118 : 13,
        m.label,
        `${SANS};font-size:13px;fill:var(--ink)`,
      ),
  );
  const said = [
    `Field strip from ${yardWords(from)} to ${yardWords(to)}, the offense driving to the right.`,
    ...(los === undefined
      ? []
      : [
          `The ball is on ${yardWords(los)}${gain === undefined ? "" : `; the line to gain is at ${yardWords(gain)}, ${num(toGo ?? 0)} yards away`}.`,
        ]),
    ...marks.map(
      (m) =>
        `${m.label}: at ${yardWords(m.yard)}${m.arrow === true ? ", with an arrow to it from the line of scrimmage" : ""}.`,
    ),
    ...(zones ? ["Shaded: backed up, open field, red zone, goal line."] : []),
  ].join(" ");
  return (
    `<svg viewBox="0 0 360 ${marks.some((m) => m.side === "bottom") ? "124" : "108"}" width="360" role="img" aria-label="${esc(said)}">` +
    `<rect x="10" y="${num(top)}" width="340" height="${num(bottom - top)}" style="fill:var(--paper-shade);stroke:var(--rule-soft)"/>` +
    (zones
      ? band(0, 10, "var(--amber-tint)") +
        band(80, 100, "var(--red-tint)") +
        band(95, 100, "none", "stroke:var(--red);stroke-width:1.5") +
        named(0, 10, "backed up", 15) +
        named(10, 80, "open field", 15) +
        named(80, 95, "red zone", 15) +
        named(95, 100, "goal line", 102)
      : "") +
    lines.join("") +
    (gain === undefined
      ? ""
      : line(
          "gain",
          gain,
          "stroke:var(--blue);stroke-width:2;stroke-dasharray:5 4",
        ) + word(x(gain), 13, "line to gain", `${quiet};font-size:12px`)) +
    (los === undefined
      ? ""
      : line("scrimmage", los, "stroke:var(--ink);stroke-width:2.5") +
        word(x(los), 102, "line of scrimmage", `${quiet};font-size:12px`)) +
    arrows.join("") +
    dots.join("") +
    "</svg>"
  );
}
