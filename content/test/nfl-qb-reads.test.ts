import { describe, expect, it } from "vitest";
import {
  LINE,
  MARKER,
  WIDTH,
  lookFormation,
  scene,
  type FieldSpec,
} from "../src/nfl/diagrams";
import { block } from "../src/nfl/offense-plays";
import {
  DROPS,
  MESH,
  READS,
  RPOS,
  checkRpo,
  drop,
  dropStrip,
  readOption,
  rpo,
  type DropName,
  type ReadName,
  type RpoName,
} from "../src/nfl/qb-reads";

const CLASH = /\sid=|<marker|<defs|url\(#/;
const times = (text: string, part: string) => text.split(part).length - 1;
const dist = (a: { x: number; dy: number }, b: { x: number; dy: number }) =>
  Math.hypot(a.x - b.x, a.dy - b.dy);

/** The quarterback's depth in a look, from the drawings of formations. */
const qbDepth = (backfield: "under" | "shotgun") =>
  lookFormation({ backfield }).find((p) => p.role === "QB")?.dy ?? 0;

describe("a drop", () => {
  it.each(DROPS)("%s: its steps are numbered from 1, with no gap", (name) => {
    const { steps } = drop(name);
    expect(steps.map((s) => s.n)).toEqual(steps.map((_, i) => i + 1));
  });

  it("has as many steps as its name says", () => {
    expect(drop("3-step").steps).toHaveLength(3);
    expect(drop("5-step").steps).toHaveLength(5);
    expect(drop("7-step").steps).toHaveLength(7);
  });

  it("starts where the quarterback stands: behind the center, or well back in the shotgun", () => {
    expect(drop("5-step").qb.dy).toBe(qbDepth("under"));
    expect(drop("shotgun").qb.dy).toBe(qbDepth("shotgun"));
    expect(drop("shotgun").qb.dy).toBeGreaterThan(drop("5-step").qb.dy);
  });

  it("goes deeper with more steps, and the shotgun takes fewer than the shortest drop under center", () => {
    const end = (name: DropName) => drop(name).steps.at(-1)?.dy ?? 0;
    expect(end("3-step")).toBeLessThan(end("5-step"));
    expect(end("5-step")).toBeLessThan(end("7-step"));
    expect(drop("shotgun").steps.length).toBeLessThan(
      drop("3-step").steps.length,
    );
  });

  it.each(DROPS)(
    "%s: every footprint is clear of the others, of the quarterback and of the center",
    (name) => {
      const { qb, ...rest } = drop(name);
      const steps = rest.steps.map((s) => ({ n: s.n, x: s.dx, dy: s.dy }));
      const center = { x: 0, dy: LINE };
      for (const [i, a] of steps.entries()) {
        expect(
          dist(a, qb),
          `step ${String(a.n)} and the quarterback`,
        ).toBeGreaterThanOrEqual(MARKER - 4);
        expect(dist(a, center)).toBeGreaterThanOrEqual(MARKER);
        for (const b of steps.slice(i + 1)) {
          expect(
            dist(a, b),
            `steps ${String(a.n)} and ${String(b.n)}`,
          ).toBeGreaterThanOrEqual(MARKER - 6);
        }
      }
    },
  );
});

describe("the drop strip", () => {
  const svg = dropStrip(["3-step", "5-step", "7-step", "shotgun"]);

  it("is one svg with a label, and no id, marker or raw colour", () => {
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg).toMatch(/role="img" aria-label="[^"]{40,}"/);
    expect(svg).not.toMatch(CLASH);
    expect(svg).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });

  it("draws a panel for each drop, in the order asked", () => {
    const named = [...svg.matchAll(/data-drop="([^"]+)"/g)].map((m) => m[1]);
    expect(named).toEqual(["3-step", "5-step", "7-step", "shotgun"]);
  });

  it("numbers the steps of each panel, and marks the ball coming out on the last one only", () => {
    const panels = svg.split('<g data-drop="').slice(1);
    expect(panels).toHaveLength(4);
    for (const [i, name] of (
      ["3-step", "5-step", "7-step", "shotgun"] as const
    ).entries()) {
      const marks = [
        ...(panels[i] ?? "").matchAll(
          /<g data-step="(\d+)"( data-ball="out")?>/g,
        ),
      ];
      const want = drop(name).steps.length;
      expect(marks.map((m) => Number(m[1]))).toEqual(
        Array.from({ length: want }, (_, k) => k + 1),
      );
      expect(marks.map((m) => m[2] !== undefined)).toEqual(
        marks.map((_, k) => k === want - 1),
      );
      expect(times(panels[i] ?? "", ">ball out<")).toBe(1);
    }
  });

  it("keeps every footprint inside the view box", () => {
    const [w, h] =
      /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)?.slice(1).map(Number) ?? [];
    expect(w).toBe(WIDTH);
    const spots = [
      ...svg.matchAll(/<circle cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.]+)"/g),
    ];
    expect(spots.length).toBeGreaterThan(15);
    for (const [, x, y, r] of spots) {
      expect(Number(x) - Number(r)).toBeGreaterThanOrEqual(0);
      expect(Number(x) + Number(r)).toBeLessThanOrEqual(WIDTH);
      expect(Number(y) - Number(r)).toBeGreaterThanOrEqual(0);
      expect(Number(y) + Number(r)).toBeLessThanOrEqual(h ?? 0);
    }
  });

  it("says in words what each drop is and when the ball comes out", () => {
    const label = /aria-label="([^"]*)"/.exec(svg)?.[1] ?? "";
    expect(label).toContain("3 steps");
    expect(label).toContain("7 steps");
    expect(label).toContain("shotgun");
    expect(label).toMatch(/ball comes out/);
  });

  it("refuses no panel, more than four, and a drop it does not know", () => {
    expect(() => dropStrip([])).toThrow(RangeError);
    expect(() =>
      dropStrip(["3-step", "5-step", "7-step", "shotgun", "3-step"]),
    ).toThrow(RangeError);
    expect(() => dropStrip(["9-step" as DropName])).toThrow(RangeError);
  });
});

