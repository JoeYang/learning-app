/**
 * Pass protection, for session 8: blockers matched to rushers on a box (the line, the backs, the
 * tight end and the second level of the defense), the Mike call, seven blockers, a hot route
 * against a rusher no one blocks, and a chip. The offense is in the shotgun, with the play to
 * either side, and every block is a bar from a blocker to the rusher he takes.
 */
import { fieldDiagram, type FieldSpec } from "./diagrams";
import { block, path, turn } from "./offense-plays";

/** Eleven against eleven, shown as the box: the receivers, corners and safeties are left out. */
const SHOTGUN = {
  backfield: "shotgun",
  set: "2x2",
  defense: "base",
  room: 18,
  omit: ["CB", "S", "WR"],
} as const satisfies FieldSpec;

const LT = block(
  ["OL", 132],
  ["DL", 112],
  "the left tackle blocks the left defensive end",
);
const LG = block(
  ["OL", 156],
  ["DL", 160],
  "the left guard blocks the left defensive tackle",
);
const RG = block(
  ["OL", 204],
  ["DL", 200],
  "the right guard blocks the right defensive tackle",
);
const RT = block(
  ["OL", 228],
  ["DL", 248],
  "the right tackle blocks the right defensive end",
);
const CENTER = block(
  ["C"],
  ["LB", 180],
  "the center blocks the middle linebacker",
);
const LINE = [LT, LG, CENTER, RG, RT];

/** The sixth rusher, an outside linebacker whom no one blocks. */
const BLITZ = path(
  ["LB", 250],
  [
    [236, -24],
    [214, 34],
  ],
  "the outside linebacker on the right blitzes, and no one blocks him",
  { side: "defense" },
);

/** The plays of session 8. */
export const PROTECTIONS = {
  /** Five blockers, five rushers: every rusher has a man. */
  count: {
    ...SHOTGUN,
    arrows: LINE,
    rings: [
      { who: "LB", near: 180, note: "the middle linebacker, the fifth rusher" },
    ],
  },
  /** The Mike call: the center names the middle linebacker, so every blocker knows his man. */
  mike: {
    ...SHOTGUN,
    tags: [{ who: "LB", side: "defense", near: 180, text: "MIKE" }],
    rings: [
      {
        who: "LB",
        near: 180,
        note: "the middle linebacker, whom the center calls Mike",
      },
    ],
  },
  /** Max protect: seven blockers, with the tight end and the back kept in, for five rushers. */
  "max protect": {
    ...SHOTGUN,
    arrows: [
      LT,
      LG,
      block(["C"], ["DL", 160], "the center helps the left guard"),
      RG,
      RT,
      block(["TE"], ["DL", 248], "the tight end helps the right tackle"),
      block(
        ["RB"],
        ["LB", 180],
        "the back steps up and blocks the middle linebacker",
        [[206, 40]],
      ),
    ],
  },
  /** Six rush, five block: the sixth is free, so the ball must come out to where he left. */
  "hot route": {
    ...SHOTGUN,
    omit: ["CB", "S"],
    rings: [
      { who: "LB", near: 250, note: "the sixth rusher, whom no one blocks" },
    ],
    arrows: [
      ...LINE,
      BLITZ,
      path(
        ["Z"],
        [[294, -10]],
        "the receiver on the right breaks early across the middle, the hot route, to the spot the blitzer left",
        { label: "hot" },
      ),
    ],
  },
  /** The same count with no hot route, for a sack drawn as a case. */
  "free rusher": {
    ...SHOTGUN,
    rings: [
      { who: "LB", near: 250, note: "the sixth rusher, whom no one blocks" },
    ],
    arrows: [...LINE, BLITZ],
  },
  /** The same count from the pistol, for a question: the quarterback stands closer. */
  "pistol blitz": {
    ...SHOTGUN,
    backfield: "pistol",
    rings: [
      { who: "LB", near: 250, note: "the sixth rusher, whom no one blocks" },
    ],
    arrows: [...LINE, BLITZ],
  },
  /** A chip: the tight end hits the edge rusher, then runs his route. */
  chip: {
    ...SHOTGUN,
    arrows: [
      block(["TE"], ["DL", 248], "the tight end hits the right defensive end"),
      path(
        ["TE"],
        [
          [276, -4],
          [292, -34],
        ],
        "then he runs his route to the right",
        { dotted: true },
      ),
    ],
  },
  /** The left tackle against the edge rusher, with no help. */
  "tackle alone": {
    ...SHOTGUN,
    tags: [{ who: "OL", near: 132, text: "LT" }],
    rings: [{ who: "DL", near: 112, note: "the edge rusher on the left" }],
    arrows: LINE,
  },
} as const satisfies Record<string, FieldSpec>;

export type Protection = keyof typeof PROTECTIONS;

/** A protection as a drawing; `around` turns it left for right, and `title` puts a word in the corner. */
export function protect(
  name: Protection,
  options: { around?: boolean; title?: string } = {},
): string {
  const spec: FieldSpec = {
    ...PROTECTIONS[name],
    ...(options.title === undefined ? {} : { title: options.title }),
  };
  return fieldDiagram(options.around === true ? turn(spec) : spec);
}
