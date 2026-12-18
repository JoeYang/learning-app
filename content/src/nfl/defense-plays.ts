/**
 * The drawings of the defense for the NFL course: a front with the technique number of each lineman
 * and the gap letters, and the technique numbers along the line. Like `diagrams.ts`, they are made
 * from data, so a picture cannot disagree with its words: the front says how many linemen it has,
 * and the `aria-label` says odd or even from that count. A drawing has no `id` and no `<marker>`,
 * and its colours and sizes are inline, because a deck is one document.
 */
import {
  LINE,
  MARKER,
  WIDTH,
  defenseFormation,
  describePersonnel,
  lookFormation,
  offenseFormation,
  renderScene,
  type Defense,
  type Player,
  type Scene,
  type Zone,
} from "./diagrams";

/** How far apart the linemen of an offensive line stand in these drawings. */
export const STEP = 32;
/** Half a lineman: where his shoulder is. */
const SHOULDER = 11;
/** The depth of the down linemen and of the linebackers behind them, below the line of scrimmage. */
const DOWN = -LINE;
const BACKER = -50;
const LOS = 98;

export const TECHNIQUES = [0, 1, 3, 5, 9] as const;
/** Where a down lineman lines up: 0 head up on the center, 1 on his shoulder, 3 on the guard's
 * outside shoulder, 5 on the tackle's, 9 outside the tight end. One common system. */
export type Technique = (typeof TECHNIQUES)[number];
export type Side = "left" | "right";
/** A down lineman: his technique, and the side of the center he is on. */
export type Down = readonly [Technique, Side];

const esc = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const num = (n: number) => String(Math.round(n * 10) / 10);
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven"];
const count = (n: number, one: string, many: string) =>
  `${WORDS[n] ?? String(n)} ${n === 1 ? one : many}`;

/** How far a technique stands from the center, to a side: the tight end is on the right. */
export function techniqueX(tech: Technique, side: Side, wide = false): number {
  if (tech === 9 && side === "left") {
    throw new RangeError("the tight end is on the right: no 9 on the left");
  }
  if (wide && tech !== 9) throw new RangeError("only a 9 can be wide");
  const reach = {
    0: 0,
    1: SHOULDER,
    3: STEP + SHOULDER,
    5: 2 * STEP + SHOULDER,
    9: 3 * STEP + 2 * SHOULDER + (wide ? 26 : 0),
  }[tech];
  return WIDTH / 2 + (side === "left" ? -reach : reach);
}

/** The offensive line, close up: the center, two guards, two tackles and a tight end on the right. */
export function offensiveLine(): Player[] {
  const at = (role: string, step: number, label = ""): Player => ({
    side: "offense",
    role,
    x: WIDTH / 2 + step * STEP,
    dy: LINE,
    label,
  });
  return [
    at("OL", -2),
    at("OL", -1),
    at("C", 0),
    at("OL", 1),
    at("OL", 2),
    at("TE", 3, "TE"),
  ];
}

/** A front: the down linemen, the linebackers behind them, and the kind of defensive backs. */
export interface FrontSpec {
  readonly down: readonly Down[];
  readonly backers: number;
  readonly backs?: Defense;
  /** The index in `down` of the lineman who is drawn with a "?" in place of his number. */
  readonly ask?: number;
  /** Letter the gaps, A to D, under the line. */
  readonly gaps?: boolean;
}

const BACKS: Record<Defense, number> = { base: 4, nickel: 5, dime: 6 };

/** The 11 of a front: down linemen at their techniques, evenly spread linebackers, and the backs. */
export function frontDefense(spec: FrontSpec): Player[] {
  const kind = spec.backs ?? "base";
  if (spec.down.length + spec.backers + BACKS[kind] !== 11) {
    throw new RangeError(
      `${String(spec.down.length)} down, ${String(spec.backers)} backers and a ${kind} secondary are not 11`,
    );
  }
  const down = spec.down.map(([tech, side], i): Player => ({
    side: "defense",
    role: "DL",
    x: techniqueX(tech, side),
    dy: DOWN,
    label: spec.ask === i ? "?" : String(tech),
  }));
  const backers = Array.from({ length: spec.backers }, (_, i): Player => ({
    side: "defense",
    role: "LB",
    x: WIDTH / 2 + (i - (spec.backers - 1) / 2) * 60,
    dy: BACKER,
    label: "",
  }));
  const backs = defenseFormation(kind).filter((p) =>
    ["CB", "NB", "S"].includes(p.role),
  );
  return [...down, ...backers, ...backs];
}

