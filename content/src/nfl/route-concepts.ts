/**
 * The routes of session 7: the eight basic routes in a chart, and the six concepts built from
 * them. A route is drawn from its receiver, in a lane of its own.
 */
import { renderScene, type Arrow, type Player, type Scene } from "./diagrams";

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
