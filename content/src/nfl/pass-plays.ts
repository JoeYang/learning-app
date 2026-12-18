/**
 * The pass plays of sessions 6 and 7: the fake and the boot, then the route concepts. Like the runs
 * of `offense-plays.ts`, each is a `FieldSpec`, drawn with the play going to the right unless the
 * play is a boot, which goes to the left, away from the fake.
 */
import { fieldDiagram, type FieldSpec } from "./diagrams";
import { BOX, RUN_PLAYS, block, path, turn } from "./offense-plays";

/** The back runs toward the tight end, as on outside zone; with `dotted` it is the fake. */
const RUN = path(
  ["RB"],
  [
    [236, 70],
    [270, 40],
  ],
  "the back runs to the right, with the ball",
);
const FAKE = path(
  ["RB"],
  [
    [236, 70],
    [270, 40],
  ],
  "the back runs the same path to the right, but it is a fake",
  { dotted: true },
);
const ROLL = path(
  ["QB"],
  [
    [150, 34],
    [104, 40],
  ],
  "the quarterback keeps the ball and rolls to the left, away from the fake",
);

/** The plays of session 6. */
export const PASS_PLAYS = {
  "run look": { backfield: "I", omit: ["WR"], title: "run", arrows: [RUN] },
  "play action": {
    backfield: "I",
    omit: ["WR"],
    title: "play action",
    arrows: [FAKE, ROLL],
  },
  /** The second level of the defense answers the run look: linebackers up, safeties in. */
  "defense steps up": {
    backfield: "I",
    defense: "base",
    omit: ["WR", "CB", "DL"],
    arrows: [
      FAKE,
      ...[110, 180, 250].map((x) =>
        path(["LB", x], [[x, -20]], "a linebacker steps up toward the line", {
          side: "defense",
        }),
      ),
      ...[120, 240].map((x) =>
        path(["S", x], [[x < 180 ? 150 : 210, -56]], "a safety steps in", {
          side: "defense",
        }),
      ),
    ],
  },
  /** The boot: the fake right, the quarterback left, and routes at three depths. */
  boot: {
    backfield: "I",
    defense: "base",
    room: 14,
    arrows: [
      FAKE,
      ROLL,
      path(
        ["FB"],
        [
          [136, 62],
          [78, 34],
        ],
        "the fullback runs to the flat, a short route to the left",
      ),
      path(
        ["TE"],
        [
          [268, -20],
          [268, -77],
          [150, -77],
        ],
        "the tight end crosses the field deep, behind the linebackers",
      ),
      path(
        ["X"],
        [
          [44, -34],
          [44, -86],
        ],
        "the receiver on the left runs deep, to clear the defenders out",
      ),
    ],
  },
  /** The boot off outside zone: the line blocks as on the run, the fake goes right, the quarterback left. */
  "zone boot": {
    ...RUN_PLAYS["outside zone"],
    rings: [
      { who: "DL", near: 112, note: "the backside end, whom no one blocks" },
    ],
    arrows: [...RUN_PLAYS["outside zone"].arrows.slice(0, 6), FAKE, ROLL],
  },
  /** A naked boot: no one blocks the backside end, so the quarterback must beat him or throw early. */
  "naked boot": {
    ...BOX,
    backfield: "under",
    rings: [
      { who: "DL", near: 112, note: "the backside end, whom no one blocks" },
    ],
    arrows: [FAKE, ROLL],
  },
  /** A naked boot from the pistol, drawn for a question: no one blocks the end, and none is ringed. */
  "pistol boot": {
    ...BOX,
    backfield: "pistol",
    set: "2x2",
    arrows: [FAKE, ROLL],
  },
  /** A boot with a pulling guard, who blocks that end. */
  "guard boot": {
    ...BOX,
    backfield: "under",
    arrows: [
      FAKE,
      block(
        ["OL", 156],
        ["DL", 112],
        "the left guard pulls to the left and blocks the backside end",
        [
          [132, 32],
          [96, 14],
        ],
      ),
      path(
        ["QB"],
        [
          [150, 48],
          [112, 46],
        ],
        "the quarterback keeps the ball and rolls to the left behind him",
      ),
    ],
  },
} as const satisfies Record<string, FieldSpec>;

export type PassPlay = keyof typeof PASS_PLAYS;

/** A pass play of session 6 as a drawing; `around` turns it left for right. */
export function pass(
  name: PassPlay,
  options: { around?: boolean; title?: string } = {},
): string {
  const spec: FieldSpec = {
    ...PASS_PLAYS[name],
    ...(options.title === undefined ? {} : { title: options.title }),
  };
  return fieldDiagram(options.around === true ? turn(spec) : spec);
}
