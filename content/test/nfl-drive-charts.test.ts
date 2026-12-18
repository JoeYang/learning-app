import { describe, expect, it } from "vitest";
import {
  driveChart,
  driveRows,
  roomStrips,
  scorePanel,
  type DriveEvent,
  type DriveSpec,
  type ScoreSpec,
  type Snap,
} from "../src/nfl/drive-charts";

const CLASH = /\sid=|<marker|<defs|url\(#/;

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

/** The rows of a chart, as drawn: the kind, the number, and the x where each starts and ends. */
const drawn = (svg: string) =>
  [
    ...svg.matchAll(
      /<g data-row="(\w+)"(?: data-n="(\d+)")? data-x1="([\d.]+)" data-x2="([\d.]+)"/g,
    ),
  ].map((m) => ({
    kind: m[1],
    n: m[2] === undefined ? undefined : Number(m[2]),
    x1: Number(m[3]),
    x2: Number(m[4]),
  }));
/** The x of a yard line, from the lines the chart draws. */
const xOfYard = (svg: string, yard: number) =>
  Number(
    new RegExp(`data-yard="${String(yard)}" x1="([\\d.]+)"`).exec(svg)?.[1],
  );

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

describe("the drive chart", () => {
  const svg = driveChart(DRIVE);

  it("has one numbered row for each snap, 1 to n in order", () => {
    expect(drawn(svg).map((r) => r.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(svg).not.toContain('data-row="flag"');
    for (const n of [1, 2, 3, 4, 5, 6, 7]) {
      expect(svg).toContain(`>${String(n)}</text>`);
    }
  });

  it("chains the arrows: each starts where the last ended, to scale", () => {
    const rows = drawn(svg);
    rows.slice(1).forEach((row, i) => {
      expect(row.x1, `snap ${String(i + 2)}`).toBe(rows[i]?.x2);
    });
    const perYard = (xOfYard(svg, 50) - xOfYard(svg, 30)) / 20;
    expect(perYard).toBeGreaterThan(0);
    expect(rows[0]?.x1).toBeCloseTo(xOfYard(svg, 30) - perYard, 0);
    expect(rows[5]?.x2).toBeCloseTo(xOfYard(svg, 90) + 4 * perYard, 0);
  });

  it("draws gains to the right, losses to the left, and a no-gain in one place", () => {
    const loss = drawn(
      driveChart({
        start: 95,
        events: [snap(1, "goal", 0), snap(2, "goal", -4), snap(3, 6, 9)],
      }),
    );
    expect(loss[0]?.x1).toBe(loss[0]?.x2);
    expect((loss[1]?.x2 ?? 0) < (loss[1]?.x1 ?? 0)).toBe(true);
    expect((loss[2]?.x2 ?? 0) > (loss[2]?.x1 ?? 0)).toBe(true);
    expect(drawn(svg)[1]?.x2).toBeGreaterThan(drawn(svg)[1]?.x1 ?? 0);
  });

  it("skips a penalty in the chain: its row is not numbered, and the next snap starts after it", () => {
    const flagged = driveChart({
      start: 93,
      events: [
        snap(1, "goal", 0),
        { penalty: -5, word: "delay of game" },
        snap(2, "goal", 5),
      ],
    });
    const rows = drawn(flagged);
    expect(rows.map((r) => r.kind)).toEqual(["snap", "flag", "snap"]);
    expect(rows.map((r) => r.n)).toEqual([1, undefined, 2]);
    expect(rows[1]?.x1).toBe(rows[0]?.x2);
    expect(rows[2]?.x1).toBe(rows[1]?.x2);
    expect(flagged).toContain(">delay of game</text>");
  });

  it("shades the red zone when the field shown reaches it, and not otherwise", () => {
    expect(svg).toContain('data-zone="red"');
    expect(svg).toContain(">red zone</text>");
    const short = driveChart({ start: 21, events: [snap(1, 10, 12)] });
    expect(short).not.toContain('data-zone="red"');
    expect(short).not.toContain(">red zone</text>");
  });

  it("names the end of the drive: a touchdown, or a field goal with its kick", () => {
    expect(svg).toContain(">TD</text>");
    const kick = driveChart({
      start: 93,
      events: [snap(1, "goal", 0), snap(2, "goal", 5)],
      end: "field goal",
      endWord: "25 yards",
    });
    expect(kick).toContain(">FG</text>");
    expect(drawn(kick).map((r) => r.kind)).toEqual(["snap", "snap", "kick"]);
    expect(kick).toContain(">25 yards</text>");
    expect(driveChart({ start: 30, events: [snap(1, 10, 4)] })).not.toContain(
      ">TD</text>",
    );
  });

  it("says in its aria-label what each row shows", () => {
    expect(svg).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" role="img"/);
    expect(svg).toContain("starts at the offense's own 29");
    expect(svg).toContain("1: first and 10 at the offense's own 29");
    expect(svg).toContain("7: first and goal at the opponent's 6");
    expect(svg).toContain("a touchdown");
    expect(
      driveChart({
        start: 93,
        events: [
          snap(1, "goal", 0),
          { penalty: -5, word: "delay of game" },
          snap(2, "goal", 5),
        ],
      }),
    ).toContain("A flag, delay of game: the ball moves back 5 yards.");
  });

  it("keeps every mark inside the view box, and every word with room", () => {
    for (const spec of [
      DRIVE,
      { start: 1, events: [snap(1, 10, 2, "a long long word")] },
      {
        start: 93,
        events: [snap(1, "goal", 0), { penalty: -5, word: "delay of game" }],
        end: "field goal" as const,
      },
    ]) {
      const chart = driveChart(spec);
      const height = Number(/viewBox="0 0 360 (\d+)"/.exec(chart)?.[1]);
      for (const m of chart.matchAll(/\b(?:x|x1|x2|cx)="(-?[\d.]+)"/g)) {
        expect(Number(m[1])).toBeGreaterThanOrEqual(0);
        expect(Number(m[1])).toBeLessThanOrEqual(360);
      }
      for (const m of chart.matchAll(/\b(?:y|y1|y2|cy)="(-?[\d.]+)"/g)) {
        expect(Number(m[1])).toBeGreaterThanOrEqual(0);
        expect(Number(m[1])).toBeLessThanOrEqual(height);
      }
      for (const m of chart.matchAll(
        /<text x="([\d.]+)" y="[\d.]+" text-anchor="(\w+)"[^>]*>([^<]*)</g,
      )) {
        const [x, anchor, words] = [Number(m[1]), m[2], m[3] ?? ""];
        const half = (words.length * 6.6) / (anchor === "middle" ? 2 : 1);
        const [lo, hi] =
          anchor === "end"
            ? [x - half, x]
            : anchor === "middle"
              ? [x - half, x + half]
              : [x, x + half];
        expect(lo, words).toBeGreaterThanOrEqual(0);
        expect(hi, words).toBeLessThanOrEqual(360);
      }
    }
  });

  it("escapes its words, and has no id or marker", () => {
    const risky = driveChart({
      start: 40,
      events: [snap(1, 10, 6, "<b>&"), { penalty: 5, word: '"x"' }],
    });
    expect(risky).not.toContain("<b>");
    expect(risky).toContain("&lt;b&gt;&amp;");
    expect(risky).toContain("&quot;x&quot;");
    expect(svg).not.toMatch(CLASH);
  });

  it("draws the field shown when it is asked for, and refuses a drive outside it", () => {
    const wide = driveChart({ ...DRIVE, from: 0 });
    const tens = (chart: string) => xOfYard(chart, 40) - xOfYard(chart, 30);
    expect(tens(wide)).toBeLessThan(tens(svg));
    expect(() => driveChart({ ...DRIVE, from: 40 })).toThrow(RangeError);
    expect(() => driveChart({ ...DRIVE, to: 90 })).toThrow(RangeError);
  });
});

describe("the clock and score panel", () => {
  const spec: ScoreSpec = {
    quarter: 4,
    clock: "2:00",
    teams: [
      { name: "US", score: 17, timeouts: 2 },
      { name: "THEM", score: 20, timeouts: 3 },
    ],
  };
  const lit = (svg: string, team: number) =>
    (
      svg.match(
        new RegExp(`data-timeout="${String(team)}" data-left="1"`, "g"),
      ) ?? []
    ).length;
  const dark = (svg: string, team: number) =>
    (
      svg.match(
        new RegExp(`data-timeout="${String(team)}" data-left="0"`, "g"),
      ) ?? []
    ).length;

  it("shows the quarter, the clock, each score, and the timeouts each team has left", () => {
    const svg = scorePanel(spec);
    for (const word of ["Q4", "2:00", "US", "17", "THEM", "20"]) {
      expect(svg).toContain(`>${word}</text>`);
    }
    expect([lit(svg, 0), dark(svg, 0), lit(svg, 1), dark(svg, 1)]).toEqual([
      2, 1, 3, 0,
    ]);
    expect(scorePanel({ ...spec, quarter: "OT" })).toContain(">OT</text>");
  });

  it("leaves the timeouts out when none are given, and says everything in its aria-label", () => {
    const bare = scorePanel({
      ...spec,
      teams: [
        { name: "US", score: 17 },
        { name: "THEM", score: 20 },
      ],
    });
    expect(bare).not.toContain("data-timeout");
    expect(bare).toContain("US 17, THEM 20");
    expect(bare).not.toContain("timeouts left");
    const svg = scorePanel(spec);
    expect(svg).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" role="img"/);
    expect(svg).toContain("fourth quarter, 2:00 left");
    expect(svg).toContain("US 17, THEM 20");
    expect(svg).toContain("US has 2 timeouts left, THEM has 3");
  });

  it("keeps every mark inside the view box, escapes the names, and has no id or marker", () => {
    const svg = scorePanel({
      ...spec,
      teams: [
        { name: "<b>&", score: 100, timeouts: 0 },
        { name: "THEM", score: 0, timeouts: 1 },
      ],
    });
    expect(svg).toContain("&lt;b&gt;&amp;");
    expect(svg).not.toContain("<b>");
    expect(svg).not.toMatch(CLASH);
    const height = Number(/viewBox="0 0 360 (\d+)"/.exec(svg)?.[1]);
    for (const m of svg.matchAll(/\b(?:x|cx)="(-?[\d.]+)"/g)) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(0);
      expect(Number(m[1])).toBeLessThanOrEqual(360);
    }
    for (const m of svg.matchAll(/\b(?:y|cy)="(-?[\d.]+)"/g)) {
      expect(Number(m[1])).toBeLessThanOrEqual(height);
    }
  });

  it.each([
    ["a clock with no seconds", { clock: "2" }],
    ["a clock past 15 minutes", { clock: "16:00" }],
    ["a clock with 60 seconds", { clock: "1:60" }],
    ["a quarter that does not exist", { quarter: 5 }],
    [
      "a negative score",
      {
        teams: [
          { name: "A", score: -1 },
          { name: "B", score: 0 },
        ],
      },
    ],
    [
      "four timeouts",
      {
        teams: [
          { name: "A", score: 0, timeouts: 4 },
          { name: "B", score: 0, timeouts: 3 },
        ],
      },
    ],
    [
      "timeouts for one team only",
      {
        teams: [
          { name: "A", score: 0, timeouts: 1 },
          { name: "B", score: 0 },
        ],
      },
    ],
    [
      "a name with nothing in it",
      {
        teams: [
          { name: "", score: 0 },
          { name: "B", score: 0 },
        ],
      },
    ],
  ])("refuses %s", (_name, change) => {
    expect(() =>
      scorePanel({ ...spec, ...change } as unknown as ScoreSpec),
    ).toThrow(RangeError);
  });
});

describe("the room behind the defense", () => {
  const roomOf = (svg: string) =>
    [
      ...svg.matchAll(
        /data-room="(\d+)" x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/g,
      ),
    ].map((m) => [Number(m[1]), Number(m[3])]);

  it("shows the same safety with less room behind him the closer the ball is to the goal line", () => {
    const svg = roomStrips([55, 92]);
    const [far, near] = roomOf(svg);
    expect(far?.[0]).toBe(43);
    expect(near?.[0]).toBe(6);
    expect((far?.[1] ?? 0) / (near?.[1] ?? 1)).toBeCloseTo(43 / 6, 1);
    expect(svg).toContain(">43 yards of room</text>");
    expect(svg).toContain(">6 yards of room</text>");
    expect(svg.match(/data-zone="red"/g)).toHaveLength(2);
    expect(svg).toContain(">red zone</text>");
  });

  it("says what it shows in its aria-label, and is a sketch", () => {
    const svg = roomStrips([55, 92]);
    expect(svg).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" role="img"/);
    expect(svg).toContain("a safety about 12 yards deep");
    expect(svg).toContain("the opponent's 45");
    expect(svg).toContain("the opponent's 8");
    expect(svg).not.toMatch(CLASH);
  });

  it("keeps every mark inside the view box", () => {
    for (const spots of [[50], [55, 92], [50, 75, 97]]) {
      const svg = roomStrips(spots);
      const height = Number(/viewBox="0 0 360 (\d+)"/.exec(svg)?.[1]);
      for (const m of svg.matchAll(/\b(?:x|x1|x2|cx)="(-?[\d.]+)"/g)) {
        expect(Number(m[1])).toBeGreaterThanOrEqual(0);
        expect(Number(m[1])).toBeLessThanOrEqual(360);
      }
      for (const m of svg.matchAll(/\b(?:y|y1|y2|cy)="(-?[\d.]+)"/g)) {
        expect(Number(m[1])).toBeLessThanOrEqual(height);
      }
    }
  });

  it.each([[[]], [[49]], [[98]], [[55, 60, 70, 80]], [[Number.NaN]]])(
    "refuses the spots %j",
    (spots) => {
      expect(() => roomStrips(spots)).toThrow(RangeError);
    },
  );
});
