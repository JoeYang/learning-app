/**
 * The drawings of the defense for the NFL course: a front with the technique number of each lineman.
 * Like `diagrams.ts`, they are made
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

/** A scene of an offense and the 11 defenders across the line, as `scene` builds one. */
export function defenseScene(
  offense: readonly Player[],
  defense: readonly Player[],
  options: { legend?: boolean } = {},
): Scene {
  const players = [...offense, ...defense];
  const legend = options.legend ?? false;
  const low = Math.max(
    ...players.map(
      (p) =>
        p.dy +
        MARKER / 2 +
        (p.side === "offense" && p.label.length > 2 ? 14 : 0),
    ),
  );
  return {
    height: LOS + low + 6 + (legend ? 24 : 0),
    losY: LOS,
    legend,
    players,
  };
}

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
    " Circles are offensive players, the square is the center, X marks are defenders.";
  return renderScene(defenseScene(offensiveLine(), defense), aria);
}
