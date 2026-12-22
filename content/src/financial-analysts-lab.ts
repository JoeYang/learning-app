import { TRACK } from "./financial-analysts/common";
import { ACTUAL } from "./financial-analysts/harbour-roast";
import { tables } from "./financial-analysts/lab-data";
import {
  OPENING_COST,
  coverAfterBorrowing,
} from "./financial-analysts/statements";
import { LOAN_RATE, firstStep } from "./financial-analysts/the-case";

/**
 * The lab of the financial analysts course: work the Harbour Roast model. Six steps, each asking
 * a question before the sliders open (predict first, then try), each practising a session: what
 * moves profit (6), explaining the quarter (5), a planted mistake (9), the rival spreading (6),
 * one more café (7), and the recommendation (7 and 8). The numbers are in `lab-tables.ts`; the
 * page is written by `lab-page.ts`. A question's stem stands alone, because the app may ask a
 * skipped one after the lab, without the page. Keep the ids and their order when changing it, and
 * raise the version.
 */

/** A question of the lab: marked by the app, as on any item. */
export interface LabQuestion {
  readonly id: string;
  readonly stem: string;
  readonly options: readonly string[];
  readonly answer: number;
  readonly why: string;
}

/** The tool a step opens once its question is answered. */
export type Tool =
  "moves" | "switches" | "sheet" | "rival" | "cafe" | "verdict";

export interface LabStep {
  readonly heading: string;
  /** Markup shown above the question. */
  readonly intro: string;
  /** The question as the page asks it, after the intro. The stem says it all, for the app. */
  readonly prompt: string;
  readonly question: LabQuestion;
  readonly tool: Tool;
  /** Markup shown with the tool, once the question is answered. */
  readonly after: string;
}

const t = tables;
/** The interest cover the bank asks for, as in session 7, and the cover after each plan. */
const BANK_LINE = 2.5;
const coverAll = coverAfterBorrowing(ACTUAL, 30 * OPENING_COST, LOAN_RATE);
const times = (cover: number) => cover.toFixed(1);

