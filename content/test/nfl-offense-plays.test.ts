import { describe, expect, it } from "vitest";
import {
  LINE,
  MARKER,
  WIDTH,
  fieldDiagram,
  scene,
  type FieldSpec,
} from "../src/nfl/diagrams";
import { RUN_PLAYS, gaps, run, turn } from "../src/nfl/offense-plays";
import { PASS_PLAYS, pass } from "../src/nfl/pass-plays";
import { PROTECTIONS, protect, type Protection } from "../src/nfl/protection";
import {
  CHARTS,
  CONCEPTS,
  concept,
  routeChart,
  type Concept,
} from "../src/nfl/route-concepts";

const times = (text: string, part: string) => text.split(part).length - 1;
const CATCHERS = ["WR", "TE", "RB", "FB"];
const CLASH = /\sid=|<marker|<defs|url\(#/;

/** Every play, as drawn and turned around. */
const PLAYS = { ...RUN_PLAYS, ...PASS_PLAYS, ...CONCEPTS, ...PROTECTIONS };
const DRAWN = Object.entries<FieldSpec>(PLAYS).flatMap(([name, spec]) => [
  [name, spec] as const,
  [`${name}, turned`, turn(spec)] as const,
]);

describe.each(DRAWN)("the play %s", (_name, spec) => {
  const s = scene(spec);

  it("has every block start at an offensive player and end at a defender", () => {
    const blocks = (s.arrows ?? []).filter((a) => a.end === "bar");
    for (const a of blocks) {
      expect(s.players[a.player]?.side).toBe("offense");
      expect(s.players[a.target ?? -1]?.side).toBe("defense");
    }
  });

  it("has every route start at an eligible receiver, a pass or a run never at a lineman", () => {
    for (const a of s.arrows ?? []) {
      if (a.end === "bar") continue;
      const p = s.players[a.player];
      if (p?.side === "offense") {
        expect([...CATCHERS, "QB"], p.role).toContain(p.role);
      }
    }
  });

  it("is a real formation under the drawing: 11 and 11, 7 on the line, no tight end covered", () => {
    const full = scene({
      ...spec,
      omit: [],
      arrows: [],
      rings: [],
      tags: [],
    });
    const team = (side: string) => full.players.filter((p) => p.side === side);
    expect(team("offense")).toHaveLength(11);
    expect(team("defense")).toHaveLength(spec.defense === undefined ? 0 : 11);
    const line = team("offense").filter((p) => p.dy === LINE);
    expect(line.length).toBeGreaterThanOrEqual(7);
    expect(team("offense").length - line.length).toBeLessThanOrEqual(4);
    for (const te of line.filter((p) => p.role === "TE")) {
      const sign = Math.sign(te.x - 180);
      const outside = line.filter(
        (p) =>
          Math.sign(p.x - 180) === sign &&
          Math.abs(p.x - 180) > Math.abs(te.x - 180),
      );
      expect(outside, `the TE at ${String(te.x)} is covered`).toEqual([]);
    }
  });

  it("keeps every player and every arrow inside the view box, and the players apart", () => {
    const at = s.players.map((p) => ({ x: p.x, y: s.losY + p.dy }));
    for (const [i, a] of at.entries()) {
      expect(
        Math.min(a.x, a.y, WIDTH - a.x, s.height - a.y),
      ).toBeGreaterThanOrEqual(MARKER / 2);
      for (const b of at.slice(i + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(MARKER);
      }
    }
    for (const a of s.arrows ?? []) {
      for (const [x, y] of a.points) {
        expect(Math.min(x, y, WIDTH - x, s.height - y)).toBeGreaterThanOrEqual(
          4,
        );
      }
    }
  });

  it("says in its aria-label what every arrow and ring shows, with no id or marker", () => {
    const svg = fieldDiagram(spec);
    for (const a of spec.arrows ?? []) {
      expect(svg).toContain(a.note.replace(/^./, (c) => c.toUpperCase()));
    }
    for (const r of spec.rings ?? []) expect(svg).toContain(r.note);
    expect(svg).not.toMatch(CLASH);
  });
});

describe("turning a play around", () => {
  it("turns twice back to the play, and mirrors the players", () => {
    for (const spec of Object.values<FieldSpec>(PLAYS)) {
      expect(turn(turn(spec))).toEqual({
        ...spec,
        mirror: spec.mirror === true,
      });
      const where = (
        players: readonly { role: string; x: number; dy: number }[],
      ) =>
        players.map((p) => `${p.role} ${String(p.x)} ${String(p.dy)}`).sort();
      // the nickel back stays where a shade puts him: only the rest is turned
      const kept = (p: { role: string }) => p.role !== "NB";
      const a = scene(spec)
        .players.filter(kept)
        .map((p) => ({ ...p, x: WIDTH - p.x }));
      expect(where(scene(turn(spec)).players.filter(kept))).toEqual(where(a));
    }
  });

  it("turns the shade of the defense with it", () => {
    expect(turn({ offense: "21", defense: "base", shade: "right" }).shade).toBe(
      "left",
    );
  });
});

describe("the run plays", () => {
  it("draws a play by name, and turns it when asked", () => {
    expect(run("power")).toBe(fieldDiagram(RUN_PLAYS.power));
    expect(run("power", { around: true })).toBe(
      fieldDiagram(turn(RUN_PLAYS.power)),
    );
    expect(run("power", { title: "power" })).toContain(">power</text>");
  });

  it("has a power play in which a guard pulls: a block that bends behind the line first", () => {
    const pull = scene(RUN_PLAYS.power).arrows?.find(
      (a) => a.points.length > 3,
    );
    expect(pull?.end).toBe("bar");
    const guard = scene(RUN_PLAYS.power).players[pull?.player ?? -1];
    expect(guard).toMatchObject({ role: "OL", x: 156 });
    const behind = Math.max(...(pull?.points ?? []).map(([, y]) => y));
    expect(behind).toBeGreaterThan(scene(RUN_PLAYS.power).losY + LINE);
  });

  it("has the back's three choices end apart, each named at its tip", () => {
    const s = scene(RUN_PLAYS["bang bend bounce"]);
    const tips = (s.arrows ?? []).map((a) => a.points.at(-1)?.[0] ?? NaN);
    expect(tips).toHaveLength(3);
    expect(new Set(tips.map((x) => Math.round(x / 20))).size).toBe(3);
    expect((s.arrows ?? []).map((a) => a.label)).toEqual([
      "bounce",
      "bang",
      "bend",
    ]);
    expect(s.rings).toHaveLength(1);
  });
});

describe("the trap and the cutback", () => {
  it("trap: a guard pulls to a tackle whom the guard in front of him lets through", () => {
    const s = scene(RUN_PLAYS.trap);
    const pull = (s.arrows ?? []).find((a) => a.points.length > 3);
    expect(s.players[pull?.player ?? -1]).toMatchObject({ role: "OL", x: 156 });
    const tackle = s.players[pull?.target ?? -1];
    expect(tackle).toMatchObject({ side: "defense", role: "DL", x: 200 });
    const blockers = (s.arrows ?? []).map((a) => s.players[a.player]?.x);
    expect(blockers).not.toContain(204);
  });

  it("cutback: the linebackers all run to the outside, and the back ends to the left of where he turned", () => {
    const s = scene(RUN_PLAYS.cutback);
    const flow = (s.arrows ?? []).filter(
      (a) => s.players[a.player]?.side === "defense",
    );
    expect(flow).toHaveLength(3);
    for (const a of flow) {
      expect(a.points.at(-1)?.[0]).toBeGreaterThan(a.points[0]?.[0] ?? NaN);
    }
    const back = (s.arrows ?? []).find(
      (a) => s.players[a.player]?.role === "RB",
    );
    const turned = Math.max(...(back?.points ?? []).map(([x]) => x));
    expect(back?.points.at(-1)?.[0]).toBeLessThan(turned - 40);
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

  it("asks on a new picture: an I with a tight end on the left, and one lane marked with a question mark", () => {
    for (const lane of [0, 1, 2, 3]) {
      const svg = gaps(lane);
      expect(times(svg, ">?</text>")).toBe(1);
      expect(times(svg, ">A</text>")).toBe(0);
      expect(svg).toContain("tight end on the left");
      expect(svg).toContain("question mark");
      // not the teaching drawing: it has a fullback and one tight end
      expect(times(svg, 'data-role="FB"')).toBe(1);
      expect(times(svg, 'data-role="TE"')).toBe(1);
      expect(svg).not.toBe(gaps());
    }
    expect(times(gaps(), 'data-role="FB"')).toBe(0);
    expect(times(gaps(), 'data-role="TE"')).toBe(2);
  });

  it("marks a lane beside the tight end, outside him first, and refuses any other", () => {
    const x = (lane: number) =>
      Number(/<rect x="([\d.]+)" y="[\d.]+" width="24"/.exec(gaps(lane))?.[1]);
    expect([0, 1, 2, 3].map(x)).toEqual([84, 108, 132, 156]);
    for (const bad of [-1, 4, 7, 8]) {
      expect(() => gaps(bad), String(bad)).toThrow(RangeError);
    }
  });
});

describe("the pass plays of session 6", () => {
  const arrows = (name: keyof typeof PASS_PLAYS) => {
    const s = scene(PASS_PLAYS[name]);
    const role = (i: number) => s.players[i]?.role;
    const from = (who: string) => s.arrows?.find((a) => role(a.player) === who);
    return { s, from };
  };
  const depth = (
    s: { losY: number },
    a?: { points: readonly (readonly number[])[] },
  ) => s.losY - (a?.points.at(-1)?.[1] ?? NaN);

  it("fakes along the very path of the run: same points, dotted", () => {
    const run = arrows("run look").from("RB");
    const fake = arrows("play action").from("RB");
    expect(fake?.points).toEqual(run?.points);
    expect(run?.dotted).toBeUndefined();
    expect(fake?.dotted).toBe(true);
  });

  it("rolls the quarterback away from the fake", () => {
    const { from } = arrows("play action");
    expect(from("RB")?.points.at(-1)?.[0]).toBeGreaterThan(180);
    expect(from("QB")?.points.at(-1)?.[0]).toBeLessThan(180);
  });

  it("steps the second level up: every arrow of the defense goes toward the line", () => {
    const { s } = arrows("defense steps up");
    const down = (s.arrows ?? []).filter(
      (a) => s.players[a.player]?.side === "defense",
    );
    expect(down).toHaveLength(5);
    for (const a of down) {
      expect(a.points.at(-1)?.[1]).toBeGreaterThan(a.points[0]?.[1] ?? NaN);
    }
  });

  it("runs the boot's three routes at three depths: the flat, a deep cross, a clear-out", () => {
    const { s, from } = arrows("boot");
    const [flat, cross, clear] = [from("FB"), from("TE"), from("WR")].map((a) =>
      depth(s, a),
    );
    expect(flat).toBeLessThan(cross ?? NaN);
    expect(cross).toBeLessThan(clear ?? NaN);
    expect(from("QB")?.points.at(-1)?.[0]).toBeLessThan(180);
  });

  it("leaves the backside end alone in a naked boot, and has a guard block him in the other", () => {
    const naked = scene(PASS_PLAYS["naked boot"]);
    const end = naked.players[naked.rings?.[0] ?? -1];
    expect(end).toMatchObject({ side: "defense", role: "DL", x: 112 });
    expect((naked.arrows ?? []).filter((a) => a.end === "bar")).toEqual([]);
    const guard = scene(PASS_PLAYS["guard boot"]);
    const [pull] = (guard.arrows ?? []).filter((a) => a.end === "bar");
    expect(guard.players[pull?.player ?? -1]).toMatchObject({
      role: "OL",
      x: 156,
    });
    expect(guard.players[pull?.target ?? -1]).toMatchObject({
      role: "DL",
      x: 112,
    });
  });

  it("draws a play by name, and turns it when asked", () => {
    expect(pass("boot")).toBe(fieldDiagram(PASS_PLAYS.boot));
    expect(pass("boot", { around: true })).toBe(
      fieldDiagram(turn(PASS_PLAYS.boot)),
    );
  });
});

/** Whether two paths, as lists of points, cross. */
const crosses = (
  p: readonly (readonly number[])[],
  q: readonly (readonly number[])[],
) =>
  p.slice(1).some((p2, i) =>
    q.slice(1).some((q2, j) => {
      const [p1, q1] = [p[i], q[j]];
      const side = (
        u: readonly number[],
        v: readonly number[],
        w: readonly number[],
      ) =>
        Math.sign(
          ((v[0] ?? 0) - (u[0] ?? 0)) * ((w[1] ?? 0) - (u[1] ?? 0)) -
            ((v[1] ?? 0) - (u[1] ?? 0)) * ((w[0] ?? 0) - (u[0] ?? 0)),
        );
      return (
        p1 !== undefined &&
        q1 !== undefined &&
        side(p1, p2, q1) !== side(p1, p2, q2) &&
        side(q1, q2, p1) !== side(q1, q2, p2)
      );
    }),
  );

describe("the routes and concepts of session 7", () => {
  const depths = (s: {
    losY: number;
    arrows?: readonly { points: readonly (readonly number[])[] }[];
  }) => (s.arrows ?? []).map((a) => s.losY - (a.points.at(-1)?.[1] ?? NaN));
  const sides = (name: Concept) => {
    const s = scene(CONCEPTS[name]);
    return {
      s,
      x: (s.arrows ?? []).map((a) => s.players[a.player]?.x ?? NaN),
      ring: s.players[s.rings?.[0] ?? -1],
    };
  };

  it("charts the eight routes, four a chart, each from its own receiver, named under him", () => {
    expect(CHARTS.flat()).toEqual([
      "flat",
      "slant",
      "out",
      "hitch",
      "dig",
      "corner",
      "post",
      "go",
    ]);
    for (const names of CHARTS) {
      const svg = routeChart(names);
      expect(times(svg, 'data-arrow="route"')).toBe(4);
      for (const n of names) expect(svg).toContain(`>${n}</text>`);
      expect(svg).toMatch(/viewBox="0 0 360 \d+"/);
      expect(svg).toContain(`${String(names[0])}: `);
      expect(svg).not.toMatch(CLASH);
    }
    expect(() => routeChart([])).toThrow(RangeError);
  });

  it("keeps every chart arrow inside the view box, ending in a head", () => {
    for (const names of CHARTS) {
      const svg = routeChart(names);
      const [, h] = /viewBox="0 0 360 (\d+)"/.exec(svg) ?? [];
      for (const m of svg.matchAll(/d="M([\d.]+) ([\d.]+)/g)) {
        expect(Number(m[1])).toBeGreaterThan(4);
        expect(Number(m[2])).toBeGreaterThan(4);
        expect(Number(m[2])).toBeLessThan(Number(h));
      }
      expect(times(svg, 'Z" style')).toBe(4);
    }
  });

  it("smash: a hitch, and a corner behind it, to the side of the cornerback who is ringed", () => {
    const { s, x, ring } = sides("smash");
    const [hitch, corner] = depths(s);
    expect(hitch).toBeLessThan(corner ?? NaN);
    expect(x.every((v) => v > 180)).toBe(true);
    expect(ring).toMatchObject({ role: "CB", x: 330 });
  });

  it("flood: three receivers to one side, at three depths", () => {
    const { s, x } = sides("flood");
    expect(x).toHaveLength(3);
    expect(x.every((v) => v > 180)).toBe(true);
    expect(new Set(depths(s).map((d) => Math.round(d / 10))).size).toBe(3);
  });

  it("mesh: two shallow routes that cross, passing close", () => {
    const { s } = sides("mesh");
    const [a, b] = s.arrows ?? [];
    expect(Math.max(...depths(s))).toBeLessThan(25);
    expect(crosses(a?.points ?? [], b?.points ?? [])).toBe(true);
  });

  it("smash from trips, for a question: a hitch and a corner on the left, from a new alignment", () => {
    const { s, x, ring } = sides("smash trips");
    const [hitch, corner] = depths(s);
    expect(hitch).toBeLessThan(corner ?? NaN);
    expect(x.every((v) => v < 180)).toBe(true);
    expect(ring).toMatchObject({ role: "CB", x: 30 });
    // trips: three receivers on the left, and the inner one runs nothing
    const left = s.players.filter((p) => p.role === "WR" && p.x < 180);
    expect(left).toHaveLength(3);
    expect(x).toHaveLength(2);
    expect(
      scene(CONCEPTS.smash).players.filter((p) => p.role === "WR" && p.x > 180),
    ).toHaveLength(2);
  });

  it("mesh from trips, for a question: the tight end and the inner receiver cross from opposite sides", () => {
    const { s, x } = sides("mesh trips");
    expect(Math.max(...depths(s))).toBeLessThan(25);
    expect(Math.min(...x)).toBeLessThan(180);
    expect(Math.max(...x)).toBeGreaterThan(180);
    const [a, b] = s.arrows ?? [];
    expect(crosses(a?.points ?? [], b?.points ?? [])).toBe(true);
    expect(s.rings).toHaveLength(2);
  });

  it("drive: a dig over a shallow cross; dagger: a dig under the seam; both ring a defender", () => {
    const drive = depths(scene(CONCEPTS.drive));
    expect(drive[1]).toBeGreaterThan(drive[0] ?? NaN);
    expect(sides("drive").ring?.role).toBe("LB");
    const dagger = depths(scene(CONCEPTS.dagger));
    expect(dagger[1]).toBeLessThan(dagger[0] ?? NaN);
    expect(scene(CONCEPTS.dagger).rings).toHaveLength(2);
  });

  it("yankee: a fake, a tight end who stays in, and a deep post and cross against the deep safety", () => {
    const s = scene(CONCEPTS.yankee);
    expect((s.arrows ?? []).filter((a) => a.dotted === true)).toHaveLength(1);
    expect((s.arrows ?? []).filter((a) => a.end === "bar")).toHaveLength(1);
    const deep = depths(s).filter((d) => d > 70);
    expect(deep).toHaveLength(2);
    expect(sides("yankee").ring).toMatchObject({ role: "S", x: 240 });
  });

  it("draws a concept with its name, turns it, and leaves the ring out for a question", () => {
    expect(concept("smash")).toContain(">smash</text>");
    expect(concept("smash")).toContain("Ringed: the cornerback on the right.");
    expect(concept("smash", { ring: false })).not.toContain("Ringed");
    expect(concept("smash", { defense: "nickel" })).not.toContain("Ringed");
    expect(concept("smash", { defense: "nickel" })).toContain(
      "a nickel defense",
    );
    expect(concept("drive", { around: true })).not.toBe(concept("drive"));
    expect(concept("drive", { title: "x" })).toContain(">x</text>");
    expect(
      concept("smash", {
        zones: [
          { x: 282, dy: -50, w: 70, h: 50, label: "flat", tone: "amber" },
        ],
      }),
    ).toContain("Shaded: flat");
  });
});

describe("pass protection, session 8", () => {
  const look = (name: Protection) => {
    const s = scene(PROTECTIONS[name]);
    const at = (i: number | undefined) => s.players[i ?? -1];
    const blocks = (s.arrows ?? []).filter((a) => a.end === "bar");
    const rushers = new Set<number>([
      ...s.players.flatMap((p, i) =>
        p.side === "defense" && p.role === "DL" ? [i] : [],
      ),
      ...(s.arrows ?? []).flatMap((a) =>
        at(a.player)?.side === "defense" ? [a.player] : [],
      ),
    ]);
    return { s, at, blocks, rushers };
  };

  it("count: five blockers, five rushers, and every rusher has a man", () => {
    const { s, at, blocks, rushers } = look("count");
    const ring = s.players[s.rings?.[0] ?? -1];
    expect(ring).toMatchObject({ role: "LB", x: 180 });
    const rush = new Set([...rushers, s.rings?.[0] ?? -1]);
    expect(blocks).toHaveLength(5);
    expect(rush.size).toBe(5);
    expect(new Set(blocks.map((a) => a.target))).toEqual(rush);
    for (const a of blocks) expect(at(a.player)?.role).toMatch(/^(OL|C)$/);
  });

  it.each(["hot route", "free rusher", "pistol blitz"] as const)(
    "%s: six rush and five block, and the sixth is free and ringed",
    (name) => {
      const { s, at, blocks, rushers } = look(name);
      const rush = new Set([...rushers, ...blocks.map((a) => a.target ?? -1)]);
      const free = [...rush].filter((i) => !blocks.some((a) => a.target === i));
      expect(rush.size).toBe(6);
      expect(blocks).toHaveLength(5);
      expect(free).toHaveLength(1);
      expect(at(free[0])).toMatchObject({ role: "LB", x: 250 });
      expect(s.rings).toEqual(free);
    },
  );

  it("hot route: the ball goes to where the sixth rusher left", () => {
    const { s, at } = look("hot route");
    const hot = (s.arrows ?? []).find((a) => a.label === "hot");
    expect(at(hot?.player)?.role).toBe("WR");
    expect(hot?.points.at(-1)?.[0]).toBeGreaterThan(180);
    expect(s.losY - (hot?.points.at(-1)?.[1] ?? NaN)).toBeLessThan(25);
    for (const name of ["free rusher", "pistol blitz"] as const) {
      const labels = (look(name).s.arrows ?? []).map((a) => a.label);
      expect(labels, name).not.toContain("hot");
    }
    expect(look("pistol blitz").at(0)).toBeDefined();
    const qb = (n: "free rusher" | "pistol blitz") =>
      look(n).s.players.find((p) => p.role === "QB")?.dy ?? NaN;
    expect(qb("pistol blitz")).toBeLessThan(qb("free rusher"));
  });

  it("max protect: seven blockers, the line and the tight end and the back, for five rushers", () => {
    const { at, blocks } = look("max protect");
    expect(blocks.map((a) => at(a.player)?.role).sort()).toEqual(
      ["C", "FB", "OL", "OL", "OL", "OL", "RB", "TE"]
        .filter((r) => r !== "FB")
        .sort(),
    );
    expect(blocks).toHaveLength(7);
  });

  it("mike: the middle linebacker is tagged and ringed, and no one has moved yet", () => {
    const { s } = look("mike");
    expect(s.arrows).toEqual([]);
    const tagged = s.players.find((p) => p.label === "MIKE");
    expect(tagged).toMatchObject({ side: "defense", role: "LB", x: 180 });
    expect(s.players[s.rings?.[0] ?? -1]).toBe(tagged);
  });

  it("chip: the tight end blocks the end, and a dotted route follows from the same player", () => {
    const { s } = look("chip");
    const [hit, route] = s.arrows ?? [];
    expect(hit?.end).toBe("bar");
    expect(route?.dotted).toBe(true);
    expect(route?.player).toBe(hit?.player);
    expect(s.players[hit?.player ?? -1]?.role).toBe("TE");
  });

  it("tackle alone: the left tackle is named and has the edge rusher, ringed, with no help", () => {
    const { s, blocks } = look("tackle alone");
    expect(s.players.find((p) => p.label === "LT")).toMatchObject({
      role: "OL",
      x: 132,
    });
    expect(s.players[s.rings?.[0] ?? -1]).toMatchObject({ role: "DL", x: 112 });
    expect(blocks.filter((a) => a.target === s.rings?.[0])).toHaveLength(1);
  });

  it("draws a protection by name, turned when asked, with a title", () => {
    expect(protect("count")).toBe(fieldDiagram(PROTECTIONS.count));
    expect(protect("count", { around: true })).toBe(
      fieldDiagram(turn(PROTECTIONS.count)),
    );
    expect(protect("count", { title: "5 and 5" })).toContain(">5 and 5</text>");
  });
});
