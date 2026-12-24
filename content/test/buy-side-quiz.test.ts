import { readFileSync } from "node:fs";
import { manifestSchema } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import {
  arbitrageFairValue,
  aud,
  daysToLiquidate,
  expectancy,
  exposure,
  gainToRecover,
  impactBps,
  investorKeeps,
  kellyBet,
  performanceYearsNeeded,
  positionByVolatility,
  riskValueAtRisk,
  shortfall,
} from "../src/buy-side-desk/book";
import { quizFiles } from "../src/buy-side-desk-quiz";

const ID = "buy-side-desk-16-twelve-problems";
const FILE = new URL(`../${ID}/manifest.json`, import.meta.url);

const book = exposure(
  20_000_000,
  [{ value: 22_000_000, beta: 1 }],
  [{ value: 14_000_000, beta: 1 }],
);
const cost = shortfall({
  decided: 20_000,
  decisionPrice: 25,
  arrivalPrice: 25,
  filled: 15_000,
  averageFill: 25.1,
  close: 25.6,
  commissionBps: 0,
}).total;
const percent = (share: number) => String(Math.round(share * 100));

/**
 * One row a problem, in the guide's order: the inputs of this quiz as its stem prints them, the
 * guide's own inputs as plain numbers, and the right option from the book's helper.
 */
const PROBLEMS: readonly {
  readonly shown: readonly string[];
  readonly ours: readonly number[];
  readonly guide: readonly number[];
  readonly right: string;
}[] = [
  {
    shown: ["A$20 million", "A$22 million", "A$14 million"],
    ours: [20, 22, 14],
    guide: [5, 5.5, 4],
    right: `Gross ${percent(book.gross.share)}%, net ${percent(book.net.share)}%`,
  },
  {
    shown: ["20 basis points", "A$10 million", "4%"],
    ours: [20, 10, 4],
    guide: [15, 5, 2.5],
    right: aud(positionByVolatility(20_000, 0.04)),
  },
  {
    shown: ["30%", "6 units", "2 units"],
    ours: [30, 6, 2],
    guide: [40, 3, 1],
    right: `+${expectancy(0.3, 6, 2).toFixed(1)} units`,
  },
  {
    shown: ["20,000", "25.00", "15,000", "25.10", "25.60"],
    ours: [20_000, 25, 15_000, 25.1, 25.6],
    guide: [50_000, 10, 40_000, 10.06, 10.3],
    right: `${aud(cost.dollars)}, which is ${String(Math.round(cost.bps))} basis points`,
  },
  {
    shown: ["A$20 million", "0.4%", "95%"],
    ours: [20, 0.4],
    guide: [5, 0.5],
    right: aud(riskValueAtRisk(20_000_000, 0.004, 1.645)),
  },
  {
    shown: ["37.5%"],
    ours: [37.5],
    guide: [15],
    right: `${(gainToRecover(0.375) * 100).toFixed(1)}%`,
  },
  {
    shown: ["0.5", "score reach 2"],
    ours: [0.5],
    guide: [0.8],
    right: `${String(performanceYearsNeeded(0.5))} years`,
  },
  {
    shown: ["7,300", "5%", "73 days", "40 points"],
    ours: [7_300, 5, 73, 40],
    guide: [7_500, 4, 90, 60],
    right: arbitrageFairValue(7_300, 0.05, 73, 40).toLocaleString("en-US", {
      minimumFractionDigits: 1,
    }),
  },
  {
    shown: ["14%", "2%", "25%"],
    ours: [14, 2, 25],
    guide: [10, 1.5, 15],
    right: `${investorKeeps({ gross: 14, assetCharge: 2, profitShare: 0.25 }).toFixed(1)}%`,
  },
  {
    shown: ["A$6 million", "A$5 million", "10%"],
    ours: [6, 5, 10],
    guide: [1.2, 2, 15],
    right: `${String(Math.round(daysToLiquidate(6_000_000, 5_000_000, 0.1)))} days`,
  },
  {
    shown: ["58%"],
    ours: [58],
    guide: [52],
    right: `${percent(kellyBet(0.58, 1))}%`,
  },
  {
    shown: ["3%", "4%"],
    ours: [3, 4],
    guide: [1.5, 9],
    right: `About ${String(Math.round(impactBps(0.03, 0.04)))} basis points`,
  },
];

/** The numbers an option shows, to tell a wrong one from the right one rounded. */
const numbers = (option: string) =>
  (option.replaceAll(",", "").match(/−?\d+(\.\d+)?/g) ?? []).map((n) =>
    Number(n.replace("−", "-")),
  );

describe("the quiz of twelve problems", () => {
  const files = quizFiles();
  const manifest = manifestSchema.parse(JSON.parse(files["manifest.json"]));
  const questions = manifest.questions ?? [];

  it("is the file in the content folder, byte for byte", () => {
    expect(Object.keys(files)).toEqual(["manifest.json"]);
    expect(readFileSync(FILE, "utf8")).toBe(files["manifest.json"]);
  });

  it("is a quiz of 12 questions with ids of their own", () => {
    expect(manifest.kind).toBe("quiz");
    expect(manifest.id).toBe(ID);
    expect(manifest.minutes).toBe(9);
    expect(questions).toHaveLength(12);
    expect(new Set(questions.map((q) => q.id)).size).toBe(12);
  });

  it("does not put the right option mostly in one place", () => {
    for (const place of [0, 1, 2, 3]) {
      expect(questions.filter((q) => q.answer === place)).toHaveLength(3);
    }
  });

  describe.each(PROBLEMS.map((p, i) => [i + 1, p] as const))(
    "problem %i",
    (n, problem) => {
      const question = () => {
        const found = questions[n - 1];
        if (!found) throw new Error(`there is no question ${String(n)}`);
        return found;
      };

      it("says it is made up, shows its inputs and names its session", () => {
        const { prompt, why } = question();
        expect(prompt.startsWith("A made-up case. ")).toBe(true);
        for (const input of problem.shown) expect(prompt).toContain(input);
        expect(why).toMatch(/^Session \d+: /);
      });

      it("uses inputs that are not the guide's", () => {
        problem.ours.forEach((input, i) => {
          expect(input).not.toBe(problem.guide[i]);
        });
      });

      it("keys the result of the book's helper", () => {
        const { options, answer } = question();
        expect(options[answer]).toBe(problem.right);
      });

      it("has three wrong options, each further than rounding", () => {
        const { options, answer } = question();
        expect(options).toHaveLength(4);
        expect(new Set(options).size).toBe(4);
        const right = numbers(problem.right);
        options.forEach((option, i) => {
          if (i === answer) return;
          const far = numbers(option).some((value, j) => {
            const key = right[j] ?? 0;
            return (
              Math.abs(value - key) > Math.max(Math.abs(key) * 0.002, 0.05)
            );
          });
          expect(far, option).toBe(true);
        });
      });
    },
  );
});
