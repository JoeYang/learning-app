import { describe, expect, it } from "vitest";
import {
  DEFENSES,
  LINE,
  MARKER,
  WIDTH,
  fieldDiagram,
  offenseFormation,
  parsePersonnel,
  personnelStrip,
  renderScene,
  scene,
  type FieldSpec,
} from "../src/nfl/diagrams";

/** Every code the drawings take: up to 2 backs, 3 tight ends and 4 receivers. */
const CODES = [0, 1, 2].flatMap((b) =>
  [0, 1, 2, 3].filter((t) => b + t > 0).map((t) => `${String(b)}${String(t)}`),
);
const BACKS = { base: 4, nickel: 5, dime: 6 } as const;
const times = (text: string, part: string) => text.split(part).length - 1;
const roles = (team: readonly { role: string }[], ...names: string[]) =>
  team.filter((p) => names.includes(p.role)).length;
const CLASH = /\sid=|<marker|<defs|url\(#/;

describe("personnel codes", () => {
  it("are backs, then tight ends, and the receivers are the rest of 5", () => {
    expect(parsePersonnel("13")).toEqual({
      backs: 1,
      tightEnds: 3,
      receivers: 1,
    });
  });

  it.each(["", "2", "211", "2a", "-1", "33", "60"])("refuse %j", (code) => {
    expect(() => parsePersonnel(code)).toThrow(RangeError);
  });

  it("refuses what the drawings do not take", () => {
    expect(() => offenseFormation("00")).toThrow(RangeError);
    expect(() => offenseFormation("01", { out: "RB" })).toThrow(RangeError);
  });
});

describe("a field drawing", () => {
  const specs: FieldSpec[] = [
    ...CODES.flatMap((offense) => [
      { offense },
      ...DEFENSES.map((defense) => ({ offense, defense })),
    ]),
    { offense: "11", out: "RB", defense: "nickel" },
    { offense: "21", out: "RB" },
    { offense: "12", out: "TE", defense: "base" },
    { offense: "13", out: "TE" },
  ];

  it.each(specs.map((s) => [JSON.stringify(s), s] as const))(
    "%s: 11 on a side, 7 on the line, no tight end covered, all inside the view box and apart",
    (_name, spec) => {
      const s = scene(spec);
      const team = (side: string) => s.players.filter((p) => p.side === side);
      expect(team("offense")).toHaveLength(11);
      expect(
        team("offense").filter((p) => p.dy === LINE).length,
      ).toBeGreaterThanOrEqual(7);
      const p = parsePersonnel(spec.offense);
      expect(roles(s.players, "QB", "C", "OL")).toBe(6);
      expect([
        roles(s.players, "RB", "FB"),
        roles(s.players, "TE"),
        roles(s.players, "WR"),
      ]).toEqual([p.backs, p.tightEnds, p.receivers]);
      const line = team("offense").filter((p) => p.dy === LINE);
      for (const te of line.filter((p) => p.role === "TE")) {
        const side = Math.sign(te.x - 180);
        const outside = (p: { x: number }) =>
          Math.sign(p.x - 180) === side &&
          Math.abs(p.x - 180) > Math.abs(te.x - 180);
        expect(
          line.filter(outside),
          `the TE at ${String(te.x)} is covered`,
        ).toEqual([]);
      }
      if (spec.defense !== undefined) {
        expect(team("defense")).toHaveLength(11);
        expect(roles(team("defense"), "CB", "NB", "S")).toBe(
          BACKS[spec.defense],
        );
      }
      const at = s.players.map((p) => ({ x: p.x, y: s.losY + p.dy }));
      for (const [i, a] of at.entries()) {
        const edge = Math.min(a.x, a.y, WIDTH - a.x, s.height - a.y);
        expect(edge).toBeGreaterThanOrEqual(MARKER / 2);
        const apart = at
          .slice(i + 1)
          .map((b) => Math.hypot(a.x - b.x, a.y - b.y));
        expect(Math.min(MARKER, ...apart)).toBe(MARKER);
      }
    },
  );

  it("draws 11 and 11, and says in its aria-label what it draws", () => {
    const svg = fieldDiagram({ offense: "21", defense: "base", legend: true });
    expect(svg).toMatch(
      /^<svg viewBox="0 0 360 \d+" width="360" role="img" aria-label="[^"]+"/,
    );
    expect(times(svg, 'data-side="offense"')).toBe(11);
    expect(times(svg, 'data-side="defense"')).toBe(11);
    expect(svg).toContain(
      "21 personnel: two backs, one tight end, two receivers",
    );
    expect(svg).toContain("a base defense with four defensive backs");
    expect(svg).not.toMatch(CLASH);
    expect(fieldDiagram({ offense: "11" })).not.toContain("defense");
  });

  it("escapes every label and the aria-label", () => {
    const player = {
      side: "offense",
      role: "QB",
      x: 50,
      dy: 30,
      label: '<b>&"',
    } as const;
    const svg = renderScene(
      { height: 90, losY: 20, legend: false, players: [player] },
      'a "b" <c>',
    );
    expect(svg).not.toContain("<b>");
    expect(svg).toContain("&lt;b&gt;&amp;&quot;");
    expect(svg).toContain('aria-label="a &quot;b&quot; &lt;c&gt;"');
  });
});

describe("the personnel strip", () => {
  it("draws five boxes for each code: backs, tight ends, receivers", () => {
    const svg = personnelStrip(["11", "21", "13"]);
    expect(times(svg, 'data-box="back"')).toBe(1 + 2 + 1);
    expect(times(svg, 'data-box="te"')).toBe(1 + 1 + 3);
    expect(times(svg, 'data-box="wr"')).toBe(3 + 2 + 1);
    expect(svg).toMatch(
      /aria-label="[^"]*21: two backs, one tight end, two receivers/,
    );
    expect(svg).not.toMatch(CLASH);
    expect(() => personnelStrip(["21", "9"])).toThrow(RangeError);
  });
});
