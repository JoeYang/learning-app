/**
 * The plays of the offense, drawn for sessions 5 to 8 of the NFL course: how a run is blocked,
 * the fake and the boot, the route concepts, and pass protection. Each play is a `FieldSpec` of
 * `diagrams.ts`, so it is checked and described the same way: a block starts at an offensive
 * player and ends at a defender, and a play shows only the part of the formation that it is about.
 */
import {
  WIDTH,
  fieldDiagram,
  renderScene,
  scene,
  type ArrowSpec,
  type FieldSpec,
} from "./diagrams";

type Pt = readonly [number, number];
/** A player by his label or role, and the x he stands at when two share the name. */
type Who = readonly [who: string, near?: number];

/** A defense that shows the box: no corners, safeties or receivers, with room for a block. */
export const BOX = {
  defense: "base",
  shade: "right",
  room: 18,
  omit: ["CB", "S", "WR"],
} as const satisfies FieldSpec;

const ref = ([who, near]: Who) => ({
  who,
  ...(near === undefined ? {} : { near }),
});

/** A block: from one of ours to a defender, after any bends in the path. */
export function block(
  from: Who,
  to: Who,
  note: string,
  via: readonly Pt[] = [],
  extra: Partial<ArrowSpec> = {},
): ArrowSpec {
  return { ...ref(from), via, to: ref(to), note, ...extra };
}

/** A path, with a head, for a back or a receiver. */
export function path(
  from: Who,
  via: readonly Pt[],
  note: string,
  extra: Partial<ArrowSpec> = {},
): ArrowSpec {
  return { ...ref(from), via, note, ...extra };
}

const flip = (x: number) => WIDTH - x;
const flipRef = <T extends { near?: number }>(r: T): T =>
  r.near === undefined ? r : { ...r, near: flip(r.near) };

/** A drawing turned around, left for right: the players, the arrows, the rings and the zones. */
export function turn(spec: FieldSpec): FieldSpec {
  const { arrows, rings, tags, zones, shade, ...rest } = spec;
  return {
    ...rest,
    mirror: spec.mirror !== true,
    ...(shade === undefined
      ? {}
      : { shade: shade === "left" ? "right" : "left" }),
    ...(arrows === undefined
      ? {}
      : {
          arrows: arrows.map((a) => ({
            ...flipRef(a),
            via: a.via.map(([x, dy]): Pt => [flip(x), dy]),
            ...(a.to === undefined ? {} : { to: flipRef(a.to) }),
          })),
        }),
    ...(rings === undefined ? {} : { rings: rings.map(flipRef) }),
    ...(tags === undefined ? {} : { tags: tags.map(flipRef) }),
    ...(zones === undefined
      ? {}
      : { zones: zones.map((z) => ({ ...z, x: WIDTH - z.x - z.w })) }),
  };
}

