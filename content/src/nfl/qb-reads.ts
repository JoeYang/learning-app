/**
 * What the quarterback does after the snap, drawn for sessions 12 and 13 of the NFL course: his
 * drop (the footsteps back from the center, and the moment the ball comes out), the read option
 * (the give and the keep from one point, with the end he reads) and the run-pass option. A deck is
 * one document: no `id` and no `<marker>`, and colours inline, as in `diagrams.ts`.
 */
import {
  INK,
  LINE,
  SANS,
  WIDTH,
  at,
  describeField,
  drawPlayer,
  fieldDiagram,
  renderScene,
  scene,
  type FieldSpec,
} from "./diagrams";
import { RUN_PLAYS, block, path } from "./offense-plays";
import { esc, num, type Pt } from "../course/svg";

export const DROPS = ["3-step", "5-step", "7-step", "shotgun"] as const;
export type DropName = (typeof DROPS)[number];

/** A footstep of a drop, from the middle of the center: `dx` across, `dy` down from the line. */
export interface Footstep {
  readonly n: number;
  readonly dx: number;
  readonly dy: number;
}

export interface Drop {
  readonly name: DropName;
  /** Where he starts: `x` is 0, `dy` is the depth the formations draw him at. */
  readonly qb: { readonly x: number; readonly dy: number };
  readonly steps: readonly Footstep[];
}

/** How far a step takes him back, and how far each foot is to a side of the line he runs on. */
const STEP = 19;
const SWAY = 5;
const FOOT = 7.5;
const UNDER_CENTER = 37;
const SHOTGUN = 83;
/** Rough: from the shotgun he starts about where a short drop ends, so a step or two will do. */
const STEPS: Record<DropName, number> = {
  "3-step": 3,
  "5-step": 5,
  "7-step": 7,
  shotgun: 2,
};

export function drop(name: DropName): Drop {
  if (!Object.hasOwn(STEPS, name)) {
    throw new RangeError(`no drop named ${name}`);
  }
  const steps = STEPS[name];
  const start = name === "shotgun" ? SHOTGUN : UNDER_CENTER;
  return {
    name,
    qb: { x: 0, dy: start },
    steps: Array.from({ length: steps }, (_, i) => ({
      n: i + 1,
      dx: i % 2 === 0 ? -SWAY : SWAY,
      dy: start + STEP * (i + 1),
    })),
  };
}

const TITLE: Record<DropName, string> = {
  "3-step": "3 steps",
  "5-step": "5 steps",
  "7-step": "7 steps",
  shotgun: "shotgun",
};

function drawStep(x: number, y: number, n: number, last: boolean): string {
  const style = last
    ? "fill:var(--amber-tint);stroke:var(--amber);stroke-width:2.5"
    : `fill:var(--paper);${INK}`;
  return (
    `<g data-step="${String(n)}"${last ? ' data-ball="out"' : ""}>` +
    `<circle cx="${num(x)}" cy="${num(y)}" r="${String(FOOT)}" style="${style}"/>` +
    `<text x="${num(x)}" y="${num(y + 3.5)}" text-anchor="middle" style="${SANS};font-size:10px;fill:var(--ink)">${String(n)}</text>` +
    (last
      ? `<text x="${num(x)}" y="${num(y + FOOT + 13)}" text-anchor="middle" style="${SANS};font-size:11px;fill:var(--ink)">ball out</text>`
      : "") +
    "</g>"
  );
}

/**
 * One to four drops side by side, each from behind the center and two guards: the quarterback,
 * then a numbered footprint for each step back, the last one marked where the ball comes out.
 */