/** "even" for four down linemen, "odd" for three or five. */
export function frontKind(down: readonly Down[]): "odd" | "even" {
  return down.length % 2 === 0 ? "even" : "odd";
}

export interface Gap {
  readonly letter: "A" | "B" | "C" | "D";
  /** In the view box: the middle of the gap. */
  readonly x: number;
}

/** The gaps: A between center and guard, B guard and tackle, C tackle and tight end, D outside him. */
export function gapsOf(): Gap[] {
  const mid = (a: number, b: number) => WIDTH / 2 + ((a + b) / 2) * STEP;
  return [
    { letter: "B", x: mid(-2, -1) },
    { letter: "A", x: mid(-1, 0) },
    { letter: "A", x: mid(0, 1) },
    { letter: "B", x: mid(1, 2) },
    { letter: "C", x: mid(2, 3) },
    { letter: "D", x: WIDTH / 2 + 3 * STEP + SHOULDER + 12 },
  ];
}

type Pt = readonly [number, number];

export type PathKind = "rush" | "move" | "route" | "man";

/** A path, as a drawing asks for it: who starts it, where it goes, and what it says in words. */
export interface PathSpec {
  /** A rush is a defender's way to the quarterback, a move his drop or turn in coverage, a route
   * an offensive player's; a man line joins a defender to the receiver he covers. */
  readonly kind: PathKind;
  /** The role or label of the player it starts at. */
  readonly who: string;
  /** The x of the one wanted, when several match. */
  readonly near?: number;
  /** Where it goes after the player, as [x, down the page from the line of scrimmage]. */
  readonly via?: readonly Pt[];
  /** A man line ends at this receiver, picked the same way. */
  readonly to?: string;
  readonly toNear?: number;
  /** In words, for the `aria-label`. */
  readonly note: string;
}

/** A path that starts at a player: the first point is his spot, the last the tip of the head. */
export interface Path {
  readonly kind: PathKind;
  /** The index in `players` of the player it starts at. */
  readonly player: number;
  /** For a man line, the index of the receiver. */
  readonly target?: number;
  readonly points: readonly Pt[];
}

/** The box: from tackle to tackle, about five yards deep, and the defenders in it. */
export interface Box {
  readonly x: number;
  readonly dy: number;
  readonly w: number;
  readonly count: number;
}

/** A numbered mark on a drawing: "1", "2", in the order the quarterback reads. */
export interface Callout {
  readonly n: number;
  readonly x: number;
  /** Down the page from the line of scrimmage. */
  readonly dy: number;
  /** What it points at, in words, for the `aria-label`. */
  readonly note: string;
}

export interface DefenseScene extends Scene {
  readonly callouts: readonly Callout[];
  readonly gaps: readonly Gap[];
  readonly paths: readonly Path[];
  readonly box?: Box;
}

const GAP_Y = LINE + SHOULDER + 15;
/** The radius of a callout. */
const CALLOUT = 8;
const LEV_HEIGHT = 136;
const SANS = "font-family:var(--font-sans);font-weight:700";
/** Room for a head, and for its start, at the two ends of an arrow. */
const HEAD = 9;
/** How far from his spot a path starts: past a circle for a route, past an X mark for a defender. */
const startOf = (kind: PathKind) => (kind === "route" ? MARKER / 2 + 3 : 9);
const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const BOX_DEPTH = 62;

function pick(
  players: readonly Player[],
  side: Player["side"],
  who: string,
  near?: number,
): number {
  const found = players
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.side === side && [p.label, p.role].includes(who));
  const chosen =
    near === undefined
      ? found.at(0)
      : found.toSorted(
          (a, b) => Math.abs(a.p.x - near) - Math.abs(b.p.x - near),
        )[0];
  if (chosen === undefined) {
    throw new RangeError(`no ${side} player ${JSON.stringify(who)}`);
  }
  return chosen.i;
}

