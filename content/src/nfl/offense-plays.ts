/**
 * The plays of the offense, drawn for sessions 5 to 8 of the NFL course: how a run is blocked,
 * the fake and the boot, the route concepts, and pass protection. Each play is a `FieldSpec` of
 * `diagrams.ts`, so it is checked and described the same way: a block starts at an offensive
 * player and ends at a defender, and a play shows only the part of the formation that it is about.
 */
import {
  WIDTH,
  renderScene,
  scene,
  type ArrowSpec,
  type FieldSpec,
} from "./diagrams";

type Pt = readonly [number, number];
/** A player by his label or role, and the x he stands at when two share the name. */
type Who = readonly [who: string, near?: number];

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

/** Left to right, the gaps along a line with a tight end on each end: D, C, B, A, A, B, C, D. */
const GAPS = ["D", "C", "B", "A", "A", "B", "C", "D"] as const;
const LANES = [84, 108, 132, 156, 180, 204, 228, 252] as const;

/**
 * The gaps between the offensive linemen, as shaded lanes above the line: A between center and
 * guard, B between guard and tackle, C between tackle and tight end, D outside the tight end.
 * `ask` names one lane "?" and shades only it, for a question.
 */
export function gaps(ask?: number): string {
  if (ask !== undefined && (ask < 0 || ask >= LANES.length)) {
    throw new RangeError(`there is no lane ${String(ask)}`);
  }
  const spec: FieldSpec = {
    offense: "12",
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
    "The offensive line, with a tight end on each end, and one gap shaded and marked with a question mark.";
  return renderScene(scene(spec), ask === undefined ? said : asked);
}
