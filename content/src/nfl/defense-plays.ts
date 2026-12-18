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
  offenseFormation,
  renderScene,
  type Defense,
  type Player,
  type Scene,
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

/** The box: from tackle to tackle, about five yards deep, and the defenders in it. */
export interface Box {
  readonly x: number;
  readonly dy: number;
  readonly w: number;
  readonly count: number;
}

export interface DefenseScene extends Scene {
  readonly gaps: readonly Gap[];
  readonly box?: Box;
}

const GAP_Y = LINE + SHOULDER + 15;
const BOX_DEPTH = 62;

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

export interface SceneOptions {
  readonly gaps?: boolean;
  readonly legend?: boolean;
  /** Outline the box and count it in the corner. */
  readonly box?: boolean;
  /** A word in the corner; else the box count. */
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
  const box = options.box === true ? boxOf(players) : undefined;
  const low = Math.max(
    ...players.map(
      (p) =>
        p.dy +
        MARKER / 2 +
        (p.side === "offense" && p.label.length > 2 ? 14 : 0),
    ),
    ...gaps.map(() => GAP_Y + 3),
  );
  const title =
    options.title ??
    (box === undefined ? undefined : `${String(box.count)} in the box`);
  return {
    height: LOS + low + 6 + (legend ? 24 : 0),
    losY: LOS,
    legend,
    players,
    gaps,
    ...(box === undefined ? {} : { box }),
    ...(title === undefined ? {} : { title }),
  };
}

const QUIET = "font-family:var(--font-sans);fill:var(--ink-muted)";
/** Draw a scene, then what `renderScene` does not know: the box and the gap letters. */
export function renderDefense(s: DefenseScene, aria: string): string {
  const svg = renderScene(s, aria);
  const box =
    s.box === undefined
      ? ""
      : `<rect data-box="${String(s.box.count)}" x="${num(s.box.x)}" y="${num(s.losY + s.box.dy)}" width="${num(s.box.w)}" height="${num(-s.box.dy - 1)}" style="fill:var(--blue-tint);stroke:var(--blue);stroke-width:1.5;stroke-dasharray:5 3"/>`;
  const letters = s.gaps
    .map(
      (g) =>
        `<text data-gap="${g.letter}" x="${num(g.x)}" y="${num(s.losY + GAP_Y)}" text-anchor="middle" style="${QUIET};font-size:13px;font-weight:700">${g.letter}</text>`,
    )
    .join("");
  const first = svg.indexOf('<g data-side="');
  const end = svg.lastIndexOf("</svg>");
  return (
    svg.slice(0, first) + box + svg.slice(first, end) + letters + svg.slice(end)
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
  /** A base 4-3 with a safety walked down and one deep: eight in the box. */
  heavy: [
    ...[120, 144, 216, 240].map((x) => stand("DL", x, DOWN)),
    ...[130, 180, 230].map((x) => stand("LB", x, BACKER)),
    ...[30, 330].map((x) => stand("CB", x, -30)),
    stand("S", 180, -26),
    stand("S", 180, -80),
  ],
} satisfies Record<string, Player[]>;

/** A drawing of a defense across an offense, with what it does after the snap. */
export interface DefenseDrawing extends SceneOptions {
  /** A personnel code such as "21", drawn plainly, or the players. */
  readonly offense: string | readonly Player[];
  readonly defense: readonly Player[];
}

/** What a drawing shows, in words, made from the same data as the picture. */
function describe(s: DefenseScene): string {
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
  return `${s.title === undefined || box !== "" ? "" : `${s.title}. `}${offense} ${defense}${box} Circles are offensive players, the square is the center, X marks are defenders.`;
}

/** An offense and a defense across the line, with the box outlined if asked. */
export function defenseDiagram(drawing: DefenseDrawing): string {
  const offense =
    typeof drawing.offense === "string"
      ? offenseFormation(drawing.offense)
      : drawing.offense;
  const s = defenseScene(offense, drawing.defense, drawing);
  return renderDefense(s, describe(s));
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