function resolvePath(
  spec: PathSpec,
  players: readonly Player[],
  losY: number,
): Path {
  const player = pick(
    players,
    spec.kind === "route" ? "offense" : "defense",
    spec.who,
    spec.near,
  );
  const spot = (i: number): Pt => [
    players[i]?.x ?? 0,
    losY + (players[i]?.dy ?? 0),
  ];
  const from = spot(player);
  if (spec.kind === "man") {
    if (spec.to === undefined) throw new RangeError("a man line needs `to`");
    const target = pick(players, "offense", spec.to, spec.toNear);
    return { kind: "man", player, target, points: [from, spot(target)] };
  }
  const points = [
    from,
    ...(spec.via ?? []).map(([x, dy]): Pt => [x, losY + dy]),
  ];
  const first = points.length > 1 ? dist(from, points[1] ?? from) : 0;
  const last = dist(points.at(-2) ?? from, points.at(-1) ?? from);
  if (first < startOf(spec.kind) + HEAD || last < 2 * HEAD) {
    throw new RangeError(`the path of ${spec.who} is too short to draw`);
  }
  return { kind: spec.kind, player, points };
}

/** The players who block: linemen, tight ends and fullbacks. */
export function blockers(offense: readonly Player[]): number {
  return offense.filter((p) => ["OL", "C", "TE", "FB"].includes(p.role)).length;
}

/** The box between the tackles, and the defenders in it. */
export function boxOf(players: readonly Player[]): Box {
  const line = players.filter((p) => p.side === "offense" && p.role === "OL");
  if (line.length < 2) throw new RangeError("the box needs two tackles");
  const xs = line.map((p) => p.x);
  const x = Math.min(...xs) - 16;
  const w = Math.max(...xs) + 16 - x;
  const count = players.filter(
    (p) =>
      p.side === "defense" &&
      p.x >= x &&
      p.x <= x + w &&
      p.dy >= -BOX_DEPTH &&
      p.dy < 0,
  ).length;
  return { x, dy: -BOX_DEPTH, w, count };
}

/** How many rush: the down linemen who do not move into coverage, and the others who rush. */
export function rushers(
  players: readonly Player[],
  paths: readonly Path[],
): number {
  const of = (kind: PathKind) =>
    paths.filter((p) => p.kind === kind).map((p) => players[p.player]);
  const linemen = players.filter((p) => p.role === "DL").length;
  const dropped = of("move").filter((p) => p?.role === "DL").length;
  const added = of("rush").filter((p) => p?.role !== "DL").length;
  return linemen - dropped + added;
}

export interface SceneOptions {
  readonly gaps?: boolean;
  readonly legend?: boolean;
  readonly paths?: readonly PathSpec[];
  /** Shaded patches of the field, such as the deep zones of a coverage. */
  readonly zones?: readonly Zone[];
  readonly callouts?: readonly Callout[];
  /** Outline the box and count it in the corner. */
  readonly box?: boolean;
  /** A word in the corner; else the box count, or how many rush. */
  readonly title?: string;
}

/** A scene of an offense and the 11 defenders across the line, as `scene` builds one. */
export function defenseScene(
  offense: readonly Player[],
  defense: readonly Player[],
  options: SceneOptions = {},
): DefenseScene {
  const players = [...offense, ...defense];
  const gaps = options.gaps === true ? gapsOf() : [];
  const legend = options.legend ?? false;
  // a row above the deep zones keeps the title clear of them
  const losY = (options.zones ?? []).length > 0 ? LOS + 20 : LOS;
  const paths = (options.paths ?? []).map((spec) =>
    resolvePath(spec, players, losY),
  );
  const box = options.box === true ? boxOf(players) : undefined;
  const callouts = options.callouts ?? [];
  for (const [i, c] of callouts.entries()) {
    const inside = Math.min(c.x, WIDTH - c.x, losY + c.dy) >= CALLOUT;
    const clear = players.every(
      (p) =>
        Math.hypot(p.x - c.x, losY + p.dy - (losY + c.dy)) >=
        CALLOUT + MARKER / 2,
    );
    if (c.n !== i + 1 || !inside || !clear) {
      throw new RangeError(
        `callout ${String(c.n)} is out of order, outside the field, or on a player`,
      );
    }
  }
  const low = Math.max(
    ...players.map(
      (p) =>
        p.dy +
        MARKER / 2 +
        (p.side === "offense" && p.label.length > 2 ? 14 : 0),
    ),
    ...gaps.map(() => GAP_Y + 3),
    ...paths.flatMap((p) => p.points.map(([, y]) => y - losY + HEAD / 2)),
  );
  const moving = paths.some((p) => p.kind === "rush" || p.kind === "move");
  const title =
    options.title ??
    (box === undefined
      ? moving
        ? `${String(rushers(players, paths))} rush`
        : undefined
      : `${String(box.count)} in the box`);
  return {
    height: losY + low + 6 + (legend ? 24 : 0),
    losY,
    legend,
    players,
    gaps,
    paths,
    callouts,
    zones: options.zones ?? [],
    ...(box === undefined ? {} : { box }),
    ...(title === undefined ? {} : { title }),
  };
}