const midpoint = (a: readonly [number, number], b: readonly [number, number]) =>
  [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;

describe("the read option", () => {
  const names = Object.keys(READS) as (keyof typeof READS)[];

  describe.each(names)("%s", (name) => {
    const s = scene(READS[name]);
    const at = (role: string) => {
      const i = s.players.findIndex(
        (p) => p.side === "offense" && p.role === role,
      );
      return (s.arrows ?? []).find((a) => a.player === i);
    };
    const mesh = [MESH[0], s.losY + MESH[1]] as const;

    it("sends the give and the keep through one point, the mesh", () => {
      for (const who of ["QB", "RB"]) {
        const a = at(who);
        expect(a, who).toBeDefined();
        const [x, y] = midpoint(a?.points[1] ?? [0, 0], a?.points[2] ?? [0, 0]);
        expect(x).toBeCloseTo(mesh[0], 5);
        expect(y).toBeCloseTo(mesh[1], 5);
      }
    });

    it("splits them there: the keep goes toward the end he reads, the give the other way", () => {
      const end = s.players[(s.rings ?? [])[0] ?? -1];
      const keep = at("QB")?.points.at(-1) ?? [0, 0];
      const give = at("RB")?.points.at(-1) ?? [0, 0];
      expect(end?.role).toBe("DL");
      expect(Math.abs(keep[0] - (end?.x ?? 0))).toBeLessThan(
        Math.abs(give[0] - (end?.x ?? 0)),
      );
    });

    it("rings one end and leaves him alone: every other lineman of the four is blocked", () => {
      const ringed = s.rings ?? [];
      expect(ringed).toHaveLength(1);
      const linemen = s.players
        .map((p, i) => [p, i] as const)
        .filter(([p]) => p.role === "DL")
        .map(([, i]) => i);
      const blocked = (s.arrows ?? []).flatMap((a) =>
        a.target === undefined ? [] : [a.target],
      );
      expect(blocked).not.toContain(ringed[0]);
      for (const i of linemen.filter((i) => i !== ringed[0])) {
        expect(blocked).toContain(i);
      }
    });

    it("has one dot at the mesh, and no id or marker", () => {
      const svg = readOption(name);
      expect(svg.split("data-mesh").length - 1).toBe(1);
      expect(svg).toContain(
        `cx="${String(MESH[0])}" cy="${String(s.losY + MESH[1])}"`,
      );
      expect(svg).not.toMatch(CLASH);
      expect(svg).toMatch(/aria-label="[^"]*mesh[^"]*"/);
    });
  });

  it("shows the end's choice: a crash makes the give a fake, staying wide makes the keep one", () => {
    const dotted = (name: keyof typeof READS, role: string) => {
      const s = scene(READS[name]);
      const i = s.players.findIndex(
        (p) => p.side === "offense" && p.role === role,
      );
      return (s.arrows ?? []).find((a) => a.player === i)?.dotted === true;
    };
    expect([dotted("read", "QB"), dotted("read", "RB")]).toEqual([
      false,
      false,
    ]);
    expect([dotted("crash", "QB"), dotted("crash", "RB")]).toEqual([
      false,
      true,
    ]);
    expect([dotted("wide", "QB"), dotted("wide", "RB")]).toEqual([true, false]);
  });
});

describe("a name the drawings do not have", () => {
  it("is refused with a RangeError, not a crash", () => {
    expect(() => readOption("keep" as ReadName)).toThrow(RangeError);
    expect(() => rpo("slant" as RpoName)).toThrow(RangeError);
  });
});

describe("the run-pass option", () => {
  const names = Object.keys(RPOS) as (keyof typeof RPOS)[];

  describe.each(names)("%s", (name) => {
    const s = scene(RPOS[name]);
    const arrows = s.arrows ?? [];
    const read = s.players[(s.rings ?? [])[0] ?? -1];
    const blocks = arrows.filter((a) => a.end === "bar");

    it("reads one defender, a linebacker or the nickel back, and no one blocks him", () => {
      expect(s.rings).toHaveLength(1);
      expect(read?.side).toBe("defense");
      expect(["LB", "NB"]).toContain(read?.role);
      expect(blocks.map((a) => a.target)).not.toContain((s.rings ?? [])[0]);
    });

    it("has every blocked defender blocked by one blocker at most, and all five linemen block", () => {
      const targets = blocks.map((a) => a.target);
      expect(new Set(targets).size).toBe(targets.length);
      expect(blocks).toHaveLength(5);
      for (const a of blocks) {
        expect(["OL", "C", "TE"]).toContain(s.players[a.player]?.role);
        expect(s.players[a.target ?? -1]?.side).toBe("defense");
      }
    });

    it("runs the back, and throws to a receiver whose route ends behind the read defender", () => {
      const run = arrows.find((a) => a.label === "run");
      const throwing = arrows.find((a) => a.label === "throw");
      expect(s.players[run?.player ?? -1]?.role).toBe("RB");
      expect(["WR", "TE"]).toContain(s.players[throwing?.player ?? -1]?.role);
      const tip = throwing?.points.at(-1) ?? [0, 0];
      const spot = [read?.x ?? 0, s.losY + (read?.dy ?? 0)] as const;
      // behind him: farther from the line of scrimmage, and clear of his ring
      expect(tip[1]).toBeLessThan(spot[1]);
      expect(Math.hypot(tip[0] - spot[0], tip[1] - spot[1])).toBeGreaterThan(
        20,
      );
    });

    it("is a drawing with a label, no id and no marker, with the run, the throw and the ring named", () => {
      const svg = rpo(name);
      expect(svg).toMatch(/role="img" aria-label="[^"]*run[^"]*throw[^"]*"/);
      expect(svg).not.toMatch(CLASH);
    });
  });

  it("refuses a defender blocked twice, or a read defender who is blocked, or none", () => {
    const spec = RPOS.linebacker;
    const arrows = spec.arrows;
    const extra = block(
      ["OL", 132],
      ["DL", 160],
      "a second blocker on the same tackle",
    );
    const refuse = (bad: FieldSpec) => () => {
      checkRpo(bad);
    };
    expect(refuse({ ...spec, arrows: [...arrows, extra] })).toThrow(RangeError);
    const onRead = block(
      ["OL", 132],
      ["LB", 110],
      "a block on the read linebacker",
    );
    expect(refuse({ ...spec, arrows: [...arrows, onRead] })).toThrow(
      RangeError,
    );
    expect(refuse({ ...spec, rings: [] })).toThrow(RangeError);
    expect(refuse(spec)).not.toThrow();
  });
});
