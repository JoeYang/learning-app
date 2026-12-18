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

export interface DefenseScene extends Scene {
  readonly gaps: readonly Gap[];
}

const GAP_Y = LINE + SHOULDER + 15;

/** A scene of an offense and the 11 defenders across the line, as `scene` builds one. */
export function defenseScene(
  offense: readonly Player[],
  defense: readonly Player[],
  options: { gaps?: boolean; legend?: boolean } = {},
): DefenseScene {
  const players = [...offense, ...defense];
  const gaps = options.gaps === true ? gapsOf() : [];
  const legend = options.legend ?? false;
  const low = Math.max(
    ...players.map(
      (p) =>
        p.dy +
        MARKER / 2 +
        (p.side === "offense" && p.label.length > 2 ? 14 : 0),
    ),
    ...gaps.map(() => GAP_Y + 3),
  );
  return {
    height: LOS + low + 6 + (legend ? 24 : 0),
    losY: LOS,
    legend,
    players,
    gaps,
  };
}

const QUIET = "font-family:var(--font-sans);fill:var(--ink-muted)";

/** Draw a scene, then what `renderScene` does not know: the gap letters. */
export function renderDefense(s: DefenseScene, aria: string): string {
  const svg = renderScene(s, aria);
  const letters = s.gaps
    .map(
      (g) =>
        `<text data-gap="${g.letter}" x="${num(g.x)}" y="${num(s.losY + GAP_Y)}" text-anchor="middle" style="${QUIET};font-size:13px;font-weight:700">${g.letter}</text>`,
    )
    .join("");
  const end = svg.lastIndexOf("</svg>");
  return svg.slice(0, end) + letters + svg.slice(end);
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