const QUIET = "font-family:var(--font-sans);fill:var(--ink-muted)";
const COLOUR = {
  rush: "var(--red)",
  move: "var(--blue)",
  route: "var(--ink)",
} as const;

const pt = ([x, y]: Pt) => `${num(x)} ${num(y)}`;
const toward = (a: Pt, b: Pt): Pt => {
  const d = dist(a, b);
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
};

/**
 * A man line is dotted and has no head. Any other path bends smoothly through its points and ends
 * in a head drawn as a small triangle, as `diagrams.ts` draws an arrow: no `<marker>` in a deck.
 */
function drawPath(path: Path): string {
  const { kind, points } = path;
  const [from, second] = points;
  const tip = points.at(-1);
  const prev = points.at(-2);
  if (!from || !second || !tip || !prev) return "";
  if (kind === "man") {
    return `<line data-path="man" x1="${num(from[0])}" y1="${num(from[1])}" x2="${num(tip[0])}" y2="${num(tip[1])}" style="stroke:var(--ink-muted);stroke-width:1.5;stroke-dasharray:2 3"/>`;
  }
  const [sx, sy] = toward(from, second);
  const gap = startOf(kind);
  const start: Pt = [from[0] + sx * gap, from[1] + sy * gap];
  const [dx, dy] = toward(prev, tip);
  const base: Pt = [tip[0] - dx * HEAD, tip[1] - dy * HEAD];
  const bends = points.slice(1, -1).map((p, i) => {
    const next = points[i + 2] ?? tip;
    return `Q${pt(p)} ${pt([(p[0] + next[0]) / 2, (p[1] + next[1]) / 2])}`;
  });
  const wing = (k: number): Pt => [
    base[0] - dy * 4.5 * k,
    base[1] + dx * 4.5 * k,
  ];
  const colour = COLOUR[kind];
  const width = kind === "rush" ? 2.5 : 2;
  return (
    `<g data-path="${kind}"><path d="M${pt(start)}${bends.join("")}L${pt(base)}" style="fill:none;stroke:${colour};stroke-width:${String(width)};stroke-linecap:round"/>` +
    `<path d="M${pt(tip)}L${pt(wing(1))}L${pt(wing(-1))}Z" style="fill:${colour};stroke:${colour};stroke-width:1;stroke-linejoin:round"/></g>`
  );
}

/** Draw a scene, then what `renderScene` does not know: the box, the paths and the gap letters. */
export function renderDefense(s: DefenseScene, aria: string): string {
  const svg = renderScene(s, aria);
  const box =
    s.box === undefined
      ? ""
      : `<rect data-box="${String(s.box.count)}" x="${num(s.box.x)}" y="${num(s.losY + s.box.dy)}" width="${num(s.box.w)}" height="${num(-s.box.dy - 1)}" style="fill:var(--blue-tint);stroke:var(--blue);stroke-width:1.5;stroke-dasharray:5 3"/>`;
  const under =
    box +
    s.paths
      .filter((p) => p.kind === "man")
      .map(drawPath)
      .join("");
  const over = s.paths
    .filter((p) => p.kind !== "man")
    .map(drawPath)
    .join("");
  const letters = s.gaps
    .map(
      (g) =>
        `<text data-gap="${g.letter}" x="${num(g.x)}" y="${num(s.losY + GAP_Y)}" text-anchor="middle" style="${QUIET};font-size:13px;font-weight:700">${g.letter}</text>`,
    )
    .join("");
  const marks = s.callouts
    .map(
      (c) =>
        `<g data-callout="${String(c.n)}"><circle cx="${num(c.x)}" cy="${num(s.losY + c.dy)}" r="${String(CALLOUT)}" style="fill:var(--ink)"/>` +
        `<text x="${num(c.x)}" y="${num(s.losY + c.dy + 4)}" text-anchor="middle" style="font-family:var(--font-sans);font-weight:700;font-size:11px;fill:var(--paper)">${String(c.n)}</text></g>`,
    )
    .join("");
  const first = svg.indexOf('<g data-side="');
  const end = svg.lastIndexOf("</svg>");
  return (
    svg.slice(0, first) +
    under +
    svg.slice(first, end) +
    over +
    marks +
    letters +
    svg.slice(end)
  );
}