/** The plays of session 5, drawn with the play going to the right. */
export const RUN_PLAYS = {
  /** Outside zone: everyone steps right, in three doubles, and the center climbs to a linebacker. */
  "outside zone": {
    ...BOX,
    backfield: "I",
    arrows: [
      block(
        ["OL", 132],
        ["DL", 160],
        "the left tackle blocks the left defensive tackle",
      ),
      block(
        ["OL", 156],
        ["DL", 160],
        "the left guard joins him: a double team",
      ),
      block(
        ["C"],
        ["DL", 200],
        "the center doubles the right defensive tackle",
      ),
      block(["OL", 204], ["DL", 200], "with the right guard"),
      block(
        ["OL", 228],
        ["DL", 248],
        "the right tackle doubles the right defensive end",
      ),
      block(["TE"], ["DL", 248], "with the tight end"),
      block(
        ["C"],
        ["LB", 204],
        "then the center climbs to the middle linebacker",
        [[180, -34]],
        { dotted: true },
      ),
    ],
  },
  /** The back's three choices, from the shotgun, at the first defender outside the tight end. */
  "bang bend bounce": {
    ...BOX,
    // the ends are left out: the picture is the back and the one defender he reads
    omit: [...BOX.omit, "DL"],
    backfield: "shotgun",
    set: "2x2",
    rings: [
      {
        who: "LB",
        near: 274,
        note: "the first defender outside the tight end",
      },
    ],
    arrows: [
      path(
        ["RB"],
        [
          [246, 60],
          [268, 32],
          [300, 4],
          [314, -52],
        ],
        "bounce: the back takes it outside",
        { label: "bounce" },
      ),
      path(
        ["RB"],
        [
          [246, 60],
          [268, 32],
          [248, -34],
        ],
        "bang: he cuts up inside",
        { label: "bang" },
      ),
      path(
        ["RB"],
        [
          [246, 60],
          [250, 40],
          [204, 30],
          [182, -34],
        ],
        "bend: he cuts back across",
        { label: "bend" },
      ),
    ],
  },
  /** Split zone: the fullback crosses the formation at the snap to block the backside end. */
  "split zone": {
    ...BOX,
    backfield: "offset",
    rings: [{ who: "DL", near: 112, note: "the backside defensive end" }],
    arrows: [
      block(
        ["FB"],
        ["DL", 112],
        "the fullback crosses behind the line and blocks the backside end",
        [
          [150, 48],
          [96, 24],
        ],
      ),
      path(
        ["RB"],
        [
          [232, 66],
          [270, 20],
          [276, -40],
        ],
        "the back runs to the right",
      ),
    ],
  },
  /** Power: the backside guard pulls and leads through the hole. */
  power: {
    ...BOX,
    backfield: "pistol",
    set: "2x2",
    arrows: [
      block(
        ["OL", 132],
        ["DL", 112],
        "the left tackle blocks the left defensive end",
      ),
      block(["C"], ["DL", 160], "the center blocks the left defensive tackle"),
      block(
        ["OL", 204],
        ["DL", 200],
        "the right guard blocks the right defensive tackle",
      ),
      block(["OL", 228], ["DL", 200], "the right tackle doubles him"),
      block(
        ["TE"],
        ["DL", 248],
        "the tight end blocks the right defensive end",
      ),
      block(
        ["OL", 156],
        ["LB", 274],
        "the left guard pulls behind the line, around the tight end, and blocks the outside linebacker",
        [
          [172, 32],
          [262, 32],
          [276, 14],
          [276, -24],
        ],
      ),
    ],
  },
  /** Trap: a defender is let through, and the pulling guard blocks him from the side. */
  trap: {
    ...BOX,
    backfield: "shotgun",
    set: "2x2",
    arrows: [
      block(
        ["OL", 132],
        ["DL", 112],
        "the left tackle blocks the left defensive end",
      ),
      block(["C"], ["DL", 160], "the center blocks the left defensive tackle"),
      block(
        ["OL", 228],
        ["DL", 248],
        "the right tackle blocks the right defensive end",
      ),
      block(
        ["TE"],
        ["LB", 274],
        "the tight end goes past the end to the outside linebacker",
      ),
      block(
        ["OL", 156],
        ["DL", 200],
        "the left guard pulls and blocks the right defensive tackle from the side, whom the right guard let through",
        [
          [170, 34],
          [192, 30],
        ],
      ),
    ],
  },
  /** A cutback, as we draw it: the linebackers run to the outside and the back cuts back behind them. */
  cutback: {
    ...BOX,
    backfield: "shotgun",
    set: "2x2",
    arrows: [
      ...[134, 204, 274].map((x) =>
        path(
          ["LB", x],
          [[x + 36, -64]],
          "a linebacker runs hard to the outside",
          {
            side: "defense",
          },
        ),
      ),
      path(
        ["RB"],
        [
          [246, 60],
          [250, 40],
          [204, 30],
          [182, -34],
        ],
        "the back plants and cuts back across the field, through the gap they left",
      ),
    ],
  },
} as const satisfies Record<string, FieldSpec>;

export type RunPlay = keyof typeof RUN_PLAYS;

/** A play of session 5 as a drawing; `around` turns it left for right. */
export function run(
  name: RunPlay,
  options: { around?: boolean; title?: string } = {},
): string {
  const spec: FieldSpec = {
    ...RUN_PLAYS[name],
    ...(options.title === undefined ? {} : { title: options.title }),
  };
  return fieldDiagram(options.around === true ? turn(spec) : spec);
}

/** Left to right, the gaps along a line with a tight end on each end: D, C, B, A, A, B, C, D. */
const GAPS = ["D", "C", "B", "A", "A", "B", "C", "D"] as const;
const LANES = [84, 108, 132, 156, 180, 204, 228, 252] as const;

/**
 * The gaps between the offensive linemen, as shaded lanes above the line: A between center and
 * guard, B between guard and tackle, C between tackle and tight end, D outside the tight end.
 * `ask` names one lane "?" and shades only it, for a question: it is drawn on another formation
 * (an I with one tight end, on the left), so it is a new picture, and the lane is one of the four
 * on his side, counted from the outside in: 0 is outside the tight end, 3 is center and guard.
 */
export function gaps(ask?: number): string {
  if (ask !== undefined && (ask < 0 || ask > 3)) {
    throw new RangeError(
      `there is no lane ${String(ask)} beside the tight end`,
    );
  }
  const spec: FieldSpec = {
    ...(ask === undefined
      ? { offense: "12" }
      : { backfield: "I", mirror: true }),
    room: 34,
    zones: LANES.flatMap((x, i) =>
      ask !== undefined && ask !== i
        ? []
        : [
            {
              x,
              dy: -42,
              w: 24,
              h: 40,
              label: ask === undefined ? (GAPS[i] ?? "") : "?",
              tone: i % 2 === 0 ? ("blue" as const) : ("amber" as const),
            },
          ],
    ),
  };
  const said =
    "The gaps along the offensive line, with a tight end on each end. From the outside in on each side: D, C, B, A, then the center, then A, B, C, D. A is between the center and a guard, B between a guard and a tackle, C between a tackle and a tight end, and D outside the tight end.";
  const asked =
    "The offensive line in an I formation, with a tight end on the left, and one gap beside him shaded and marked with a question mark.";
  return renderScene(scene(spec), ask === undefined ? said : asked);
}
