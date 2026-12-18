import { describe, expect, it } from "vitest";
import { LINE, WIDTH, scene, type FieldSpec } from "../src/nfl/diagrams";
import { block, gaps, path, turn } from "../src/nfl/offense-plays";

const times = (text: string, part: string) => text.split(part).length - 1;
const CLASH = /\sid=|<marker|<defs|url\(#/;

/** A play made of the two helpers, with a pull that bends behind the line. */
const PLAY: FieldSpec = {
  backfield: "pistol",
  set: "2x2",
  defense: "base",
  shade: "right",
  room: 18,
  omit: ["CB", "S", "WR"],
  rings: [{ who: "LB", near: 274, note: "the outside linebacker" }],
  arrows: [
    block(["TE"], ["DL", 248], "the tight end blocks the defensive end"),
    block(["OL", 156], ["LB", 274], "the left guard pulls", [
      [172, 32],
      [262, 32],
      [276, 14],
      [276, -24],
    ]),
    path(
      ["RB"],
      [
        [214, 70],
        [236, 28],
        [240, -40],
      ],
      "the back runs right",
    ),
  ],
};

describe("a block and a path", () => {
  const s = scene(PLAY);
  const roles = (list: readonly number[]) =>
    list.map((i) => s.players[i]?.role);

  it("write an arrow in a line: a block ends in a bar at a defender, a path in a head", () => {
    const ends = (s.arrows ?? []).map((a) => a.end);
    expect(ends).toEqual(["bar", "bar", undefined]);
    expect(roles((s.arrows ?? []).map((a) => a.player))).toEqual([
      "TE",
      "OL",
      "RB",
    ]);
    expect(
      roles(
        (s.arrows ?? []).flatMap((a) =>
          a.target === undefined ? [] : [a.target],
        ),
      ),
    ).toEqual(["DL", "LB"]);
  });

  it("are checked against the formation under the drawing: 11 and 11, 7 on the line", () => {
    const full = scene({ ...PLAY, omit: [], arrows: [], rings: [] });
    expect(full.players.filter((p) => p.side === "offense")).toHaveLength(11);
    expect(full.players.filter((p) => p.side === "defense")).toHaveLength(11);
    expect(
      full.players.filter((p) => p.dy === LINE).length,
    ).toBeGreaterThanOrEqual(7);
  });
});

describe("turning a play around", () => {
  it("turns twice back to the play, and mirrors the players", () => {
    for (const spec of [PLAY]) {
      expect(turn(turn(spec))).toEqual({ ...spec, mirror: false });
      const where = (
        players: readonly { role: string; x: number; dy: number }[],
      ) =>
        players.map((p) => `${p.role} ${String(p.x)} ${String(p.dy)}`).sort();
      const a = scene(spec).players.map((p) => ({ ...p, x: WIDTH - p.x }));
      expect(where(scene(turn(spec)).players)).toEqual(where(a));
    }
  });

  it("turns the shade of the defense with it", () => {
    expect(turn({ offense: "21", defense: "base", shade: "right" }).shade).toBe(
      "left",
    );
  });
});

describe("the gaps", () => {
  it("shades eight lanes, A to D, each between two players of the line", () => {
    const svg = gaps();
    for (const letter of ["A", "B", "C", "D"]) {
      expect(times(svg, `>${letter}</text>`)).toBe(2);
    }
    expect(svg).toContain("A is between the center and a guard");
    expect(svg).not.toMatch(CLASH);
  });

  it("can shade only one lane, and mark it with a question mark", () => {
    const svg = gaps(5);
    expect(times(svg, ">?</text>")).toBe(1);
    expect(times(svg, ">A</text>")).toBe(0);
    expect(svg).toContain("question mark");
    expect(() => gaps(8)).toThrow(RangeError);
    expect(() => gaps(-1)).toThrow(RangeError);
  });
});