const TECH_WORDS: Record<Technique, string> = {
  0: "0 head up on the center",
  1: "1 on the center's shoulder",
  3: "3 on the guard's outside shoulder",
  5: "5 on the tackle's outside shoulder",
  9: "9 outside the tight end",
};

/** A front across the offensive line: each lineman carries his technique number. */
export function frontDiagram(spec: FrontSpec): string {
  const defense = frontDefense(spec);
  const lined = spec.down.map(
    ([tech, side], i) =>
      `${spec.ask === i ? "a lineman, whose technique is asked" : `technique ${String(tech)}`} on the ${side}`,
  );
  const aria =
    `An ${frontKind(spec.down)} front, ${count(spec.down.length, "down lineman", "down linemen")}, ` +
    `${count(spec.backers, "linebacker", "linebackers")} and ${count(BACKS[spec.backs ?? "base"], "defensive back", "defensive backs")}, ` +
    `across the offensive line: ${lined.join("; ")}.` +
    (spec.gaps === true
      ? " The gaps are lettered under the line: A beside the center, B, C, and D outside the tight end."
      : "") +
    " Circles are offensive players, the square is the center, X marks are defenders.";
  return renderDefense(
    defenseScene(offensiveLine(), defense, { gaps: spec.gaps === true }),
    aria,
  );
}

const stand = (role: string, x: number, dy: number, label = ""): Player => ({
  side: "defense",
  role,
  x,
  dy,
  label,
});

/** Named defenses for the full drawings: where the 11 stand before the snap. */
export const ALIGNMENTS = {
  /** A nickel 4-2-5 with both safeties deep: six defenders in the box. */
  light: [
    ...[120, 144, 216, 240].map((x) => stand("DL", x, DOWN)),
    ...[150, 210].map((x) => stand("LB", x, BACKER)),
    ...[30, 330].map((x) => stand("CB", x, -30)),
    stand("NB", 78, -30, "nickel"),
    ...[120, 240].map((x) => stand("S", x, -80)),
  ],
  /** A base 4-3 with both safeties deep: seven in the box. */
  base: [
    ...[120, 144, 216, 240].map((x) => stand("DL", x, DOWN)),
    ...[130, 180, 230].map((x) => stand("LB", x, BACKER)),
    ...[30, 330].map((x) => stand("CB", x, -30)),
    ...[120, 240].map((x) => stand("S", x, -80)),
  ],
  /** A base 4-3 with a safety walked down and one deep: eight in the box. */
  heavy: [
    ...[120, 144, 216, 240].map((x) => stand("DL", x, DOWN)),
    ...[130, 180, 230].map((x) => stand("LB", x, BACKER)),
    ...[30, 330].map((x) => stand("CB", x, -30)),
    stand("S", 180, -26),
    stand("S", 180, -80),
  ],
} satisfies Record<string, Player[]>;

export const COVERAGES = ["0", "1", "2", "3", "4", "6"] as const;
export type Coverage = (typeof COVERAGES)[number];

/** The deep zones of a coverage: shaded across the field behind the deepest defenders. */
const deep = (...bounds: readonly (readonly [number, number, string])[]) =>
  bounds.map(([x0, x1, label], i): Zone => ({
    x: x0,
    dy: -96,
    w: x1 - x0,
    h: 38,
    label,
    tone: i % 2 === 0 ? "blue" : "amber",
  }));

/** The man lines of a coverage: each defender to the receiver he covers in the 2x2 look. */
const man = (
  who: string,
  near: number,
  to: string,
  note: string,
): PathSpec => ({ kind: "man", who, near, to, note });

/** A nickel defense, as it settles for a coverage: the deep zones, and the man lines or rushers. */
export interface Shell {
  readonly defense: readonly Player[];
  readonly zones: readonly Zone[];
  readonly paths: readonly PathSpec[];
}

const FRONT_SIX = [
  ...[120, 144, 216, 240].map((x) => stand("DL", x, DOWN)),
  ...[150, 210].map((x) => stand("LB", x, BACKER)),
];
const nickel = (...backs: readonly Player[]) => [
  ...FRONT_SIX,
  stand("NB", 78, -30, "nickel"),
  ...backs,
];
const corners = [30, 330].map((x) => stand("CB", x, -30));
const safeties = (...spots: readonly (readonly [number, number])[]) =>
  spots.map(([x, dy]) => stand("S", x, dy));
