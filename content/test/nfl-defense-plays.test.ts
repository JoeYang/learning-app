import { describe, expect, it } from "vitest";
import {
  LINE,
  MARKER,
  WIDTH,
  defenseFormation,
  lookFormation,
  offenseFormation,
} from "../src/nfl/diagrams";
import {
  ALIGNMENTS,
  COVERAGES,
  LEVERAGES,
  STEP,
  TECHNIQUES,
  blockers,
  boxOf,
  coverageDiagram,
  coverageShell,
  defenseDiagram,
  defenseScene,
  rushers,
  frontDefense,
  frontDiagram,
  frontKind,
  leveragePanels,
  gapsOf,
  offensiveLine,
  techniqueLadder,
  techniqueX,
  type Down,
  type FrontSpec,
  type Callout,
  type PathSpec,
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

describe("rush paths", () => {
  const BLITZ: PathSpec = {
    kind: "rush",
    who: "LB",
    near: 210,
    via: [
      [192, -8],
      [192, 40],
    ],
    note: "a linebacker rushes through the A gap",
  };
  const DROP: PathSpec = {
    kind: "move",
    who: "DL",
    near: 120,
    via: [[118, -56]],
    note: "the end drops back",
  };
  const shotgun = lookFormation({ backfield: "shotgun", set: "2x2" });
  const draw = (...paths: PathSpec[]) =>
    defenseScene(shotgun, ALIGNMENTS.light, { paths });

  it("starts at a defender, and ends inside the view box", () => {
    const s = draw(BLITZ, DROP);
    expect(s.paths).toHaveLength(2);
    for (const path of s.paths) {
      const p = s.players[path.player];
      expect(p?.side).toBe("defense");
      expect(path.points[0]).toEqual([p?.x, s.losY + (p?.dy ?? NaN)]);
      for (const [x, y] of path.points) {
        expect(Math.min(x, y, WIDTH - x, s.height - y)).toBeGreaterThanOrEqual(
          6,
        );
      }
    }
    expect(s.players[s.paths[0]?.player ?? -1]?.role).toBe("LB");
  });

  it("takes the defender nearest `near`, and refuses an offensive player or a path too short to draw", () => {
    expect(draw(BLITZ).players[draw(BLITZ).paths[0]?.player ?? -1]?.x).toBe(
      210,
    );
    expect(() => draw({ ...BLITZ, who: "QB" })).toThrow(RangeError);
    expect(() => draw({ ...BLITZ, who: "kicker" })).toThrow(RangeError);
    expect(() => draw({ ...BLITZ, via: [[205, -40]] })).toThrow(RangeError);
    expect(() => draw({ ...BLITZ, via: [] })).toThrow(RangeError);
  });

  it("counts how many rush: the four linemen, plus a blitzer, minus a lineman who drops", () => {
    expect(draw(BLITZ).title).toBe("5 rush");
    expect(draw(BLITZ, DROP).title).toBe("4 rush");
    expect(draw().title).toBeUndefined();
    const s = draw(BLITZ, DROP);
    expect(rushers(s.players, s.paths)).toBe(4);
  });

  it("is drawn red for a rush and blue for a move, with a closed triangle for a head and no marker", () => {
    const svg = defenseDiagram({
      offense: shotgun,
      defense: ALIGNMENTS.light,
      paths: [BLITZ, DROP],
    });
    expect(times(svg, 'data-path="rush"')).toBe(1);
    expect(times(svg, 'data-path="move"')).toBe(1);
    expect(times(svg, 'Z" style')).toBe(2);
    expect(svg).toContain("stroke:var(--red)");
    expect(svg).toContain("stroke:var(--blue)");
    expect(svg).not.toMatch(CLASH);
  });

  it("makes room below the players for a path that goes deeper", () => {
    const deep = {
      ...BLITZ,
      via: [
        [192, -8],
        [192, 120],
      ],
    } as PathSpec;
    expect(draw(deep).height).toBeGreaterThan(draw(BLITZ).height);
  });

  it("says in the aria-label who rushes and what each path does, with escaped words", () => {
    const svg = defenseDiagram({
      offense: shotgun,
      defense: ALIGNMENTS.light,
      paths: [BLITZ, { ...DROP, note: 'drops <b> "back"' }],
    });
    expect(svg).toContain("Offense in 11 personnel");
    expect(svg).toContain(
      "four linemen, two linebackers, five defensive backs",
    );
    expect(svg).toContain("Red arrows are pass rushers");
    expect(svg).toContain("A linebacker rushes through the A gap.");
    expect(svg).toContain("Drops &lt;b&gt; &quot;back&quot;.");
    expect(svg).not.toContain("<b>");
  });

  it("lets two linemen swap paths: a stunt is two rushes that cross", () => {
    const tackle: PathSpec = {
      kind: "rush",
      who: "DL",
      near: 216,
      via: [
        [230, 6],
        [248, 32],
      ],
      note: "the tackle slants outside",
    };
    const end: PathSpec = {
      kind: "rush",
      who: "DL",
      near: 240,
      via: [
        [252, -38],
        [222, -34],
        [212, 30],
      ],
      note: "the end loops inside behind him",
    };
    const [a, b] = draw(tackle, end).paths;
    const crosses = (p: readonly (readonly [number, number])[], q: typeof p) =>
      p.slice(1).some(([x2, y2], i) => {
        const [x1, y1] = p[i] ?? [0, 0];
        return q.slice(1).some(([x4, y4], j) => {
          const [x3, y3] = q[j] ?? [0, 0];
          const side = (
            ax: number,
            ay: number,
            bx: number,
            by: number,
            cx: number,
            cy: number,
          ) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
          return (
            side(x1, y1, x2, y2, x3, y3) !== side(x1, y1, x2, y2, x4, y4) &&
            side(x3, y3, x4, y4, x1, y1) !== side(x3, y3, x4, y4, x2, y2)
          );
        });
      });
    expect(crosses(a?.points ?? [], b?.points ?? [])).toBe(true);
    expect(draw(tackle, end).title).toBe("4 rush");
  });

  it("joins a defender to the receiver he covers with a dotted line under the players", () => {
    const man: PathSpec = {
      kind: "man",
      who: "CB",
      near: 30,
      to: "X",
      note: "the corner covers the receiver on the left",
    };
    const s = draw(man);
    const path = s.paths[0];
    const [from, to] = path?.points ?? [];
    expect(s.players[path?.player ?? -1]?.side).toBe("defense");
    expect(s.players[path?.target ?? -1]?.side).toBe("offense");
    expect(s.players[path?.target ?? -1]?.label).toBe("X");
    expect(from).toEqual([30, s.losY - 30]);
    expect(to?.[0]).toBe(s.players[path?.target ?? -1]?.x);
    const svg = defenseDiagram({
      offense: shotgun,
      defense: ALIGNMENTS.light,
      paths: [man],
    });
    expect(svg.indexOf('data-path="man"')).toBeLessThan(
      svg.indexOf('data-side="'),
    );
    expect(svg).toContain("stroke-dasharray:2 3");
    expect(svg).not.toContain('Z" style');
    expect(svg).toContain("Dotted lines join a defender");
    expect(() => draw({ kind: "man", who: "CB", note: "no receiver" })).toThrow(
      RangeError,
    );
    expect(draw(man).title).toBeUndefined();
  });

  it("starts a defender's path just outside his X mark and a route just outside the circle", () => {
    const start = (kind: string) => {
      const m = new RegExp(
        `data-path="${kind}"><path d="M([\\d.]+) ([\\d.]+)`,
      ).exec(
        defenseDiagram({
          offense: shotgun,
          defense: ALIGNMENTS.light,
          paths: [
            BLITZ,
            { kind: "route", who: "X", via: [[30, 40]], note: "x" },
          ],
        }),
      );
      return [Number(m?.[1]), Number(m?.[2])] as const;
    };
    const gap = (kind: string, x: number, y: number) =>
      Math.hypot(start(kind)[0] - x, start(kind)[1] - y);
    // an X mark reaches 6 from its center, and a circle 10
    expect(gap("rush", 210, 98 - 50)).toBeGreaterThan(6);
    expect(gap("rush", 210, 98 - 50)).toBeLessThan(MARKER / 2);
    expect(gap("route", 30, 98 + 13)).toBeGreaterThan(MARKER / 2);
    expect(gap("route", 30, 98 + 13)).toBeLessThan(MARKER);
  });

  it("draws a route from an offensive player, in black", () => {
    const route: PathSpec = {
      kind: "route",
      who: "X",
      via: [[30, 40]],
      note: "the receiver on the left runs deep",
    };
    const s = draw(route);
    expect(s.players[s.paths[0]?.player ?? -1]?.label).toBe("X");
    expect(
      defenseDiagram({
        offense: shotgun,
        defense: ALIGNMENTS.light,
        paths: [route],
      }),
    ).toContain("stroke:var(--ink);stroke-width:2");
  });
});

describe("coverage shells", () => {
  const look = lookFormation({ backfield: "under", set: "2x2" });
  const DEEP = -70;
  const scene = (name: (typeof COVERAGES)[number]) => {
    const shell = coverageShell(name);
    return defenseScene(look, shell.defense, {
      zones: shell.zones,
      paths: shell.paths,
    });
  };
  const deepOnes = (name: (typeof COVERAGES)[number]) =>
    coverageShell(name).defense.filter((p) => p.dy <= DEEP);

  it.each(COVERAGES)(
    "Cover %s: 11 defenders with five backs, inside the view box and apart",
    (name) => {
      const s = scene(name);
      const team = s.players.filter((p) => p.side === "defense");
      expect(team).toHaveLength(11);
      expect(roles(team, "CB", "NB", "S")).toBe(5);
      const at = s.players.map((p) => ({ x: p.x, y: s.losY + p.dy }));
      for (const [i, a] of at.entries()) {
        expect(
          Math.min(a.x, a.y, WIDTH - a.x, s.height - a.y),
        ).toBeGreaterThanOrEqual(MARKER / 2);
        const apart = at
          .slice(i + 1)
          .map((b) => Math.hypot(a.x - b.x, a.y - b.y));
        expect(Math.min(MARKER, ...apart)).toBe(MARKER);
      }
    },
  );

  it("shades deep zones that do not overlap, with each deep defender in one of them", () => {
    const counts = { "0": 0, "1": 0, "2": 2, "3": 3, "4": 4, "6": 3 };
    for (const name of COVERAGES) {
      const { zones } = coverageShell(name);
      expect(zones, name).toHaveLength(counts[name]);
      for (const [i, a] of zones.entries()) {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(WIDTH);
        for (const b of zones.slice(i + 1)) {
          const apart =
            a.x + a.w <= b.x ||
            b.x + b.w <= a.x ||
            a.dy + a.h <= b.dy ||
            b.dy + b.h <= a.dy;
          expect(apart, `${name}: ${a.label} and ${b.label}`).toBe(true);
        }
      }
      if (zones.length === 0) continue;
      expect(deepOnes(name), name).toHaveLength(zones.length);
      for (const d of deepOnes(name)) {
        const holding = zones.filter((z) => d.x >= z.x && d.x <= z.x + z.w);
        expect(holding, `${name}: the defender at ${String(d.x)}`).toHaveLength(
          1,
        );
      }
    }
  });

  it("leaves the middle closed with one deep safety and open with two, as the course teaches", () => {
    const safeties = (name: (typeof COVERAGES)[number]) =>
      deepOnes(name).filter((p) => p.role === "S").length;
    expect(COVERAGES.map(safeties)).toEqual([0, 1, 2, 1, 2, 2]);
  });

  it("covers man to man in Cover 0 and 1: each line joins a defender to a different receiver", () => {
    for (const [name, lines] of [
      ["0", 5],
      ["1", 5],
    ] as const) {
      const s = scene(name);
      const men = s.paths.filter((p) => p.kind === "man");
      expect(men, name).toHaveLength(lines);
      for (const m of men) {
        expect(s.players[m.player]?.side).toBe("defense");
        expect(s.players[m.target ?? -1]?.side).toBe("offense");
      }
      expect(new Set(men.map((m) => m.target)).size).toBe(lines);
    }
    expect(scene("2").paths).toEqual([]);
  });

  it("sends the two linebackers in Cover 0, which is man with a blitz", () => {
    const s = scene("0");
    expect(s.paths.filter((p) => p.kind === "rush")).toHaveLength(2);
    expect(s.title).toBe("6 rush");
    expect(scene("1").paths.some((p) => p.kind === "rush")).toBe(false);
  });

  it("rotates a safety at the snap: two deep before it, one deep after", () => {
    const back = (x: number) =>
      ({ kind: "move", who: "S", near: x, note: "a safety rotates" }) as const;
    const s = defenseScene(look, ALIGNMENTS.light, {
      paths: [
        { ...back(120), via: [[182, -80]] },
        { ...back(240), via: [[240, -48]] },
      ],
    });
    const tips = s.paths.map((p) => p.points.at(-1));
    expect(tips).toEqual([
      [182, s.losY - 80],
      [240, s.losY - 48],
    ]);
    expect(
      ALIGNMENTS.light.filter((p) => p.role === "S" && p.dy <= DEEP),
    ).toHaveLength(2);
    expect(s.paths.map((p) => s.players[p.player]?.role)).toEqual(["S", "S"]);
  });

  it("says in its aria-label the coverage, the zones and the routes that run against it", () => {
    const svg = coverageDiagram("3", {
      routes: [
        {
          kind: "route",
          who: "X",
          via: [[30, 70]],
          note: "the left receiver runs deep",
        },
      ],
    });
    expect(svg).toContain("Cover 3. Offense in 11 personnel");
    expect(svg).toContain("Shaded deep zones: a third, a third, a third.");
    expect(svg).toContain("Black arrows are routes");
    expect(svg).toContain("The left receiver runs deep.");
    expect(svg).not.toMatch(CLASH);
    expect(coverageDiagram("1")).toContain("Dotted lines join a defender");
  });
});

describe("callouts", () => {
  const shotgun = lookFormation({ backfield: "shotgun", set: "2x2" });
  const MIKE: Callout = {
    n: 1,
    x: 180,
    dy: -73,
    note: "the middle linebacker",
  };
  const SAFETIES: Callout = { n: 2, x: 148, dy: -84, note: "the safeties" };
  const BOX: Callout = { n: 3, x: 262, dy: -50, note: "the box" };

  it("number the marks 1, 2, 3 in order, and say what each points at in the aria-label", () => {
    const svg = defenseDiagram({
      offense: shotgun,
      defense: ALIGNMENTS.base,
      box: true,
      callouts: [MIKE, SAFETIES, BOX],
    });
    expect(times(svg, "data-callout=")).toBe(3);
    expect(svg).toContain(
      "Numbered marks: 1, the middle linebacker; 2, the safeties; 3, the box.",
    );
    expect(svg).not.toMatch(CLASH);
    expect(
      defenseDiagram({ offense: shotgun, defense: ALIGNMENTS.base }),
    ).not.toContain("data-callout");
  });

  it("refuse a mark out of order, outside the field or on top of a player", () => {
    const draw = (...callouts: Callout[]) =>
      defenseScene(shotgun, ALIGNMENTS.base, { callouts });
    expect(() => draw(SAFETIES, MIKE)).toThrow(RangeError);
    expect(() => draw({ ...MIKE, n: 2 })).toThrow(RangeError);
    expect(() => draw({ ...MIKE, x: 2 })).toThrow(RangeError);
    expect(() => draw({ ...MIKE, dy: -50 })).toThrow(RangeError);
    expect(() => draw({ ...MIKE, dy: -96 })).toThrow(RangeError);
  });
});

describe("the leverage panels", () => {
  const svg = leveragePanels();
  const spot = (lev: string) => {
    const group = new RegExp(
      `data-leverage="${lev}"><circle cx="([\\d.]+)"[^>]*/><path d="M([\\d.]+)`,
    ).exec(svg);
    return { receiver: Number(group?.[1]), defender: Number(group?.[2]) + 6 };
  };

  it("stand the defender on the receiver's inside shoulder, head up, or on his outside shoulder", () => {
    expect(LEVERAGES).toEqual(["inside", "head up", "outside"]);
    const [inside, head, outside] = LEVERAGES.map(spot);
    // the sideline is at the right of each panel, so the middle of the field is to the left
    expect(inside?.defender).toBeLessThan(inside?.receiver ?? 0);
    expect(head?.defender).toBe(head?.receiver);
    expect(outside?.defender).toBeGreaterThan(outside?.receiver ?? 0);
  });

  it("draws an arrow to where the receiver has room, except head up, and says so in words", () => {
    expect(times(svg, 'data-path="route"')).toBe(2);
    expect(svg).toContain("room outside");
    expect(svg).toContain("room inside");
    expect(svg).toContain(
      "Inside leverage: the defender is on the receiver's inside shoulder, so the receiver has room outside.",
    );
    expect(svg).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" role="img"/);
    expect(svg).not.toMatch(CLASH);
  });
});
