import { describe, expect, it } from "vitest";
import {
  DEFENSES,
  backfieldPanels,
  defenseFormation,
  lookFormation,
  strength,
  yardStrip,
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
  type Player,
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

/** The named looks, each with the personnel it has: the quarterback and backs, then the receivers. */
const LOOKS: readonly (readonly [FieldSpec, string])[] = [
  ...(["I", "offset", "split"] as const).map(
    (backfield) => [{ backfield }, "21"] as const,
  ),
  ...(["under", "shotgun", "pistol"] as const).flatMap((backfield) =>
    (["2x2", "3x1", "bunch", "stack"] as const).map(
      (set) => [{ backfield, set }, "11"] as const,
    ),
  ),
  [{ set: "empty" }, "11"],
];

/** Every look, bare, then with each defense (shaded each way), tight, and turned around. */
const LOOK_SPECS = LOOKS.flatMap(([look, code]) =>
  [{}, { tight: true }, { mirror: true }].flatMap((change) =>
    [undefined, ...DEFENSES].map(
      (defense, i) =>
        [
          {
            ...look,
            ...change,
            ...(defense === undefined
              ? {}
              : { defense, shade: i % 2 === 0 ? "left" : "right" }),
          },
          code,
        ] as const,
    ),
  ),
) as readonly (readonly [FieldSpec, string])[];

describe("a field drawing", () => {
  const specs: (readonly [FieldSpec, string])[] = [
    ...CODES.flatMap((offense) =>
      [undefined, ...DEFENSES].map(
        (defense) =>
          [{ offense, ...(defense ? { defense } : {}) }, offense] as const,
      ),
    ),
    [{ offense: "11", out: "RB", defense: "nickel" }, "11"],
    [{ offense: "21", out: "RB" }, "21"],
    [{ offense: "12", out: "TE", defense: "base" }, "12"],
    [{ offense: "13", out: "TE" }, "13"],
    ...LOOK_SPECS,
  ];

  it.each(specs.map(([s, code]) => [JSON.stringify(s), s, code] as const))(
    "%s: 11 on a side, 7 on the line, no tight end covered, all inside the view box and apart",
    (_name, spec, code) => {
      const s = scene(spec);
      const team = (side: string) => s.players.filter((p) => p.side === side);
      expect(team("offense")).toHaveLength(11);
      expect(
        team("offense").filter((p) => p.dy === LINE).length,
      ).toBeGreaterThanOrEqual(7);
      expect(team("offense").filter((p) => p.dy !== LINE)).toSatisfy(
        (off: unknown[]) => off.length <= 4,
      );
      const p = parsePersonnel(code);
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

describe("named looks", () => {
  const play = (spec: FieldSpec) => scene(spec).players;
  const qb = (spec: FieldSpec) => {
    const found = play(spec).find((p) => p.role === "QB");
    if (found === undefined) throw new Error("no quarterback");
    return found;
  };
  const backs = (spec: FieldSpec) =>
    play(spec).filter((p) => p.role === "RB" || p.role === "FB");
  const wides = (spec: FieldSpec) =>
    play(spec).filter((p) => p.role === "WR" && p.x > 180);

  it("stands the quarterback closest under center, then in the pistol, then in the shotgun", () => {
    const depth = (backfield: "under" | "pistol" | "shotgun") =>
      qb({ backfield }).dy;
    expect(depth("under")).toBeLessThan(depth("pistol"));
    expect(depth("pistol")).toBeLessThan(depth("shotgun"));
  });

  it("stands the backs in an I behind the quarterback, offset to a side, or split beside each other", () => {
    const i = backs({ backfield: "I" });
    expect(i.map((p) => p.x)).toEqual([180, 180]);
    expect(i[0]?.dy).toBeLessThan(i[1]?.dy ?? 0);
    const offset = backs({ backfield: "offset" });
    expect(offset.filter((p) => p.x === 180)).toHaveLength(1);
    expect(offset.find((p) => p.role === "FB")?.x).not.toBe(180);
    const split = backs({ backfield: "split" });
    expect(split.map((p) => p.dy)).toEqual([split[0]?.dy, split[0]?.dy]);
    expect(split.map((p) => p.x - 180).sort((a, b) => a - b)).toEqual([
      -30, 30,
    ]);
  });

  it("puts one back behind the quarterback, or beside him in the shotgun, and none in an empty set", () => {
    expect(backs({ backfield: "under" })[0]?.x).toBe(180);
    expect(backs({ backfield: "pistol" })[0]?.x).toBe(180);
    expect(backs({ backfield: "shotgun" })[0]?.dy).toBe(
      qb({ backfield: "shotgun" }).dy,
    );
    expect(backs({ backfield: "shotgun" })[0]?.x).not.toBe(180);
    const [wide] = backs({ set: "empty" });
    expect(backs({ set: "empty" })).toHaveLength(1);
    expect(Math.abs((wide?.x ?? 180) - 180)).toBeGreaterThan(90);
    expect(Math.max(...play({ set: "empty" }).map((p) => p.dy))).toBe(
      qb({ set: "empty" }).dy,
    );
  });

  it("completes the half that is left out, and refuses a mix that does not exist", () => {
    expect(lookFormation({ set: "3x1" })).toEqual(
      lookFormation({ backfield: "shotgun", set: "3x1" }),
    );
    expect(lookFormation({ backfield: "I" })).toEqual(
      lookFormation({ backfield: "I", set: "pro" }),
    );
    expect(lookFormation({ set: "empty" })).toEqual(
      lookFormation({ backfield: "none", set: "empty" }),
    );
    for (const bad of [
      { backfield: "I", set: "3x1" },
      { backfield: "shotgun", set: "pro" },
      { backfield: "none", set: "2x2" },
      { backfield: "shotgun", set: "empty" },
    ] as const) {
      expect(() => scene(bad), JSON.stringify(bad)).toThrow(RangeError);
    }
    expect(() => scene({})).toThrow(RangeError);
  });

  it("packs a bunch closer than trips, and stacks two receivers one behind the other", () => {
    const width = (set: "3x1" | "bunch") => {
      const xs = wides({ set }).map((p) => p.x);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(width("bunch")).toBeLessThan(width("3x1"));
    expect(wides({ set: "bunch" })).toHaveLength(3);
    const stack = wides({ set: "stack" });
    expect(stack).toHaveLength(2);
    expect(stack[0]?.x).toBe(stack[1]?.x);
    expect(new Set(stack.map((p) => p.dy)).size).toBe(2);
  });

  it("counts the receivers on each side, a tight end and a back split wide too, and a tie goes to the tight end", () => {
    const of = (spec: FieldSpec) => strength(play(spec));
    expect(of({ set: "3x1" })).toEqual({ left: 1, right: 3, strong: "right" });
    expect(of({ set: "3x1", mirror: true })).toEqual({
      left: 3,
      right: 1,
      strong: "left",
    });
    expect(of({ set: "2x2" })).toEqual({ left: 2, right: 2, strong: "right" });
    expect(of({ set: "stack" })).toEqual({ left: 2, right: 2, strong: "left" });
    expect(of({ set: "empty" })).toEqual({
      left: 2,
      right: 3,
      strong: "right",
    });
    expect(of({ backfield: "I" })).toEqual({
      left: 1,
      right: 2,
      strong: "right",
    });
    const player = (role: string, x: number): Player => ({
      side: "offense",
      role,
      x,
      dy: LINE,
      label: role,
    });
    expect(
      strength([
        player("TE", 108),
        player("WR", 30),
        player("TE", 252),
        player("WR", 330),
      ]),
    ).toEqual({ left: 2, right: 2, strong: "even" });
  });

  it("pulls the receivers in for a tight split, turns the look around, and keeps the tight end", () => {
    const x = (spec: FieldSpec) =>
      play(spec)
        .filter((p) => p.label === "X")
        .map((p) => p.x);
    expect(
      Math.abs((x({ set: "2x2", tight: true })[0] ?? 0) - 180),
    ).toBeLessThan(Math.abs((x({ set: "2x2" })[0] ?? 0) - 180));
    const mirrored = play({ set: "3x1", mirror: true });
    const plain = play({ set: "3x1" });
    expect(mirrored.map((p) => p.x)).toEqual(plain.map((p) => 360 - p.x));
    expect(mirrored.map((p) => p.label)).toEqual(plain.map((p) => p.label));
    expect(
      play({ set: "2x2", tight: true }).find((p) => p.role === "TE")?.x,
    ).toBe(play({ set: "2x2" }).find((p) => p.role === "TE")?.x);
  });

  it("shades a defense toward a side without changing who is on the field", () => {
    for (const kind of DEFENSES) {
      const mean = (shade?: "left" | "right") => {
        const team = defenseFormation(kind, shade).filter(
          (p) => p.role === "LB" || p.role === "S",
        );
        return team.reduce((sum, p) => sum + p.x, 0) / team.length;
      };
      expect(mean("left")).toBeLessThan(mean());
      expect(mean("right")).toBeGreaterThan(mean());
      expect(defenseFormation(kind, "left").map((p) => p.role)).toEqual(
        defenseFormation(kind).map((p) => p.role),
      );
    }
  });

  it("puts the nickel back on the side a defense leans toward", () => {
    const nickel = (shade?: "left" | "right") =>
      defenseFormation("nickel", shade).find((p) => p.role === "NB")?.x;
    expect(nickel("left")).toBeLessThan(180);
    expect(nickel("right")).toBeGreaterThan(180);
  });

  it("says in its aria-label the look, the personnel and the strength", () => {
    const svg = fieldDiagram({
      set: "3x1",
      defense: "nickel",
      shade: "right",
    });
    expect(svg).toContain("11 personnel, shotgun, three by one");
    expect(svg).toContain("one receiver to the left and three to the right");
    expect(svg).toContain("strength is to the right");
    expect(fieldDiagram({ backfield: "I" })).toContain("I formation");
    expect(fieldDiagram({ set: "2x2" })).toContain("tight end");
    expect(fieldDiagram({ offense: "21" })).not.toContain("strength");
  });

  it("draws a title and shaded zones inside the view box, with escaped words", () => {
    const spec = {
      set: "3x1",
      title: 'a<b>"',
      zones: [
        { x: 240, dy: -4, w: 110, h: 52, label: "strong <side>", tone: "blue" },
        { x: 10, dy: 20, w: 100, h: 40, label: "space", tone: "amber" },
      ],
    } as const;
    const svg = fieldDiagram(spec);
    expect(svg).toContain("a&lt;b&gt;&quot;");
    expect(svg).toContain("strong &lt;side&gt;");
    expect(svg).not.toContain("<side>");
    expect(svg).toContain("Shaded: strong &lt;side&gt;, space.");
    expect(svg).not.toMatch(CLASH);
    expect(() =>
      scene({ ...spec, zones: [{ ...spec.zones[0], x: 300 }] }),
    ).toThrow(RangeError);
  });
});

describe("zone labels", () => {
  it("name a zone at its top when it lies above the line of scrimmage, and at its bottom when it lies below", () => {
    const svg = fieldDiagram({
      set: "3x1",
      defense: "base",
      zones: [
        { x: 6, dy: -92, w: 166, h: 90, label: "above", tone: "amber" },
        { x: 188, dy: 0, w: 166, h: 96, label: "below", tone: "blue" },
      ],
    });
    const y = (label: string) =>
      Number(
        new RegExp(`<text x="[\\d.]+" y="([\\d.]+)"[^>]*>${label}</text>`).exec(
          svg,
        )?.[1],
      );
    const los = scene({ set: "3x1", defense: "base" }).losY;
    expect(y("above")).toBe(los - 92 + 12);
    expect(y("below")).toBe(los + 96 - 5);
  });

  it("sit at the outer corner of a zone: left of the middle at its left, right of it at its right", () => {
    const svg = fieldDiagram({
      set: "3x1",
      zones: [
        { x: 6, dy: 0, w: 158, h: 96, label: "left", tone: "amber" },
        { x: 196, dy: 0, w: 158, h: 96, label: "right", tone: "blue" },
      ],
    });
    const at = (label: string) =>
      new RegExp(
        `<text x="([\\d.]+)" y="[\\d.]+" text-anchor="(\\w+)"[^>]*>${label}</text>`,
      )
        .exec(svg)
        ?.slice(1);
    expect(at("left")).toEqual(["11", "start"]);
    expect(at("right")).toEqual(["349", "end"]);
  });
});

describe("the backfield panels", () => {
  it("draw each name in a panel of its own: the center, the quarterback and the backs, with the name below", () => {
    const names = ["under", "shotgun", "pistol"] as const;
    const svg = backfieldPanels(names);
    expect(svg).toMatch(
      /^<svg viewBox="0 0 360 \d+" width="360" role="img" aria-label="[^"]+"/,
    );
    expect(times(svg, 'data-role="QB"')).toBe(3);
    expect(times(svg, 'data-role="C"')).toBe(3);
    expect(times(svg, 'data-role="RB"')).toBe(3);
    for (const title of ["under center", "shotgun", "pistol"]) {
      expect(svg).toContain(`>${title}</text>`);
    }
    expect(svg).toContain("The quarterback stands right behind the center");
    expect(svg).not.toMatch(CLASH);
    const two = backfieldPanels(["I", "offset", "split"]);
    expect(times(two, 'data-role="FB"')).toBe(3);
    expect(times(two, 'data-role="RB"')).toBe(3);
    expect(two).toContain(">I formation</text>");
  });

  it("keeps every player inside its panel, and refuses what it cannot draw", () => {
    const svg = backfieldPanels(["I", "offset", "split"]);
    const xs = [...svg.matchAll(/<circle cx="([\d.]+)"/g)].map((m) =>
      Number(m[1]),
    );
    expect(xs.length).toBeGreaterThan(10);
    for (const [i, x] of xs.entries()) {
      expect(x, `circle ${String(i)}`).toBeGreaterThanOrEqual(10);
      expect(x).toBeLessThanOrEqual(350);
    }
    expect(() => backfieldPanels([])).toThrow(RangeError);
    expect(() =>
      backfieldPanels(["I", "I", "I", "I"] as unknown as ["I"]),
    ).toThrow(RangeError);
  });
});

describe("the yard strip", () => {
  const xOf = (svg: string, kind: string) =>
    Number(
      new RegExp(`data-line="${kind}" x1="([\\d.]+)"`).exec(svg)?.[1] ?? NaN,
    );
  const numbers = (svg: string) =>
    [...svg.matchAll(/data-yard="(\d+)"[^>]*>(\d+)</g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
  const own = { from: 30, to: 70, los: 45, toGo: 4 } as const;

  it("numbers the field as a field is numbered: up to the 50, then back down", () => {
    expect(numbers(yardStrip({ from: 20, to: 80 }))).toEqual([
      [20, 20],
      [30, 30],
      [40, 40],
      [50, 50],
      [60, 40],
      [70, 30],
      [80, 20],
    ]);
    expect(numbers(yardStrip({ from: 0, to: 100 })).map(([, n]) => n)).toEqual([
      10, 20, 30, 40, 50, 40, 30, 20, 10,
    ]);
  });

  it("puts the line to gain the yards to go beyond the line of scrimmage, to scale", () => {
    const svg = yardStrip(own);
    const perYard = (xOf(svg, "gain") - xOf(svg, "scrimmage")) / 4;
    expect(perYard).toBeGreaterThan(0);
    const far = yardStrip({ ...own, toGo: 8 });
    expect(xOf(far, "gain") - xOf(far, "scrimmage")).toBeCloseTo(8 * perYard);
    expect(xOf(yardStrip({ ...own, los: 55 }), "scrimmage")).toBeCloseTo(
      xOf(svg, "scrimmage") + 10 * perYard,
    );
  });

  it("draws the zones of the field, and a mark with an arrow from the line of scrimmage", () => {
    const zones = yardStrip({ from: 0, to: 100, zones: true });
    for (const name of ["backed up", "open field", "red zone", "goal line"]) {
      expect(zones).toContain(`>${name}</text>`);
    }
    const mark = yardStrip({
      ...own,
      marks: [{ yard: 60, label: "caught at 60", arrow: true }],
    });
    expect(mark).toContain(">caught at 60</text>");
    expect(times(mark, "data-arrow")).toBe(1);
    expect(yardStrip(own)).not.toContain("data-arrow");
  });

  it("says in its aria-label where the ball is, in the words of a broadcast", () => {
    const svg = yardStrip({
      ...own,
      marks: [{ yard: 74 - 10, label: "x" }],
    });
    expect(svg).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" role="img"/);
    expect(svg).toContain("from the offense's own 30 to the opponent's 30");
    expect(svg).toContain("The ball is on the offense's own 45");
    expect(svg).toContain(
      "the line to gain is at the offense's own 49, 4 yards away",
    );
    expect(yardStrip({ ...own, los: 50, toGo: 5 })).toContain(
      "The ball is on the 50",
    );
    expect(yardStrip({ from: 60, to: 100, los: 88, toGo: 5 })).toContain(
      "the opponent's 12",
    );
  });

  it("keeps everything inside the view box, escapes its words, and has no id or marker", () => {
    const svg = yardStrip({
      from: 0,
      to: 100,
      los: 99,
      toGo: 1,
      zones: true,
      marks: [{ yard: 1, label: "<b>&", side: "bottom" }],
    });
    for (const m of svg.matchAll(/\b(?:x|x1|x2|cx)="(-?[\d.]+)"/g)) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(0);
      expect(Number(m[1])).toBeLessThanOrEqual(360);
    }
    expect(svg).not.toContain("<b>");
    expect(svg).toContain("&lt;b&gt;&amp;");
    expect(svg).not.toMatch(CLASH);
    // a label below the field has a row of its own, under the line of scrimmage's
    expect(svg).toContain('viewBox="0 0 360 124"');
    expect(yardStrip({ from: 0, to: 100 })).toContain('viewBox="0 0 360 108"');
  });

  it("refuses a strip it cannot draw", () => {
    for (const bad of [
      { from: -1, to: 40 },
      { from: 50, to: 101 },
      { from: 40, to: 40 },
      { from: 40, to: 45 },
      { ...own, los: 20 },
      { ...own, los: 69, toGo: 5 },
      { ...own, toGo: 0 },
      { from: 30, to: 70, toGo: 4 },
      { ...own, marks: [{ yard: 80, label: "x" }] },
      { from: 30, to: 70, marks: [{ yard: 50, label: "x", arrow: true }] },
    ]) {
      expect(() => yardStrip(bad), JSON.stringify(bad)).toThrow(RangeError);
    }
  });
});