export function dropStrip(names: readonly DropName[]): string {
  if (names.length < 1 || names.length > 4) {
    throw new RangeError("the strip takes one to four drops");
  }
  const drops = names.map(drop);
  const width = WIDTH / drops.length;
  const losY = 20;
  const deepest = Math.max(...drops.map((d) => d.steps.at(-1)?.dy ?? 0));
  const height = losY + deepest + FOOT + 13 + 24;
  const panels = drops.map((d, i) => {
    const mid = (i + 0.5) * width;
    const line = [-24, 24].map((dx) => at("offense", "OL", mid + dx, LINE));
    const players = [
      ...line,
      at("offense", "C", mid, LINE),
      at("offense", "QB", mid, d.qb.dy, "QB"),
    ];
    const last = d.steps.length;
    return (
      `<g data-drop="${d.name}">` +
      (i === 0
        ? ""
        : `<line x1="${num(i * width)}" y1="0" x2="${num(i * width)}" y2="${num(height)}" style="stroke:var(--rule-soft)"/>`) +
      `<line x1="${num(i * width + 6)}" y1="${num(losY)}" x2="${num((i + 1) * width - 6)}" y2="${num(losY)}" style="stroke:var(--ink);stroke-width:2"/>` +
      players.map((p) => drawPlayer(p, losY)).join("") +
      d.steps
        .map((s) => drawStep(mid + s.dx, losY + s.dy, s.n, s.n === last))
        .join("") +
      `<text x="${num(mid)}" y="${num(height - 8)}" text-anchor="middle" style="${SANS};font-size:12px;fill:var(--ink)">${esc(TITLE[d.name])}</text>` +
      "</g>"
    );
  });
  const said = drops.map((d) => {
    const n = d.steps.length;
    const from =
      d.name === "shotgun"
        ? "starts well back"
        : "starts right behind the center";
    return `${TITLE[d.name]}: the quarterback ${from} and takes ${String(n)} ${n === 1 ? "step" : "steps"} back.`;
  });
  const aria = `The drop of a quarterback, side by side, each behind the center and two guards, with a numbered footprint for each step back. ${said.join(" ")} In each, the ball comes out as the last foot lands.`;
  return (
    `<svg viewBox="0 0 ${num(WIDTH)} ${num(height)}" width="${num(WIDTH)}" role="img" aria-label="${esc(aria)}">` +
    `<rect width="${num(WIDTH)}" height="${num(height)}" style="fill:var(--paper-shade);stroke:var(--rule-soft)"/>` +
    panels.join("") +
    "</svg>"
  );
}

/** Where the quarterback and the back meet in the read option: [x, down from the line of scrimmage]. */
export const MESH: Pt = [196, 58];

/**
 * Two points around `p`, on a line along `d`, so that a path bent through them as `stroke` does
 * passes exactly through `p` (it goes through the midpoint of two points in a row), heading `d`.
 */
const through = (p: Pt, [dx, dy]: Pt): Pt[] => [
  [p[0] - dx * 6, p[1] - dy * 6],
  [p[0] + dx * 6, p[1] + dy * 6],
];

/** After the mesh: the keep runs around the end on the left, the give to the right behind the blocks. */
const KEEP: readonly Pt[] = [
  ...through(MESH, [-0.45, -0.9]),
  [140, 28],
  [92, 4],
  [80, -34],
];
const GIVE: readonly Pt[] = [
  ...through(MESH, [0.45, -0.9]),
  [250, 36],
  [292, 8],
  [302, -30],
];

const keep = (fake: boolean) =>
  path(
    ["QB"],
    KEEP,
    fake
      ? "the quarterback meets the back at the mesh, then fakes the keep"
      : "the quarterback meets the back at the mesh, then pulls the ball and runs around the end",
    { label: fake ? "fake" : "keep", ...(fake ? { dotted: true } : {}) },
  );
const give = (fake: boolean) =>
  path(
    ["RB"],
    GIVE,
    fake
      ? "the back meets the quarterback at the mesh, then runs to the right with no ball: a fake"
      : "the back meets the quarterback at the mesh, then takes the ball to the right, behind the blocks",
    { label: fake ? "fake" : "give", ...(fake ? { dotted: true } : {}) },
  );

/** The line blocks as on outside zone, in three doubles; the end on the left is not blocked. */
const ZONE_BLOCKS = RUN_PLAYS["outside zone"].arrows.slice(0, 6);
const READ_BASE = {
  backfield: "shotgun",
  set: "2x2",
  defense: "base",
  // the picture is the line, the two backs and the four linemen: no receivers, no second level
  omit: ["CB", "S", "WR", "LB"],
  room: 14,
} as const satisfies FieldSpec;
const END = { who: "DL", near: 112 } as const;
const ringed = [
  { ...END, note: "the defensive end on the left, whom no one blocks" },
];
const tag = (text: string) => [{ ...END, side: "defense", text }] as const;

/** The read option: the two paths from the mesh, and the end the quarterback reads. */
export const READS = {
  /** Both paths, from one point. */
  read: {
    ...READ_BASE,
    arrows: [...ZONE_BLOCKS, keep(false), give(false)],
    rings: ringed,
    tags: tag("READ"),
  },
  /** The end crashes inside, toward the back: the quarterback keeps. */
  crash: {
    ...READ_BASE,
    arrows: [
      ...ZONE_BLOCKS,
      path(
        ["DL", 112],
        [[132, -2]],
        "the end crashes inside, toward the back",
        { side: "defense" },
      ),
      keep(false),
      give(true),
    ],
    rings: ringed,
    tags: tag("crash"),
  },
  /** The end stays wide: the quarterback gives. */
  wide: {
    ...READ_BASE,
    arrows: [...ZONE_BLOCKS, keep(true), give(false)],
    rings: ringed,
    tags: tag("wide"),
  },
} as const satisfies Record<string, FieldSpec>;

