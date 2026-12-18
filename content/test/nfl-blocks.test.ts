import { describe, expect, it } from "vitest";
import {
  MARKER,
  WIDTH,
  fieldDiagram,
  renderScene,
  scene,
  type ArrowSpec,
  type FieldSpec,
} from "../src/nfl/diagrams";

const times = (text: string, part: string) => text.split(part).length - 1;
const CLASH = /\sid=|<marker|<defs|url\(#/;

/** The right guard blocks the defensive tackle across from him. */
const BLOCK: ArrowSpec = {
  who: "OL",
  near: 204,
  via: [],
  to: { who: "DL", near: 200 },
  note: "the right guard blocks the defensive tackle across from him",
};
const WIDE: FieldSpec = { offense: "21", defense: "base", room: 18 };

describe("a block", () => {
  it("starts at an offensive player, ends in a bar just outside a defender, and has no head", () => {
    const s = scene({ ...WIDE, arrows: [BLOCK] });
    const [a] = s.arrows ?? [];
    expect(a?.end).toBe("bar");
    expect(s.players[a?.player ?? -1]).toMatchObject({
      side: "offense",
      role: "OL",
      x: 204,
    });
    const target = s.players[a?.target ?? -1];
    expect(target).toMatchObject({ side: "defense", role: "DL", x: 200 });
    const [x, y] = a?.points.at(-1) ?? [NaN, NaN];
    const gap = Math.hypot(
      x - (target?.x ?? 0),
      y - (s.losY + (target?.dy ?? 0)),
    );
    expect(gap).toBeGreaterThan(MARKER / 2 - 2);
    expect(gap).toBeLessThan(MARKER);
    const svg = renderScene(s, "x");
    expect(times(svg, 'data-arrow="block"')).toBe(1);
    expect(times(svg, 'Z" style')).toBe(0);
    expect(svg).toContain("stroke-width:3");
    expect(svg).not.toMatch(CLASH);
  });

  it("may bend through points on its way, as a pulling lineman does", () => {
    const pull: ArrowSpec = {
      who: "OL",
      near: 156,
      via: [
        [156, 36],
        [250, 30],
      ],
      to: { who: "LB", near: 250 },
      note: "the left guard pulls across the formation and blocks the linebacker",
    };
    const s = scene({ ...WIDE, shade: "right", arrows: [pull] });
    const [a] = s.arrows ?? [];
    expect(a?.points).toHaveLength(4);
    expect(s.players[a?.target ?? -1]?.role).toBe("LB");
  });

  it("is refused when the lines have no room between them, or the defender is not there", () => {
    expect(() => scene({ ...WIDE, room: 0, arrows: [BLOCK] })).toThrow(
      RangeError,
    );
    expect(() =>
      scene({ ...WIDE, arrows: [{ ...BLOCK, to: { who: "kicker" } }] }),
    ).toThrow(RangeError);
  });

  it("says in the aria-label that a line ending in a bar is a block", () => {
    const svg = fieldDiagram({ ...WIDE, arrows: [BLOCK] });
    expect(svg).toContain("A line ending in a bar is a block.");
    expect(svg).toContain("The right guard blocks the defensive tackle");
    expect(fieldDiagram({ ...WIDE })).not.toContain("bar is a block");
  });
});

describe("a dotted arrow and a label", () => {
  const FAKE: ArrowSpec = {
    who: "RB",
    via: [[232, 66]],
    dotted: true,
    label: "fake",
    note: "the back runs the same path, but it is a fake",
  };

  it("is dotted, has a head, and says in the aria-label what dotted means", () => {
    const svg = fieldDiagram({ ...WIDE, arrows: [FAKE] });
    expect(times(svg, 'data-arrow="dotted"')).toBe(1);
    expect(svg).toContain("stroke-dasharray:1 5");
    expect(times(svg, 'Z" style')).toBe(1);
    expect(svg).toContain("A dotted line is a fake, or a step after another.");
    expect(svg).not.toMatch(CLASH);
  });

  it("names its tip in a small label inside the view box, escaped", () => {
    const s = scene({ ...WIDE, arrows: [FAKE] });
    const svg = renderScene(s, "x");
    expect(svg).toMatch(/<text [^>]*>fake<\/text>/);
    const odd = fieldDiagram({ ...WIDE, arrows: [{ ...FAKE, label: "<b>" }] });
    expect(odd).not.toContain("<b>");
    expect(odd).toContain("&lt;b&gt;");
    expect(() =>
      scene({
        ...WIDE,
        arrows: [{ ...FAKE, via: [[WIDTH - 20, 66]], label: "a long word" }],
      }),
    ).toThrow(RangeError);
  });
});

describe("a defender's step", () => {
  const STEP: ArrowSpec = {
    who: "LB",
    near: 110,
    side: "defense",
    via: [[136, -36]],
    move: true,
    note: "a linebacker steps up into the gap",
  };

  it("is a blue solid arrow from a defender, and the aria-label says what blue means", () => {
    const svg = fieldDiagram({ ...WIDE, arrows: [STEP] });
    expect(times(svg, 'data-arrow="move"')).toBe(1);
    const arrow = svg.slice(svg.indexOf('data-arrow="move"'));
    expect(arrow.slice(0, arrow.indexOf("</g>"))).toContain("var(--blue)");
    expect(arrow.slice(0, arrow.indexOf("</g>"))).not.toContain("dasharray");
    expect(svg).toContain("Blue arrows are defenders who step up or drop.");
    expect(svg).not.toMatch(CLASH);
  });

  it("starts at its defender, as every arrow does, and is not drawn on a drawing with none", () => {
    const s = scene({ ...WIDE, arrows: [STEP] });
    const a = s.arrows?.[0];
    expect(s.players[a?.player ?? -1]).toMatchObject({ role: "LB", x: 110 });
    expect(a?.move).toBe(true);
    expect(fieldDiagram({ ...WIDE, arrows: [FAKE_STEP] })).not.toContain(
      "Blue arrows",
    );
  });
});

const FAKE_STEP: ArrowSpec = {
  who: "RB",
  via: [[232, 66]],
  note: "the back runs",
};

describe("a ring, a tag and room", () => {
  it("rings a defender, and says so", () => {
    const ring = { who: "S", near: 240, note: "the safety on the right" };
    const s = scene({ ...WIDE, rings: [ring] });
    expect(s.rings).toHaveLength(1);
    expect(s.players[s.rings?.[0] ?? -1]).toMatchObject({
      side: "defense",
      role: "S",
      x: 240,
    });
    const svg = fieldDiagram({ ...WIDE, rings: [ring] });
    expect(times(svg, "data-ring")).toBe(1);
    expect(svg).toContain("Ringed: the safety on the right.");
    expect(() =>
      scene({ ...WIDE, rings: [{ who: "kicker", note: "x" }] }),
    ).toThrow(RangeError);
  });

  it("names a player with a tag", () => {
    const s = scene({
      ...WIDE,
      tags: [{ who: "LB", side: "defense", near: 180, text: "MIKE" }],
    });
    expect(s.players.find((p) => p.label === "MIKE")).toMatchObject({
      side: "defense",
      role: "LB",
      x: 180,
    });
  });

  it("gives room above the line, and moves the defense away by as much", () => {
    const plain = scene({ offense: "21", defense: "base" });
    const roomy = scene(WIDE);
    expect(roomy.losY).toBe(plain.losY + 18);
    expect(roomy.height).toBe(plain.height + 18);
    const dl = (s: typeof plain) =>
      s.players.find((p) => p.side === "defense" && p.role === "DL");
    expect(dl(roomy)?.dy).toBe((dl(plain)?.dy ?? 0) - 18);
    expect(scene({ offense: "11", room: 40 }).losY).toBe(62);
  });
});

describe("part of a formation", () => {
  const part: FieldSpec = { ...WIDE, omit: ["CB", "S", "WR"] };

  it("leaves out the roles asked, and brings the top of the picture down to the highest player left", () => {
    const s = scene(part);
    const roles = new Set(s.players.map((p) => p.role));
    for (const gone of ["CB", "S", "WR"]) expect(roles.has(gone)).toBe(false);
    expect(roles.has("LB")).toBe(true);
    expect(s.losY).toBeLessThan(scene(WIDE).losY);
    const top = Math.min(...s.players.map((p) => s.losY + p.dy));
    expect(top).toBeGreaterThanOrEqual(MARKER / 2);
  });

  it("leaves out one player by his role and where he stands, as LB@250", () => {
    const before = scene(WIDE).players.filter((p) => p.role === "LB");
    expect(before.map((p) => p.x)).toContain(250);
    const s = scene({ ...WIDE, omit: ["LB@250"] });
    const left = s.players.filter((p) => p.role === "LB");
    expect(left.map((p) => p.x)).toEqual(
      before.map((p) => p.x).filter((x) => x !== 250),
    );
    expect(fieldDiagram({ ...WIDE, omit: ["LB@250"] })).toContain(
      "Only part of the formation is drawn.",
    );
  });

  it("leaves room above the highest defender when he is named or ringed", () => {
    const tag = [
      { who: "LB", side: "defense", near: 180, text: "MIKE" },
    ] as const;
    const ring = [{ who: "LB", near: 180, note: "the middle linebacker" }];
    const highest = (spec: FieldSpec) => {
      const s = scene(spec);
      return Math.min(...s.players.map((p) => s.losY + p.dy));
    };
    // his name stands 14 above his centre, or 21 over a ring, and is 11 high
    expect(highest({ ...part, tags: tag }) - 14 - 11).toBeGreaterThanOrEqual(0);
    expect(
      highest({ ...part, tags: tag, rings: ring }) - 21 - 11,
    ).toBeGreaterThanOrEqual(0);
    // a ring alone, with no name, needs less than a name does
    expect(highest({ ...part, rings: ring })).toBeLessThan(
      highest({ ...part, tags: tag }),
    );
    expect(highest({ ...part, rings: ring })).toBeGreaterThanOrEqual(16);
  });

  it("refuses an arrow or a ring for a player who is left out, and says what is drawn", () => {
    const ring = { who: "S", note: "the safety" };
    expect(() => scene({ ...part, rings: [ring] })).toThrow(RangeError);
    expect(fieldDiagram(part)).toContain(
      "Only part of the formation is drawn.",
    );
    expect(fieldDiagram(WIDE)).not.toContain("Only part");
  });
});

describe("an arrow that goes above the defense", () => {
  const high = (dy: number, label?: string): FieldSpec => ({
    backfield: "shotgun",
    set: "2x2",
    defense: "base",
    omit: ["CB", "S", "TE"],
    arrows: [
      {
        who: "slot",
        via: [
          [70, -40],
          [100, dy],
        ],
        note: "the slot receiver runs up the left, then in",
        ...(label === undefined ? {} : { label }),
      },
    ],
  });

  it.each([-90, -120, -150])(
    "is not cut off by the top of the picture, however deep it goes (%d)",
    (dy) => {
      const s = scene(high(dy, "throw"));
      for (const a of s.arrows ?? []) {
        for (const [, y] of a.points) expect(y).toBeGreaterThanOrEqual(0);
      }
      expect(s.losY + dy).toBeGreaterThanOrEqual(20);
    },
  );

  it("does not make a picture taller when the arrow stays below the defense", () => {
    expect(scene(high(-50)).losY).toBe(
      scene({ ...high(-50), arrows: [] }).losY,
    );
  });
});

describe("labels kept clear", () => {
  const word = (svg: string) =>
    /<text x="([\d.]+)"[^>]*>line of scrimmage<\/text>/.exec(svg)?.[1];
  const up = (x: number): ArrowSpec => ({
    who: "X",
    near: x,
    via: [
      [x, -30],
      [x, -60],
    ],
    note: "a route up the field",
  });

  it("names the line of scrimmage on the left, on the right when a path crosses the left, and not at all when both", () => {
    expect(word(fieldDiagram({ offense: "11", defense: "base" }))).toBe("6");
    // X stands on the left, at 30: his route crosses the name
    expect(
      word(fieldDiagram({ offense: "11", defense: "base", arrows: [up(30)] })),
    ).toBe("354");
    expect(
      word(
        fieldDiagram({
          offense: "11",
          defense: "base",
          arrows: [
            up(30),
            {
              ...up(330),
              who: "Z",
              via: [
                [346, -30],
                [346, -60],
              ],
            },
          ],
        }),
      ),
    ).toBeUndefined();
  });

  it("puts the name of a ringed defender above his ring", () => {
    const y = (spec: FieldSpec) =>
      Number(
        /<text x="78" y="([\d.]+)"[^>]*>nickel<\/text>/.exec(
          fieldDiagram(spec),
        )?.[1],
      );
    const plain: FieldSpec = { offense: "11", defense: "nickel" };
    const ring = { who: "nickel", note: "the nickel back" };
    expect(y({ ...plain, rings: [ring] })).toBeLessThan(y(plain));
  });
});
