import { describe, expect, it } from "vitest";
import {
  driveRows,
  type DriveEvent,
  type DriveSpec,
  type Snap,
} from "../src/nfl/drive-charts";

const snap = (
  down: Snap["down"],
  toGo: Snap["toGo"],
  gain: number,
  word = String(gain),
  play: Snap["play"] = "run",
): Snap => ({ down, toGo, play, gain, word });

/** The seven snaps of a drive that starts at the own 29 and ends in a touchdown. */
const EVENTS: readonly DriveEvent[] = [
  snap(1, 10, 0, "incomplete", "pass"),
  snap(2, 10, 11, "pass, 11", "pass"),
  snap(1, 10, 0, "run, none"),
  snap(2, 10, 10, "scramble, 10", "pass"),
  snap(1, 10, 2, "run, 2"),
  snap(2, 8, 42, "pass, 42", "pass"),
  snap(1, "goal", 6, "pass, TD", "pass"),
];
const DRIVE: DriveSpec = { start: 29, events: EVENTS, end: "touchdown" };

describe("the rows of a drive", () => {
  it("chain: each snap starts where the last ended, and the gains add up", () => {
    const rows = driveRows(DRIVE);
    expect(rows.map((r) => [r.from, r.to])).toEqual([
      [29, 29],
      [29, 40],
      [40, 40],
      [40, 50],
      [50, 52],
      [52, 94],
      [94, 100],
    ]);
    expect(rows.map((r) => (r.kind === "snap" ? r.n : 0))).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
  });

  it("skips a penalty in the numbers, and moves the ball by its yards", () => {
    const rows = driveRows({
      start: 93,
      events: [
        snap(1, "goal", 0),
        { penalty: -5, word: "delay of game" },
        snap(2, "goal", 5, "scramble", "pass"),
      ],
    });
    expect(rows.map((r) => r.kind)).toEqual(["snap", "flag", "snap"]);
    expect(rows.map((r) => [r.from, r.to])).toEqual([
      [93, 93],
      [93, 88],
      [88, 93],
    ]);
    expect(rows.map((r) => (r.kind === "snap" ? r.n : 0))).toEqual([1, 0, 2]);
  });

  it("ends in a kick row after a field goal, from the ball to the goal line", () => {
    const rows = driveRows({
      start: 80,
      events: [snap(1, 10, 13)],
      end: "field goal",
    });
    expect(rows.at(-1)).toMatchObject({ kind: "kick", from: 93, to: 100 });
  });

  it.each([
    ["no snap", { start: 20, events: [] }],
    ["a start off the field", { start: 101, events: [snap(1, 10, 3)] }],
    ["a gain that leaves the field", { start: 95, events: [snap(1, 5, 9)] }],
    ["a loss that leaves the field", { start: 3, events: [snap(1, 10, -5)] }],
    [
      "a touchdown short of the goal line",
      { start: 80, events: [snap(1, 10, 9)], end: "touchdown" as const },
    ],
    [
      "a field goal from the goal line",
      { start: 90, events: [snap(1, "goal", 10)], end: "field goal" as const },
    ],
    [
      "a penalty of no yards",
      { start: 20, events: [snap(1, 10, 3), { penalty: 0, word: "x" }] },
    ],
  ] as const)("refuses %s", (_name, spec) => {
    expect(() => driveRows(spec as DriveSpec)).toThrow(RangeError);
  });
});
