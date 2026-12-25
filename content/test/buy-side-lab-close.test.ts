import { describe, expect, it } from "vitest";
import { TRACK } from "../src/buy-side-desk/common";
import { closeLab, closeNumbers } from "../src/buy-side-desk/lab-tables";
import { CLOSE_LAB } from "../src/buy-side-desk-lab-close";

/** A value that the test relies on, so that a missing one fails by name. */
function there<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("a value of the lab is missing");
  return value;
}
const at = (i: number) => there(CLOSE_LAB.steps[i]);
const [impact, explain, reconcile, mandate] = [at(0), at(1), at(2), at(3)];
/** The text of the right choice of a step. */
const key = (step: typeof impact) =>
  there(step.question.options[step.question.answer]);

describe("the evening-close lab", () => {
  it("is the item of the design", () => {
    expect(CLOSE_LAB).toMatchObject({
      id: "buy-side-desk-lab-close",
      version: 1,
      title: "Lab: the evening close",
      track: TRACK,
      minutes: 8,
    });
    expect(CLOSE_LAB.eyebrow).not.toBe("");
  });

  it("has four steps, each with its tool and its question in order", () => {
    expect(CLOSE_LAB.steps.map((s) => [s.tool, s.question.id])).toEqual([
      ["impact", "bsd-lab-close-impact"],
      ["explain", "bsd-lab-close-explain"],
      ["reconcile", "bsd-lab-close-break"],
      ["mandate", "bsd-lab-close-drawdown"],
    ]);
    for (const s of CLOSE_LAB.steps) {
      for (const text of [s.heading, s.intro, s.prompt, s.after]) {
        expect(text).not.toBe("");
      }
    }
  });

  it("has four different choices each, with the keys at different places", () => {
    for (const { question } of CLOSE_LAB.steps) {
      expect(new Set(question.options).size).toBe(4);
      expect(question.options[question.answer]).toBeDefined();
      expect(question.stem.length).toBeLessThanOrEqual(400);
      expect(question.stem.endsWith("?")).toBe(true);
    }
    expect(new Set(CLOSE_LAB.steps.map((s) => s.question.answer)).size).toBe(4);
  });

  it("keys the impact question to the square root of the size", () => {
    const [, small = 0, , , , large = 0] = closeNumbers.impacts;
    expect(large / small).toBe(4);
    expect(key(impact)).toBe("80 basis points: 4 times");
    expect(closeLab.impact.orders[5]?.impact).toBe("80 bps");
  });

  it("says what the edge is, spelling its unit once", () => {
    expect(impact.intro).toContain(
      "Say the idea is worth 30 basis points (bps) a trade: the edge.",
    );
    expect(closeLab.impact.edge).toBe("30 bps");
  });

  it("keys the explain question to the trading line", () => {
    expect(key(explain)).toBe(closeLab.explain.lines[1]?.amount);
  });

  it("keys the break question to the one fill that was rejected", () => {
    const { shares, price, cash } = closeLab.reconcile.rejected;
    expect(key(reconcile)).toBe(
      `One fill of ${shares} shares is in your ledger and not at the broker`,
    );
    for (const text of [shares, price, cash]) {
      expect(reconcile.question.why).toContain(text);
    }
  });

  it("keys the mandate question to what the mandate says", () => {
    const { fall, action, value } = closeLab.mandate.question;
    // The row says what to do as well; the choice names the action alone.
    expect(action).toBe("Flag: write down why");
    expect(key(mandate)).toBe(`Flag: it is ${fall} below its peak`);
    expect(mandate.question.stem).toContain(value);
  });

  it("gives in each reason the sum, with the numbers of the tables", () => {
    const { lines, trade } = closeLab.explain;
    const { peak, question, levels } = closeLab.mandate;
    const wanted = [
      ["√16 = 4", "4 × 20 = 80 basis points"],
      [`${trade.shares} × (${trade.close} − ${trade.price})`, lines[1]?.amount],
      ["5,000 − 4,400 = 600", "600 × A$10.10 = A$6,060"],
      [
        `(${peak} − ${question.value}) ÷ ${peak} = ${question.fall}`,
        levels.cut,
      ],
    ];
    CLOSE_LAB.steps.forEach((s, i) => {
      for (const text of wanted[i] ?? []) {
        expect(s.question.why).toContain(text);
      }
    });
  });

  it("has no amount or share in its own words that the tables do not give", () => {
    const tables = JSON.stringify(closeLab);
    for (const { intro, prompt, after, question } of CLOSE_LAB.steps) {
      const words = [intro, prompt, after, question.why].join(" ");
      const numbers = words.match(/A\$[\d,]+(\.\d+)?m?|\d+(\.\d+)?%/g) ?? [];
      for (const number of numbers) {
        expect(tables).toContain(number);
      }
    }
  });
});