export const LAB = {
  id: "financial-analysts-lab",
  version: 1,
  title: "Lab: work the Harbour Roast model",
  track: TRACK,
  minutes: 30,
  steps: [
    {
      heading: "What moves profit?",
      intro: `<p>This is Harbour Roast's quarter to September: 118 cafés, 430 orders per café a day, and an average order of $6.80. Ingredients cost $1.98 an order. A café's rent, staff and equipment cost $150,000 a quarter, and head office $3.0m, however many people order.</p>`,
      prompt:
        "If orders per café had been 10% lower, 387 a day, with everything else the same, what would profit have been?",
      question: {
        id: "fa-lab-orders",
        stem: "In Harbour Roast's quarter to September, sales were $31.40m and operating profit $1.56m, on 430 orders per café a day at $6.80 an order. Ingredients cost $1.98 an order; rent, staff, equipment and head office, $20.7m, do not change with orders. If orders per café had been 10% lower, 387 a day, what would profit have been?",
        options: [
          "About 10% lower, near $1.40m",
          "About half, near $0.78m",
          "A loss",
          "About the same",
        ],
        answer: 2,
        why: "Each lost order loses its $6.80 but saves only its ingredients, $1.98, while rent, staff and head office stay. 10% fewer orders takes about $2.2m off a profit of $1.56m: a loss of $0.67m.",
      },
      tool: "moves",
      after: `<p>Now try it. Then find how far the average order would have to rise to make up for 387 orders.</p>`,
    },
    {
      heading: "Explain the quarter",
      intro: `<p>The plan was 120 cafés, 450 orders a day and $6.50 an order: a profit of ${t.switches.start}. What happened: 118 cafés (two opened late), 430 orders, $6.80 an order, and ingredients at $1.98 an order, not $1.95. The quarter made ${t.switches.steps.at(-1)?.after ?? ""}. Switch each driver from the plan to what happened, one at a time.</p>`,
      prompt: "Profit beat the plan by $0.20m. Which is true?",
      question: {
        id: "fa-lab-bridge",
        stem: "Harbour Roast planned an operating profit of $1.36m and made $1.56m. Two cafés opened late, orders per café fell from 450 to 430 a day, the average order rose from $6.50 to $6.80, and ingredients cost a little more. Which is true?",
        options: [
          "Fewer orders cost more than higher prices added",
          "Higher prices more than covered fewer orders",
          "The late cafés explain most of the gain",
          "Cheaper ingredients made the difference",
        ],
        answer: 1,
        why: "Fewer orders cost $0.98m and higher prices added $1.39m. The late cafés and the ingredients each took a little away.",
      },
      tool: "switches",
      after: `<p>The switches go in session 5's order. In another order each amount would be a little different, though together they would still make the same $0.20m.</p>`,
    },
    {
      heading: "Find the planted mistake",
      intro: `<p>A colleague rebuilt the quarter in a fresh sheet. Its orders and sales match the ledger, but its profit is lower, and its check, the ingredients divided by the orders, shows ${t.sheet.check.wrong} where it should show ${t.sheet.check.right}.</p>`,
      prompt: "Which line of the sheet is most likely wrong?",
      question: {
        id: "fa-lab-mistake",
        stem: "A sheet of Harbour Roast's quarter works out orders (cafés times orders a day times days), sales (orders times the average order), ingredients, café costs and head office. Its orders and sales match the ledger, but its profit is lower, and its check, ingredients divided by orders, shows $2.11 where it should show $1.98. Which line is most likely wrong?",
        options: [
          "Orders",
          "Sales",
          "Ingredients",
          "Café costs: rent and staff",
        ],
        answer: 2,
        why: "Orders and sales match the ledger, and café costs and head office are not in the check. So the ingredients line is wrong: it uses the plan's orders, not the ones that happened.",
      },
      tool: "sheet",
      after: `<p>Show the formulas, find the cell, and fix it. The total said that something was wrong; the check, one number worked out two ways (session 9), said which line.</p>`,
    },
    {
      heading: "Test the downside: the rival spreads",
      intro: `<p>Next quarter has 122 cafés. Those near the new rival take 386 orders a day, the others 445. With the rival near 31 of them (30 today, and one of the four new cafés), the average is 430: session 6's base case, a profit of ${t.rival.profit[0] ?? ""}.</p>`,
      prompt:
        "Near how many cafés could the rival open before the quarter makes no profit?",
      question: {
        id: "fa-lab-rival",
        stem: "Next quarter Harbour Roast has 122 cafés. Cafés near a new rival take 386 orders a day, the others 445. Each order brings in $4.82 after ingredients; other costs are fixed. With the rival near 31 of them, profit is $1.71m. Near how many cafés could the rival open before the quarter makes no profit?",
        options: ["About 45", "About 70", "About 100", "It never would"],
        answer: 2,
        why: "Each café the rival reaches loses 59 orders a day. Profit reaches zero at an average of about 398 orders, with the rival near about 97 of the 122 cafés. At about 72, the average is 410: session 6's downside.",
      },
      tool: "rival",
      after: `<p>Move the slider. At about ${String(t.rival.downside)} cafés the average is about 410 orders, session 6's downside.</p>`,
    },
    {
      heading: "Is one more café worth it?",
      intro: `<p>A new café costs $800,000 and lasts ten years. What it adds is its cash after tax, discounted at the rate it must earn, less what it costs: session 7's sum. A site near the rival would take about 386 orders a day. At Harbour Roast's 10% rate it adds $0.05m. Suppose the board asks 12% of riskier sites.</p>`,
      prompt: "At 12%, is a café near the rival worth more than it costs?",
      question: {
        id: "fa-lab-cafe",
        stem: "A new Harbour Roast café near the rival would take about 386 orders a day. At the company's 10% rate it is worth $0.05m more than its cost of $800,000. Suppose the board asks 12% of riskier sites. At 12%, is it worth more than it costs?",
        options: [
          "Yes, clearly",
          "Yes, by about $50,000",
          "No, just short",
          "No, far short",
        ],
        answer: 2,
        why: "At 12% the same cash is worth less today, and the café comes out about $0.02m short. A site that only just pays at 10% fails at a higher rate: riskier sites need busier cafés.",
      },
      tool: "cafe",
      after: `<p>Move both sliders. At 10%, a café breaks even at about 380 orders a day. Payback ignores the rate, so it does not move with it.</p>`,
    },
    {
      heading: "Your recommendation",
      intro: `<p>You have seen what fewer orders do, what explained the quarter, how far the rival can spread, and what a café near it is worth. The board must decide on 30 sites for new cafés: 18 with no rival nearby, and 12 near the rival.</p>`,
      prompt: "What should the analyst recommend to the board?",
      question: {
        id: "fa-lab-board",
        stem: "Harbour Roast has 30 possible sites for new cafés: 18 with no rival nearby and 12 near a new rival. A café near the rival only just pays at a 10% rate and fails at 12%. What should the analyst recommend to the board?",
        options: [
          "Open all 30 now, while the loan is cheap",
          "Two steps: 15 at sites with no rival, then test",
          "Open none until the rival has gone",
          "Open the 12 sites near the rival first, to win them back",
        ],
        answer: 1,
        why: `The sites with no rival pay well; those near it are worth little. All 30 at once would take interest cover to ${times(coverAll)} times, under the bank's line of ${times(BANK_LINE)}. The first ${String(firstStep.cafes)}, at sites with no rival, keep it at ${times(firstStep.cover)}, and their orders decide the rest.`,
      },
      tool: "verdict",
      after: `<p>That was Sam's answer, inside the company. Alex, outside it, answered a different question.</p>`,
    },
  ],
} as const satisfies {
  id: string;
  version: number;
  title: string;
  track: string;
  minutes: number;
  steps: readonly LabStep[];
};