export type ReadName = keyof typeof READS;

/** A read option as a drawing, with a dot at the mesh, where the two paths start. */
export function readOption(name: ReadName): string {
  if (!Object.hasOwn(READS, name)) {
    throw new RangeError(`no read option named ${name}`);
  }
  const spec: FieldSpec = READS[name];
  const s = scene(spec);
  const said = `${describeField(spec)} The two paths cross at the mesh, the dot, and split there.`;
  const dot = `<circle data-mesh="" cx="${num(MESH[0])}" cy="${num(s.losY + MESH[1])}" r="5" style="fill:var(--amber);stroke:var(--paper);stroke-width:1.5"/>`;
  return renderScene(s, said).replace(/<\/svg>$/, `${dot}</svg>`);
}

/** The five linemen each block one defender, the back runs right, and the slot throws behind the read. */
const blocks = (backer: number) => [
  block(["OL", 132], ["DL", 112], "the left tackle blocks the left end"),
  block(["OL", 156], ["DL", 160], "the left guard blocks the left tackle"),
  block(["C"], ["LB", backer], "the center climbs and blocks a linebacker"),
  block(["OL", 204], ["DL", 200], "the right guard blocks the right tackle"),
  block(["OL", 228], ["DL", 248], "the right tackle blocks the right end"),
];
const RPO_RUN = path(
  ["RB"],
  [
    [240, 62],
    [262, 30],
    [286, -2],
  ],
  "the back runs to the right, behind the blocks",
  { label: "run" },
);
const RPO_BASE = {
  backfield: "shotgun",
  set: "2x2",
  omit: ["CB", "S", "TE"],
  room: 14,
} as const satisfies FieldSpec;

/** The run-pass option: run blocks, and one pass route behind the one defender no one blocks. */
export const RPOS = {
  /** A linebacker on the left is read; the slot runs a route behind him. */
  linebacker: {
    ...RPO_BASE,
    defense: "base",
    omit: [...RPO_BASE.omit, "LB@250"],
    arrows: [
      ...blocks(180),
      RPO_RUN,
      path(
        ["slot"],
        [
          [68, -50],
          [76, -88],
          [140, -96],
        ],
        "the slot receiver runs up the left, then in behind the linebacker, to catch a throw",
        { label: "throw" },
      ),
    ],
    rings: [
      {
        who: "LB",
        near: 110,
        note: "the linebacker on the left, whom no one blocks and who is read",
      },
    ],
  },
  /** The nickel back over the slot is read; the slot runs a route behind him. */
  nickel: {
    ...RPO_BASE,
    defense: "nickel",
    shade: "left",
    omit: [...RPO_BASE.omit, "LB@121"],
    // his name is left off, so that the route has room above him
    tags: [{ who: "NB", side: "defense", near: 78, text: "" }],
    arrows: [
      ...blocks(191),
      RPO_RUN,
      path(
        ["slot"],
        [
          [52, -30],
          [58, -72],
          [118, -78],
        ],
        "the slot receiver runs up the left, then in behind the nickel back, to catch a throw",
        { label: "throw" },
      ),
    ],
    rings: [
      {
        who: "NB",
        near: 78,
        note: "the nickel back over the slot, whom no one blocks and who is read",
      },
    ],
  },
} as const satisfies Record<string, FieldSpec>;

export type RpoName = keyof typeof RPOS;

/** An RPO reads one defender whom no one blocks, and no defender has two blockers. */
export function checkRpo(spec: FieldSpec): void {
  const s = scene(spec);
  const read = s.rings ?? [];
  if (read.length !== 1) {
    throw new RangeError("an RPO reads one defender: ring him");
  }
  const targets = (s.arrows ?? []).flatMap((a) =>
    a.end === "bar" && a.target !== undefined ? [a.target] : [],
  );
  if (targets.includes(read[0] ?? -1)) {
    throw new RangeError("the defender an RPO reads must not be blocked");
  }
  if (new Set(targets).size !== targets.length) {
    throw new RangeError(
      "a defender has two blockers: an RPO blocks one on one",
    );
  }
}

/** An RPO as a drawing. */
export function rpo(name: RpoName): string {
  if (!Object.hasOwn(RPOS, name)) {
    throw new RangeError(`no RPO named ${name}`);
  }
  const spec: FieldSpec = RPOS[name];
  checkRpo(spec);
  return fieldDiagram(spec);
}
