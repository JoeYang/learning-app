/**
 * The drive charts of sessions 15 and 16: a strip of the field, to scale, with one row for each
 * snap of a drive. Gains run right and losses left, each row starts where the one before it
 * ended, and a flag moves the ball between two rows without a snap. This part is the data: the
 * rows of a drive, with the yard where each starts and ends.
 */

/** A snap: the down and the yards to go before it, what the offense did, and the yards it gained. */
export interface Snap {
  readonly down: 1 | 2 | 3 | 4;
  /** The yards to go, or "goal" when the first down is the goal line. */
  readonly toGo: number | "goal";
  readonly play: "run" | "pass";
  /** Yards gained: negative for a loss. */
  readonly gain: number;
  /** A few words at the arrow: "pass, 11". */
  readonly word: string;
}

/** A penalty that moves the ball without a snap: negative moves it toward the offense's own goal. */
export interface Flag {
  readonly penalty: number;
  readonly word: string;
}

export type DriveEvent = Snap | Flag;

/** Yards count from the offense's own goal line: 0, the 50 is 50, the opponent's goal line is 100. */
export interface DriveSpec {
  readonly start: number;
  readonly events: readonly DriveEvent[];
  readonly end?: "touchdown" | "field goal";
  /** Words for the kick of a field goal. */
  readonly endWord?: string;
  /** The yards drawn, in tens; by default the yards the drive covers. */
  readonly from?: number;
  readonly to?: number;
}

/** A row of the chart, with the yard where it starts and the yard where it ends. */
export type Row =
  | { kind: "snap"; n: number; snap: Snap; from: number; to: number }
  | { kind: "flag"; flag: Flag; from: number; to: number }
  | { kind: "kick"; word: string; from: number; to: number };

/** The rows of a drive, in order: each starts where the one before it ended. */
export function driveRows(spec: DriveSpec): Row[] {
  const rows: Row[] = [];
  let spot = spec.start;
  let n = 0;
  const onField = (what: string) => {
    if (!Number.isFinite(spot) || spot < 0 || spot > 100) {
      throw new RangeError(`${what} is off the field, at ${String(spot)}`);
    }
  };
  onField("the start of the drive");
  for (const e of spec.events) {
    const from = spot;
    if ("penalty" in e) {
      if (e.penalty === 0) throw new RangeError("a penalty moves the ball");
      spot += e.penalty;
      rows.push({ kind: "flag", flag: e, from, to: spot });
    } else {
      n += 1;
      spot += e.gain;
      rows.push({ kind: "snap", n, snap: e, from, to: spot });
    }
    onField(n === 0 ? "the penalty" : `snap ${String(n)}`);
  }
  if (n === 0) throw new RangeError("a drive has at least one snap");
  if (spec.end === "touchdown" && spot !== 100) {
    throw new RangeError("a touchdown ends on the goal line");
  }
  if (spec.end === "field goal") {
    if (spot >= 100) throw new RangeError("a field goal is kicked short of it");
    rows.push({
      kind: "kick",
      word: spec.endWord ?? "kick",
      from: spot,
      to: 100,
    });
  }
  return rows;
}
