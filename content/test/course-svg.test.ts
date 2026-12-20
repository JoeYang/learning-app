import { describe, expect, it } from "vitest";
import { HEAD, esc, head, num, pt, stroke, toward } from "../src/course/svg";

describe("the shared SVG pieces of the NFL course", () => {
  it("escapes the characters that break markup or an attribute", () => {
    expect(esc(`a<b>&"c"`)).toBe("a&lt;b&gt;&amp;&quot;c&quot;");
  });

  it("writes numbers to one decimal, without a trailing zero", () => {
    expect([num(3), num(2.25), num(-0.04), num(1.96)]).toEqual([
      "3",
      "2.3",
      "0",
      "2",
    ]);
    expect(pt([1.04, 7.55])).toBe("1 7.6");
  });

  it("finds the unit direction from one point to another", () => {
    expect(toward([0, 0], [3, 4])).toEqual([0.6, 0.8]);
  });

  it("starts a stroke past its first point and stops it a head short of the tip", () => {
    const s = stroke(
      [
        [0, 0],
        [100, 0],
      ],
      10,
      HEAD,
    );
    expect(s?.line).toBe(`M10 0L${num(100 - HEAD)} 0`);
    expect(s?.tip).toEqual([100, 0]);
    expect(s?.dir).toEqual([1, 0]);
  });

  it("bends a stroke through the points between its ends", () => {
    const s = stroke(
      [
        [0, 0],
        [50, 0],
        [50, 50],
      ],
      0,
      0,
    );
    expect(s?.line).toBe("M0 0Q50 0 50 25L50 50");
  });

  it("draws no stroke for fewer than two points, or two at one spot", () => {
    expect(stroke([[0, 0]], 0, 0)).toBeUndefined();
    expect(
      stroke(
        [
          [5, 5],
          [5, 5],
        ],
        0,
        0,
      ),
    ).toBeUndefined();
  });

  it("puts a triangle head on the tip, its base a head back along the direction", () => {
    expect(head([100, 0], [1, 0], "var(--ink)")).toBe(
      `<path d="M100 0L${num(100 - HEAD)} 4.5L${num(100 - HEAD)} -4.5Z" style="fill:var(--ink);stroke:var(--ink);stroke-width:1;stroke-linejoin:round"/>`,
    );
  });
});
