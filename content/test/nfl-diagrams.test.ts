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
  type ArrowSpec,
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

describe("arrows", () => {
  const JET: ArrowSpec = {
    who: "slot",
    via: [
      [180, 60],
      [290, 60],
    ],
    motion: true,
    note: "the slot receiver goes in motion across the formation",
  };
  const FOLLOW: ArrowSpec = {
    who: "nickel",
    side: "defense",
    via: [
      [180, -20],
      [290, -26],
    ],
    note: "the nickel back follows him",
  };
  const draw = (...arrows: ArrowSpec[]) =>
    scene({ offense: "11", defense: "nickel", arrows });
  const start = (svg: string, kind: string) => {
    const m = new RegExp(
      `data-arrow="${kind}"><path d="M([\\d.]+) ([\\d.]+)`,
    ).exec(svg);
    return [Number(m?.[1]), Number(m?.[2])] as const;
  };

  it("starts at its player, offense or defense, and ends inside the view box", () => {
    const s = draw(JET, FOLLOW);
    expect(s.arrows).toHaveLength(2);
    for (const a of s.arrows ?? []) {
      const p = s.players[a.player];
      expect(a.points[0]).toEqual([p?.x, s.losY + (p?.dy ?? NaN)]);
      for (const [x, y] of a.points) {
        expect(Math.min(x, y, WIDTH - x, s.height - y)).toBeGreaterThanOrEqual(
          6,
        );
      }
    }
    expect(s.arrows?.[0]?.motion).toBe(true);
    expect(s.arrows?.[1]?.motion).toBe(false);
    expect(s.players[s.arrows?.[1]?.player ?? -1]?.side).toBe("defense");
  });

  it("is drawn just outside its player's marker, dashed for motion and solid for a path", () => {
    const s = draw(JET, FOLLOW);
    const svg = renderScene(s, "x");
    const jet = s.players[s.arrows?.[0]?.player ?? -1];
    const [x, y] = start(svg, "motion");
    const gap = Math.hypot(x - (jet?.x ?? 0), y - (s.losY + (jet?.dy ?? 0)));
    expect(gap).toBeGreaterThan(MARKER / 2);
    expect(gap).toBeLessThan(MARKER);
    expect(times(svg, 'data-arrow="motion"')).toBe(1);
    expect(times(svg, 'data-arrow="route"')).toBe(1);
    expect(times(svg, "stroke-dasharray")).toBe(1);
    expect(svg).not.toMatch(CLASH);
    // each head is a small closed triangle of its own, not a marker
    expect(times(svg, 'Z" style')).toBe(2);
  });

  it("makes room below the players for an arrow that goes deeper", () => {
    const deep: ArrowSpec = {
      who: "RB",
      via: [
        [150, 120],
        [96, 116],
      ],
      note: "the back loops behind the quarterback",
    };
    expect(draw(deep).height).toBeGreaterThan(draw().height);
  });

  it("says in the aria-label what each arrow shows, and what dashed means", () => {
    const svg = fieldDiagram({
      offense: "11",
      defense: "nickel",
      arrows: [JET, FOLLOW],
    });
    expect(svg).toContain("Dashed arrows are motion before the snap");
    expect(svg).toContain("The slot receiver goes in motion");
    expect(svg).toContain("The nickel back follows him");
    expect(fieldDiagram({ offense: "11" })).not.toContain("data-arrow");
  });

  it("refuses an arrow with no player, or one too short to show its head", () => {
    expect(() => draw({ ...JET, who: "kicker" })).toThrow(RangeError);
    expect(() => draw({ ...JET, via: [[84, 40]] })).toThrow(RangeError);
    expect(() => draw({ ...JET, via: [] })).toThrow(RangeError);
  });

  it("takes the player nearest `near` when a label is on both sides", () => {
    const four = (near?: number) =>
      scene({
        offense: "10",
        arrows: [{ ...JET, ...(near === undefined ? {} : { near }) }],
      });
    const first = (s: ReturnType<typeof four>) =>
      s.players[s.arrows?.[0]?.player ?? -1]?.x;
    expect(first(four(300))).toBe(300);
    expect(first(four(60))).toBe(78);
    expect(first(four())).toBe(78);
  });

  it("escapes the note in the aria-label", () => {
    const svg = fieldDiagram({
      offense: "11",
      arrows: [{ ...JET, note: 'a "<b>" note' }],
    });
    expect(svg).not.toContain("<b>");
    expect(svg).toContain("A &quot;&lt;b&gt;&quot; note");
  });
});