const lines = [
  man("CB", 30, "X", "the left corner covers the left receiver"),
  man("NB", 78, "slot", "the nickel back covers the slot"),
  man("CB", 330, "Z", "the right corner covers the right receiver"),
  man("S", 240, "TE", "a safety covers the tight end"),
];

/** Where the 11 settle in each coverage, against the 2x2 look of `coverageDiagram`. */
export function coverageShell(name: Coverage): Shell {
  const rush = (near: number, x: number): PathSpec => ({
    kind: "rush",
    who: "LB",
    near,
    via: [
      [x, -8],
      [x, 22],
    ],
    note: "a linebacker blitzes",
  });
  switch (name) {
    case "0":
      return {
        defense: nickel(...corners, ...safeties([120, -46], [240, -46])),
        zones: [],
        paths: [
          ...lines,
          man("S", 120, "RB", "the other safety covers the back"),
          rush(150, 170),
          rush(210, 192),
        ],
      };
    case "1":
      return {
        defense: nickel(...corners, ...safeties([180, -80], [240, -46])),
        zones: [],
        paths: [...lines, man("LB", 210, "RB", "a linebacker covers the back")],
      };
    case "2":
      return {
        defense: nickel(...corners, ...safeties([120, -80], [240, -80])),
        zones: deep([6, 176, "1/2"], [184, 354, "1/2"]),
        paths: [],
      };
    case "3":
      return {
        defense: nickel(
          ...[62, 298].map((x) => stand("CB", x, -80)),
          ...safeties([180, -80], [240, -46]),
        ),
        zones: deep([6, 118, "1/3"], [122, 238, "1/3"], [242, 354, "1/3"]),
        paths: [],
      };
    case "4":
      return {
        defense: nickel(
          ...[47, 313].map((x) => stand("CB", x, -80)),
          ...safeties([135, -80], [225, -80]),
        ),
        zones: deep(
          [6, 88, "1/4"],
          [92, 178, "1/4"],
          [182, 268, "1/4"],
          [272, 354, "1/4"],
        ),
        paths: [],
      };
    case "6":
      return {
        defense: nickel(
          stand("CB", 47, -80),
          stand("CB", 330, -30),
          ...safeties([135, -80], [270, -80]),
        ),
        zones: deep([6, 88, "1/4"], [92, 176, "1/4"], [184, 354, "1/2"]),
        paths: [],
      };
  }
}

/** A coverage drawn against a 2x2 look with the quarterback under center, with routes if asked. */
export function coverageDiagram(
  name: Coverage,
  options: { routes?: readonly PathSpec[] } = {},
): string {
  const shell = coverageShell(name);
  return defenseDiagram({
    offense: lookFormation({ backfield: "under", set: "2x2" }),
    defense: shell.defense,
    zones: shell.zones,
    paths: [...shell.paths, ...(options.routes ?? [])],
    title: `Cover ${name}`,
  });
}

/** A drawing of a defense across an offense, with what it does after the snap. */
export interface DefenseDrawing extends SceneOptions {
  /** A personnel code such as "21", drawn plainly, or the players. */
  readonly offense: string | readonly Player[];
  readonly defense: readonly Player[];
}

const ZONE_WORDS: Record<string, string> = {
  "1/2": "a half",
  "1/3": "a third",
  "1/4": "a quarter",
};

const KEY: Record<PathKind, string> = {
  rush: "Red arrows are pass rushers.",
  move: "Blue arrows are defenders who drop or turn in coverage.",
  route: "Black arrows are routes.",
  man: "Dotted lines join a defender to the receiver he covers.",
};

