import { describe, expect, it } from "vitest";
import {
  LINE,
  MARKER,
  WIDTH,
  defenseFormation,
  offenseFormation,
} from "../src/nfl/diagrams";
import {
  ALIGNMENTS,
  STEP,
  TECHNIQUES,
  blockers,
  boxOf,
  defenseDiagram,
  defenseScene,
  frontDefense,
  frontDiagram,
  frontKind,
  gapsOf,
  offensiveLine,
  techniqueLadder,
  techniqueX,
  type Down,
  type FrontSpec,
} from "../src/nfl/defense-plays";

const CLASH = /\sid=|<marker|<defs|url\(#/;
const times = (text: string, part: string) => text.split(part).length - 1;
const roles = (team: readonly { role: string }[], ...names: string[]) =>
  team.filter((p) => names.includes(p.role)).length;
const BACKS = { base: 4, nickel: 5, dime: 6 } as const;

const EVEN: readonly Down[] = [
  [5, "left"],
  [3, "left"],
  [1, "right"],
  [5, "right"],
];
const ODD3: readonly Down[] = [
  [5, "left"],
  [0, "right"],
  [5, "right"],
];
const ODD5: readonly Down[] = [
  [5, "left"],
  [3, "left"],
  [0, "right"],
  [3, "right"],
  [5, "right"],
];

/** The fronts the drawings take: the linemen, the linebackers behind them, and the backs. */
const FRONTS: readonly FrontSpec[] = [
  { down: EVEN, backers: 3 },
  { down: EVEN, backers: 2, backs: "nickel" },
  { down: EVEN, backers: 1, backs: "dime" },
  { down: ODD3, backers: 4 },
  { down: ODD3, backers: 3, backs: "nickel" },
  { down: ODD5, backers: 2 },
  { down: ODD5, backers: 1, backs: "nickel" },
  { down: [[9, "right"], ...EVEN.slice(0, 3)], backers: 3, gaps: true },
];

describe("technique numbers", () => {
  const right = TECHNIQUES.map((t) => techniqueX(t, "right"));

  it("stand farther from the center as the number grows, and mirror to the left", () => {
    expect(techniqueX(0, "right")).toBe(WIDTH / 2);
    expect(right).toEqual([...right].sort((a, b) => a - b));
    expect(new Set(right).size).toBe(TECHNIQUES.length);
    for (const t of [0, 1, 3, 5] as const) {
      expect(techniqueX(t, "left")).toBe(WIDTH - techniqueX(t, "right"));
    }
  });

  it("put each lineman on the shoulder of the player the number names", () => {
    const line = offensiveLine();
    const guard = line.filter((p) => p.role === "OL" && p.x > 180);
    const [rg, rt] = guard.toSorted((a, b) => a.x - b.x);
    const te = line.find((p) => p.role === "TE");
    expect(techniqueX(3, "right") - (rg?.x ?? 0)).toBe(MARKER / 2);
    expect(techniqueX(5, "right") - (rt?.x ?? 0)).toBe(MARKER / 2);
    expect(techniqueX(1, "right") - 180).toBe(MARKER / 2);
    expect(techniqueX(9, "right")).toBeGreaterThanOrEqual(
      (te?.x ?? 0) + MARKER,
    );
    expect(techniqueX(9, "right", true)).toBeGreaterThan(
      techniqueX(9, "right") + MARKER,
    );
  });

  it("refuse a 9 on the side without a tight end, and a wide that is not a 9", () => {
    expect(() => techniqueX(9, "left")).toThrow(RangeError);
    expect(() => techniqueX(5, "right", true)).toThrow(RangeError);
  });
});

describe("the offensive line of a front", () => {
  it("is the center, two guards, two tackles and a tight end, all on the line and not covered", () => {
    const line = offensiveLine();
    expect(line.map((p) => p.role).toSorted()).toEqual(
      ["C", "OL", "OL", "OL", "OL", "TE"].toSorted(),
    );
    expect(new Set(line.map((p) => p.dy))).toEqual(new Set([LINE]));
    const xs = line.map((p) => p.x).toSorted((a, b) => a - b);
    for (const [i, x] of xs.entries()) {
      if (i > 0) expect(x - (xs[i - 1] ?? 0)).toBe(STEP);
    }
    expect(line.find((p) => p.role === "TE")?.x).toBe(xs.at(-1));
  });
});

describe("a front", () => {
  it.each(FRONTS.map((f) => [JSON.stringify(f), f] as const))(
    "%s: 11 defenders with 4, 5 or 6 backs, all in the view box and apart",
    (_name, spec) => {
      const defense = frontDefense(spec);
      expect(defense).toHaveLength(11);
      expect(roles(defense, "DL")).toBe(spec.down.length);
      expect(roles(defense, "LB")).toBe(spec.backers);
      expect(roles(defense, "CB", "NB", "S")).toBe(BACKS[spec.backs ?? "base"]);
      const players = [...offensiveLine(), ...defense];
      const at = players.map((p) => ({ x: p.x, y: 98 + p.dy }));
      for (const [i, a] of at.entries()) {
        expect(Math.min(a.x, a.y, WIDTH - a.x)).toBeGreaterThanOrEqual(
          MARKER / 2,
        );
        const apart = at
          .slice(i + 1)
          .map((b) => Math.hypot(a.x - b.x, a.y - b.y));
        expect(Math.min(MARKER, ...apart)).toBe(MARKER);
      }
    },
  );

  it("labels each lineman with his technique, or with a ? for the one who is asked", () => {
    const labels = (spec: FrontSpec) =>
      frontDefense(spec)
        .filter((p) => p.role === "DL")
        .map((p) => p.label);
    expect(labels({ down: EVEN, backers: 3 })).toEqual(["5", "3", "1", "5"]);
    expect(labels({ down: EVEN, backers: 3, ask: 2 })).toEqual([
      "5",
      "3",
      "?",
      "5",
    ]);
  });

  it("puts the linemen on the line and the linebackers behind them, in the middle", () => {
    const defense = frontDefense({ down: ODD5, backers: 2 });
    const depth = (role: string) =>
      defense.filter((p) => p.role === role).map((p) => p.dy);
    expect(Math.max(...depth("LB"))).toBeLessThan(Math.min(...depth("DL")));
    const xs = defense.filter((p) => p.role === "LB").map((p) => p.x);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBe(WIDTH / 2);
  });

  it("refuses a front that is not 11 defenders", () => {
    expect(() => frontDefense({ down: EVEN, backers: 4 })).toThrow(RangeError);
    expect(() => frontDefense({ down: ODD3, backers: 3 })).toThrow(RangeError);
    expect(() =>
      frontDefense({ down: ODD5, backers: 2, backs: "dime" }),
    ).toThrow(RangeError);
  });

  it("is odd with three or five down linemen, and even with four", () => {
    expect(frontKind(EVEN)).toBe("even");
    expect(frontKind(ODD3)).toBe("odd");
    expect(frontKind(ODD5)).toBe("odd");
  });

  it("says in its aria-label what it draws: odd or even, the counts, and the asked lineman", () => {
    const svg = frontDiagram({ down: ODD5, backers: 2, ask: 3, gaps: true });
    expect(svg).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" role="img"/);
    expect(svg).toContain("An odd front, five down linemen, two linebackers");
    expect(svg).toContain("four defensive backs");
    expect(svg).toContain("a lineman, whose technique is asked");
    expect(svg).toContain("technique 5 on the left");
    expect(frontDiagram({ down: EVEN, backers: 3 })).toContain("An even front");
    expect(times(svg, 'data-side="defense"')).toBe(11);
    expect(times(svg, 'data-side="offense"')).toBe(6);
    expect(svg).not.toMatch(CLASH);
  });
});

describe("the gaps", () => {
  it("are lettered A to D between the players they lie between, only when asked", () => {
    const line = offensiveLine();
    const gaps = gapsOf();
    expect(gaps.map((g) => g.letter).toSorted()).toEqual([
      "A",
      "A",
      "B",
      "B",
      "C",
      "D",
    ]);
    const xs = line.map((p) => p.x).toSorted((a, b) => a - b);
    for (const g of gaps.filter((g) => g.letter !== "D")) {
      const inside = xs.filter((x) => x < g.x).length;
      expect(xs[inside - 1]).toBeLessThan(g.x);
      expect(xs[inside]).toBeGreaterThan(g.x);
    }
    expect(
      Math.min(...gaps.filter((g) => g.letter === "D").map((g) => g.x)),
    ).toBeGreaterThan(xs.at(-1) ?? 0);
    const spec = { down: EVEN, backers: 3 } as const;
    expect(times(frontDiagram({ ...spec, gaps: true }), "data-gap=")).toBe(6);
    expect(frontDiagram(spec)).not.toContain("data-gap");
  });
});

describe("the technique ladder", () => {
  const svg = techniqueLadder();

  it("shows each technique number, with a 9 only beside the tight end, and the gap letters", () => {
    for (const t of TECHNIQUES) {
      expect(svg).toContain(`data-technique="${String(t)}"`);
    }
    expect(times(svg, 'data-technique="9"')).toBe(1);
    expect(times(svg, 'data-technique="3"')).toBe(2);
    expect(times(svg, "data-gap=")).toBe(6);
    expect(svg).toContain("wide 9");
  });

  it("says in its aria-label what the numbers and the letters mean", () => {
    expect(svg).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" role="img"/);
    expect(svg).toContain("5 on the tackle's outside shoulder");
    expect(svg).toContain("D outside the tight end");
    expect(svg).not.toMatch(CLASH);
  });
});

describe("the box", () => {
  const draw = (kind: keyof typeof ALIGNMENTS, offense = "21") =>
    defenseScene(offenseFormation(offense), ALIGNMENTS[kind], { box: true });

  it("counts the defenders between the tackles and about five yards deep, and says so in the corner", () => {
    expect(draw("light").box?.count).toBe(6);
    expect(draw("light").title).toBe("6 in the box");
    expect(draw("heavy").box?.count).toBe(8);
    expect(draw("heavy").title).toBe("8 in the box");
  });

  it("leaves out the deep safeties, the corners, and ends who stand outside the tackles", () => {
    const wide = defenseScene(
      offenseFormation("21"),
      defenseFormation("base"),
      {
        box: true,
      },
    );
    expect(wide.box?.count).toBe(3);
    const box = draw("heavy").box;
    expect(box?.x).toBeLessThan(132);
    expect((box?.x ?? 0) + (box?.w ?? 0)).toBeGreaterThan(228);
    expect(box?.dy).toBeLessThan(-50);
  });

  it("draws the outline inside the view box, and counts the blockers the same way", () => {
    const svg = defenseDiagram({
      offense: "21",
      defense: ALIGNMENTS.light,
      box: true,
    });
    expect(svg).toContain('data-box="6"');
    expect(svg).toContain("seven blockers, six defenders in the box");
    expect(svg).not.toMatch(CLASH);
    expect(blockers(offenseFormation("21"))).toBe(7);
    expect(blockers(offenseFormation("11"))).toBe(6);
    expect(blockers(offenseFormation("12"))).toBe(7);
    expect(() => boxOf([])).toThrow(RangeError);
  });
});

describe("the alignments", () => {
  it.each(Object.entries(ALIGNMENTS))(
    "%s: 11 defenders, 4, 5 or 6 backs, in the view box and apart",
    (_name, defense) => {
      expect(defense).toHaveLength(11);
      expect([4, 5, 6]).toContain(roles(defense, "CB", "NB", "S"));
      const players = [...offenseFormation("21"), ...defense];
      const at = players.map((p) => ({ x: p.x, y: 98 + p.dy }));
      for (const [i, a] of at.entries()) {
        expect(Math.min(a.x, a.y, WIDTH - a.x)).toBeGreaterThanOrEqual(
          MARKER / 2,
        );
        const apart = at
          .slice(i + 1)
          .map((b) => Math.hypot(a.x - b.x, a.y - b.y));
        expect(Math.min(MARKER, ...apart)).toBe(MARKER);
      }
    },
  );
});
