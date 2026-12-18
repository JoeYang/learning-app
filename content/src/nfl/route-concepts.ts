/**
 * The routes of session 7: the eight basic routes in a chart, and the six concepts built from
 * them. A concept puts one defender in a bind, so each drawing rings that defender. A route is
 * drawn from its receiver, and a receiver who starts on the line goes around the corner who
 * stands over him, so no stem runs through a defender's mark.
 */
import {
  renderScene,
  type Arrow,
  type FieldSpec,
  type Player,
  type Scene,
  type Zone,
  fieldDiagram,
} from "./diagrams";
import { path, turn } from "./offense-plays";

type Pt = readonly [number, number];

/**
 * The routes of the chart, for a receiver at the middle of his lane: where it starts, as `from`
 * across the lane, then the points as [across the lane, depth down from the line of scrimmage].
 * Depth is negative: toward the defense. Out is to the right.
 */
const TREE = {
  flat: { from: -20, via: [[20, 2]], words: "a short run to the sideline" },
  slant: {
    from: 16,
    via: [[-20, -30]],
    words: "a quick diagonal toward the middle",
  },
  out: {
    from: -18,
    via: [
      [-18, -40],
      [18, -40],
    ],
    words: "up, then a sharp turn to the sideline",
  },
  hitch: {
    from: 0,
    via: [
      [0, -38],
      [-10, -14],
    ],
    words: "up about five yards, then back toward the quarterback",
  },
  dig: {
    from: 22,
    via: [
      [22, -64],
      [-22, -64],
    ],
    words: "up about ten yards, then across the field",
  },
  corner: {
    from: -18,
    via: [
      [-18, -56],
      [18, -92],
    ],
    words: "up, then a diagonal toward the corner of the field",
  },
  post: {
    from: 18,
    via: [
      [18, -56],
      [-18, -92],
    ],
    words: "up, then a diagonal toward the goal post",
  },
  go: { from: 0, via: [[0, -92]], words: "straight up the field" },
} as const satisfies Record<
  string,
  { from: number; via: readonly Pt[]; words: string }
>;

export type RouteName = keyof typeof TREE;
/** The two charts of the routes, four in each. */
export const CHARTS: readonly (readonly RouteName[])[] = [
  ["flat", "slant", "out", "hitch"],
  ["dig", "corner", "post", "go"],
];

/** A chart: each route from its own receiver, in a lane of its own, named under him. */
export function routeChart(names: readonly RouteName[]): string {
  if (names.length < 1 || names.length > 4) {
    throw new RangeError("a chart takes one to four routes");
  }
  const lane = 360 / 4;
  const losY = 108;
  const spots = names.map((name, i) => {
    const t = TREE[name];
    const mid = lane * (i + 0.5);
    return { name, t, mid, p: { x: mid + t.from, dy: 13 } };
  });
  const players: Player[] = spots.map(({ name, p }) => ({
    side: "offense",
    role: "WR",
    x: p.x,
    dy: p.dy,
    label: name,
  }));
  const arrows: Arrow[] = spots.map(({ t, mid, p }, player) => ({
    player,
    motion: false,
    points: [
      [p.x, losY + p.dy],
      ...t.via.map(([x, dy]): Pt => [mid + x, losY + dy]),
    ],
  }));
  const s: Scene = { height: losY + 44, losY, legend: false, players, arrows };
  const said = spots.map(({ name, t }) => `${name}: ${t.words}`).join(". ");
  return renderScene(
    s,
    `The routes ${names.join(", ")}, each run by a receiver standing on the line, and drawn going toward the defense. ${said}.`,
  );
}

/** A route of a concept, for a receiver, with the points as [x, down from the line]. */
const route = (who: string, via: readonly Pt[], note: string, near?: number) =>
  path(near === undefined ? [who] : [who, near], via, note);

/** Only the receivers and the defense are drawn: the routes are the point, and it saves a slide its height. */
const PART = { omit: ["QB", "RB"] } as const;