/** What a drawing shows, in words, made from the same data as the picture. */
function describe(s: DefenseScene, notes: readonly string[]): string {
  const on = (side: Player["side"], ...roles: string[]) =>
    s.players.filter((p) => p.side === side && roles.includes(p.role)).length;
  const ends = on("offense", "TE");
  const code = `${String(on("offense", "RB", "FB"))}${String(ends)}`;
  const offense =
    on("offense", "QB") === 0
      ? "The offensive line."
      : `Offense in ${code} personnel: ${describePersonnel(code)}.`;
  const defense = `Defense: ${count(on("defense", "DL"), "lineman", "linemen")}, ${count(on("defense", "LB"), "linebacker", "linebackers")}, ${count(on("defense", "CB", "NB", "S"), "defensive back", "defensive backs")}.`;
  const box =
    s.box === undefined
      ? ""
      : ` ${count(blockers(s.players.filter((p) => p.side === "offense")), "blocker", "blockers")}, ${count(s.box.count, "defender", "defenders")} in the box.`;
  const kinds = [...new Set(s.paths.map((p) => p.kind))];
  const shaded = s.zones ?? [];
  const zones =
    shaded.length === 0
      ? ""
      : ` Shaded deep zones: ${shaded.map((z) => ZONE_WORDS[z.label] ?? z.label).join(", ")}.`;
  const said = notes.map((n) => ` ${n.replace(/^./, (c) => c.toUpperCase())}.`);
  return `${s.title === undefined || box !== "" ? "" : `${s.title}. `}${offense} ${defense}${box}${zones}${kinds.map((k) => ` ${KEY[k]}`).join("")}${said.join("")}${s.callouts.length === 0 ? "" : ` Numbered marks: ${s.callouts.map((c) => `${String(c.n)}, ${c.note}`).join("; ")}.`} Circles are offensive players, the square is the center, X marks are defenders.`;
}

/** An offense and a defense across the line, with a box and paths if asked. */
export function defenseDiagram(drawing: DefenseDrawing): string {
  const offense =
    typeof drawing.offense === "string"
      ? offenseFormation(drawing.offense)
      : drawing.offense;
  const s = defenseScene(offense, drawing.defense, drawing);
  const notes = (drawing.paths ?? []).map((p) => p.note);
  return renderDefense(s, describe(s, notes));
}

export const LEVERAGES = ["inside", "head up", "outside"] as const;
export type Leverage = (typeof LEVERAGES)[number];

/** Where the receiver has room against each leverage: away from the defender. */
const ROOM: Record<Leverage, string> = {
  inside: "room outside",
  "head up": "room either way",
  outside: "room inside",
};

/**
 * Three panels of a receiver near the sideline and a defender across from him: standing on his
 * inside shoulder, head up, or on his outside shoulder. An arrow shows where the receiver has room.
 */
export function leveragePanels(): string {
  const width = WIDTH / LEVERAGES.length;
  const [losY, top] = [52, 8];
  const offset: Record<Leverage, number> = {
    inside: -24,
    "head up": 0,
    outside: 24,
  };
  const panels = LEVERAGES.map((lev, i) => {
    const x0 = i * width;
    const rx = x0 + 68;
    const toward = lev === "inside" ? 100 : 38;
    const arrow: Path = {
      kind: "route",
      player: -1,
      points: [
        [rx, losY + 18],
        [x0 + toward, top + 8],
      ],
    };
    const dx = rx + offset[lev];
    return (
      (i === 0
        ? ""
        : `<line x1="${num(x0)}" y1="0" x2="${num(x0)}" y2="${num(LEV_HEIGHT)}" style="stroke:var(--rule-soft)"/>`) +
      `<line x1="${num(x0 + 6)}" y1="${num(losY)}" x2="${num(x0 + width - 6)}" y2="${num(losY)}" style="stroke:var(--ink);stroke-width:2"/>` +
      `<line x1="${num(x0 + width - 8)}" y1="${num(top)}" x2="${num(x0 + width - 8)}" y2="${num(losY + 40)}" style="stroke:var(--blue);stroke-width:3"/>` +
      `<g data-leverage="${lev}"><circle cx="${num(rx)}" cy="${num(losY + 18)}" r="10" style="fill:var(--paper);stroke:var(--ink);stroke-width:1.5"/>` +
      `<path d="M${num(dx - 6)} ${num(losY - 24)}l12 12m0-12l-12 12" style="fill:none;stroke-linecap:round;stroke-width:2.5;stroke:var(--ink)"/></g>` +
      (lev === "head up" ? "" : drawPath(arrow)) +
      `<text x="${num(x0 + width / 2)}" y="${num(losY + 62)}" text-anchor="middle" style="${SANS};font-size:13px">${lev}</text>` +
      `<text x="${num(x0 + width / 2)}" y="${num(losY + 77)}" text-anchor="middle" style="${QUIET};font-size:11px">${ROOM[lev]}</text>`
    );
  });
  const aria =
    "Leverage, in three panels. A receiver stands near the sideline with a defender across the line from him. " +
    "Inside leverage: the defender is on the receiver's inside shoulder, so the receiver has room outside. " +
    "Head up: the defender is square in front, so the receiver has room either way. " +
    "Outside leverage: the defender is on the receiver's outside shoulder, so the receiver has room inside. " +
    "The sideline is the thick line at the right of each panel.";
  return (
    `<svg viewBox="0 0 ${num(WIDTH)} ${num(LEV_HEIGHT)}" width="${num(WIDTH)}" role="img" aria-label="${esc(aria)}">` +
    `<rect width="${num(WIDTH)}" height="${num(LEV_HEIGHT)}" style="fill:var(--paper-shade);stroke:var(--rule-soft)"/>` +
    panels.join("") +
    "</svg>"
  );
}

/** The technique numbers along the line, with the gap letters under it: a key to the numbers. */
export function techniqueLadder(): string {
  const top = 56;
  const y = top + LINE;
  const numerals = TECHNIQUES.flatMap(
    (tech): { tech: Technique; x: number }[] =>
      tech === 0
        ? [{ tech, x: techniqueX(0, "left") }]
        : (["left", "right"] as const)
            .filter((side) => tech !== 9 || side === "right")
            .map((side) => ({ tech, x: techniqueX(tech, side) })),
  );
  // the 0 stands a step higher: 1, 0 and 1 are only a shoulder apart, and would read as one number
  const marks = numerals
    .map(({ tech, x }) => {
      const rise = tech === 0 ? 16 : 0;
      return (
        `<line x1="${num(x)}" y1="${num(top - 8 - rise)}" x2="${num(x)}" y2="${num(top)}" style="stroke:var(--ink);stroke-width:1.5"/>` +
        `<text data-technique="${String(tech)}" x="${num(x)}" y="${num(top - 12 - rise)}" text-anchor="middle" style="font-family:var(--font-sans);font-weight:700;font-size:16px">${String(tech)}</text>`
      );
    })
    .join("");
  const wide = techniqueX(9, "right", true);
  const wideMark =
    `<line x1="${num(wide)}" y1="${num(top - 22)}" x2="${num(wide)}" y2="${num(top)}" style="stroke:var(--blue);stroke-width:1.5;stroke-dasharray:3 2"/>` +
    `<text x="${num(wide)}" y="${num(top - 26)}" text-anchor="end" style="font-family:var(--font-sans);font-weight:700;font-size:12px;fill:var(--blue)">wide 9</text>`;
  const line = defenseScene(offensiveLine(), [], { gaps: true });
  const bodies = line.players
    .map((p) =>
      p.role === "C"
        ? `<rect x="${num(p.x - 10)}" y="${num(y - 10)}" width="20" height="20" style="fill:var(--paper);stroke:var(--ink);stroke-width:1.5"/>`
        : `<circle cx="${num(p.x)}" cy="${num(y)}" r="10" style="fill:var(--paper);stroke:var(--ink);stroke-width:1.5"/>` +
          (p.label === ""
            ? ""
            : `<text x="${num(p.x)}" y="${num(y + 4)}" text-anchor="middle" style="font-family:var(--font-sans);font-weight:700;font-size:11px">${esc(p.label)}</text>`),
    )
    .join("");
  const letters = line.gaps
    .map(
      (g) =>
        `<text data-gap="${g.letter}" x="${num(g.x)}" y="${num(top + GAP_Y)}" text-anchor="middle" style="${QUIET};font-size:13px;font-weight:700">${g.letter}</text>`,
    )
    .join("");
  const height = top + GAP_Y + 8;
  const aria =
    `Technique numbers along the offensive line, with the gaps under it: ${TECHNIQUES.map((t) => TECH_WORDS[t]).join("; ")}. ` +
    "A wide 9 stands well outside the tight end. The gaps are A beside the center, B between guard and tackle, C between tackle and tight end, D outside the tight end.";
  return (
    `<svg viewBox="0 0 ${num(WIDTH)} ${num(height)}" width="${num(WIDTH)}" role="img" aria-label="${esc(aria)}">` +
    `<rect width="${num(WIDTH)}" height="${num(height)}" style="fill:var(--paper-shade);stroke:var(--rule-soft)"/>` +
    `<line x1="0" y1="${num(top)}" x2="${num(WIDTH)}" y2="${num(top)}" style="stroke:var(--ink);stroke-width:2"/>` +
    marks +
    wideMark +
    bodies +
    letters +
    "</svg>"
  );
}