/** The concepts, drawn on the right of the field unless the formation is turned. */
export const CONCEPTS = {
  smash: {
    ...PART,
    set: "2x2",
    mirror: true,
    defense: "base",
    room: 14,
    rings: [{ who: "CB", near: 330, note: "the cornerback on the right" }],
    arrows: [
      route(
        "X",
        [
          [330, -24],
          [322, -4],
        ],
        "the outside receiver runs a hitch: up, then back",
      ),
      route(
        "slot",
        [
          [282, -76],
          [318, -92],
        ],
        "the slot receiver runs a corner behind it",
      ),
    ],
  },
  flood: {
    ...PART,
    set: "3x1",
    defense: "base",
    room: 14,
    rings: [
      {
        who: "CB",
        near: 330,
        note: "the cornerback, who has the flat and the corner to cover",
      },
    ],
    arrows: [
      route(
        "X",
        [
          [346, -20],
          [346, -88],
        ],
        "the outside receiver runs deep",
      ),
      route(
        "slot",
        [
          [294, -22],
          [326, -22],
        ],
        "the middle receiver runs an out",
        294,
      ),
      route("slot", [[300, 2]], "the inside receiver runs to the flat", 258),
    ],
  },
  mesh: {
    ...PART,
    set: "2x2",
    defense: "nickel",
    room: 14,
    // his name is left off, so that the picture is not taller by a word
    tags: [{ who: "NB", side: "defense", near: 78, text: "" }],
    rings: [
      { who: "NB", near: 78, note: "the nickel back" },
      { who: "LB", near: 250, note: "the linebacker on the right" },
    ],
    arrows: [
      route(
        "slot",
        [
          [130, -2],
          [262, -6],
        ],
        "the slot receiver crosses to the right, shallow",
      ),
      route(
        "TE",
        [
          [226, -12],
          [104, -14],
        ],
        "the tight end crosses to the left, shallow, passing close to him",
      ),
    ],
  },
  drive: {
    ...PART,
    set: "2x2",
    defense: "base",
    room: 14,
    rings: [{ who: "LB", near: 180, note: "the middle linebacker" }],
    arrows: [
      route(
        "Z",
        [
          [262, -4],
          [150, -8],
        ],
        "the receiver on the right runs a shallow cross",
      ),
      route(
        "slot",
        [
          [78, -77],
          [160, -77],
        ],
        "the slot receiver runs a dig over it",
      ),
    ],
  },
  dagger: {
    ...PART,
    set: "2x2",
    defense: "base",
    room: 14,
    rings: [
      { who: "S", near: 120, note: "the safety on the left" },
      { who: "LB", near: 180, note: "the middle linebacker" },
    ],
    arrows: [
      route(
        "slot",
        [[78, -92]],
        "the slot receiver runs a seam route straight up",
      ),
      route(
        "TE",
        [
          [268, -20],
          [268, -77],
          [100, -77],
        ],
        "the tight end runs a dig under it",
      ),
    ],
  },
  /** Smash from trips to the left, for a question: a new alignment, with the inner receiver not running. */
  "smash trips": {
    ...PART,
    set: "3x1",
    mirror: true,
    defense: "base",
    room: 14,
    rings: [{ who: "CB", near: 30, note: "the cornerback on the left" }],
    arrows: [
      route(
        "X",
        [
          [30, -24],
          [38, -4],
        ],
        "the outside receiver runs a hitch: up, then back",
      ),
      route(
        "slot",
        [
          [66, -76],
          [34, -92],
        ],
        "the middle receiver runs a corner behind it",
        66,
      ),
    ],
  },
  /** Mesh from trips, for a question: the single tight end and the inner receiver of the three cross. */
  "mesh trips": {
    ...PART,
    set: "3x1",
    defense: "base",
    room: 14,
    rings: [
      { who: "LB", near: 110, note: "the linebacker on the left" },
      { who: "LB", near: 250, note: "the linebacker on the right" },
    ],
    arrows: [
      route(
        "TE",
        [
          [150, -14],
          [262, -18],
        ],
        "the tight end crosses to the right, shallow",
      ),
      route(
        "slot",
        [
          [226, -8],
          [104, -6],
        ],
        "the inner receiver crosses to the left, shallow, passing close to him",
        258,
      ),
    ],
  },
  /** Yankee: a deep post and a deep cross, off a play fake, with the tight end kept in to block. */
  yankee: {
    backfield: "I",
    defense: "base",
    room: 14,
    rings: [{ who: "S", near: 240, note: "the deep safety on the right" }],
    arrows: [
      path(
        ["RB"],
        [
          [236, 70],
          [270, 40],
        ],
        "the back fakes a run to the right",
        { dotted: true },
      ),
      {
        who: "TE",
        via: [],
        to: { who: "DL", near: 248 },
        note: "the tight end stays in and blocks the end",
      },
      route(
        "Z",
        [
          [346, -18],
          [346, -64],
          [300, -92],
        ],
        "the receiver on the right runs a deep post",
      ),
      route(
        "X",
        [
          [44, -34],
          [60, -77],
          [230, -77],
        ],
        "the receiver on the left runs a deep crossing route",
      ),
    ],
  },
} as const satisfies Record<string, FieldSpec>;

export type Concept = keyof typeof CONCEPTS;

/** The options of a drawing of a concept. */
export interface ConceptOptions {
  /** Turned around, left for right. */
  readonly around?: boolean;
  /** Against another defense; the rings go, since they name defenders of the first. */
  readonly defense?: "base" | "nickel" | "dime";
  /** Leave the ring out, for a question that asks who is targeted. */
  readonly ring?: boolean;
  readonly zones?: readonly Zone[];
  readonly title?: string;
}

/** A concept drawn with its title, and the defender it targets ringed. */
export function concept(name: Concept, options: ConceptOptions = {}): string {
  const base: FieldSpec = CONCEPTS[name];
  const keep = options.ring !== false && options.defense === undefined;
  const { rings, tags, ...bare } = base;
  const spec: FieldSpec = {
    ...bare,
    ...(keep && rings !== undefined ? { rings } : {}),
    ...(options.defense === undefined && tags !== undefined ? { tags } : {}),
    ...(options.defense === undefined ? {} : { defense: options.defense }),
    ...(options.zones === undefined ? {} : { zones: options.zones }),
    ...(options.title === "" ? {} : { title: options.title ?? name }),
  };
  return fieldDiagram(options.around === true ? turn(spec) : spec);
}
