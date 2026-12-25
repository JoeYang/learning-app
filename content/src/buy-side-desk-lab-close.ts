import { TRACK } from "./buy-side-desk/common";
import { closeLab, closeNumbers } from "./buy-side-desk/lab-tables";
import type { Lab } from "./buy-side-desk/lab-types";

/**
 * The second lab of the course: the evening close. Four steps, each asking a question before its
 * tool opens: what a fill cost by the square-root rule, explaining the day's P&L, finding the
 * break against the broker, and what the mandate says of tonight's value. The numbers are in
 * `buy-side-desk/lab-tables.ts`; the page is written by `buy-side-desk/lab-page.ts`. Keep the ids
 * and their order when changing it, and raise the version.
 */

const { impact, explain, reconcile, mandate } = closeLab;
const { trade } = explain;
const { rejected } = reconcile;
const { levels, question: tonight } = mandate;
const [, small, , , , large] = impact.orders;
const [, smallBps = NaN] = closeNumbers.impacts;
const largeBps = closeNumbers.impacts.at(-1) ?? NaN;
const [positions, trading, carry] = explain.lines;
const def = reconcile.rows[2];
/** "+A$5,000" or "−A$179" as an amount in a sentence. */
const amount = (signed = "") => signed.replace(/^[+−]/, "");

export const CLOSE_LAB: Lab = {
  id: "buy-side-desk-lab-close",
  version: 1,
  title: "Lab: the evening close",
  track: TRACK,
  minutes: 8,
  eyebrow: "Lab · The evening close",
  steps: [
    {
      heading: "What did the fill cost?",
      intro: `<p>In a stock with ${impact.volatility} daily volatility, an order of ${small?.share ?? ""} of a day's volume has an impact of about ${String(smallBps)} basis points, by the square-root rule. Say the idea is worth ${impact.edge.replace(" bps", "")} basis points (bps) a trade: the edge.</p>`,
      prompt: `You trade 16 times as much: ${large?.share ?? ""} of the volume. About what impact a share?`,
      question: {
        id: "bsd-lab-close-impact",
        stem: "In a stock with 2% daily volatility, an order of 1% of a day's volume has an impact of about 20 basis points, by the square-root rule. You trade 16 times as much: 16% of the volume. About what impact a share?",
        options: [
          "20 basis points: the same",
          "80 basis points: 4 times",
          "160 basis points: 8 times",
          "320 basis points: 16 times",
        ],
        answer: 1,
        why: `Impact grows with the square root of the size. √16 = 4, and 4 × ${String(smallBps)} = ${String(largeBps)} basis points.`,
      },
      tool: "impact",
      after: `<p>Pick each order size, and see what is left of the edge.</p>`,
    },
    {
      heading: "Explain the day",
      intro: `<p>A made-up day. Yesterday's holdings gained ${amount(positions?.amount)} at today's closing prices. Today you bought ${trade.shares} DEF at ${trade.price}, and DEF closed at ${trade.close}. Interest, borrow fees and commission came to ${amount(carry?.amount)}.</p>`,
      prompt:
        "The P&L explain has three lines: positions, trading, and carry and costs. What does the trading line show?",
      question: {
        id: "bsd-lab-close-explain",
        stem: "A made-up day. Yesterday's holdings gained A$5,000 at today's closing prices. Today you bought 5,000 DEF at A$10.10, and DEF closed at A$10.05. Interest, borrow fees and commission came to A$179. The P&L explain has three lines: positions, trading, and carry and costs. What does the trading line show?",
        options: ["+A$5,000", "−A$179", "−A$250", "+A$4,571"],
        answer: 2,
        why: `${trade.shares} × (${trade.close} − ${trade.price}) = ${trading?.amount ?? ""}. You bought above the close.`,
      },
      tool: "explain",
      after: `<p>Show the explain, and add the three lines to the total.</p>`,
    },
    {
      heading: "Reconcile: find the break",
      intro: `<p>A made-up case. Today you bought DEF at ${rejected.price}. Tonight your ledger shows ${def?.ledger ?? ""} DEF and the broker's statement ${def?.broker ?? ""}. Your ledger's cash is also ${rejected.cash} lower than the broker's.</p>`,
      prompt: "What is the most likely story?",
      question: {
        id: "bsd-lab-close-break",
        stem: "A made-up case. Today you bought DEF at A$10.10. Tonight your ledger shows 5,000 DEF and the broker's statement 4,400. Your ledger's cash is also A$6,060 lower than the broker's. What is the most likely story?",
        options: [
          `One fill of ${rejected.shares} shares is in your ledger and not at the broker`,
          "Two separate mistakes, one in shares and one in cash",
          "The broker used a different closing price",
          "A dividend the broker has not booked",
        ],
        answer: 0,
        why: `${def?.ledger ?? ""} − ${def?.broker ?? ""} = ${rejected.shares} shares, and ${rejected.shares} × ${rejected.price} = ${rejected.cash}. One fill explains both.`,
      },
      tool: "reconcile",
      after: `<p>Compare the two records, tap a row with a cross, then repair the break.</p>`,
    },
    {
      heading: "What does the mandate say tonight?",
      intro: `<p>A made-up case. The practice book started the year at ${mandate.capital} and reached a peak of ${mandate.peak}. Tonight it is worth ${tonight.value}. Its mandate says: flag a fall of ${levels.flag} from the peak, halve every position at ${levels.cut}, stop at ${levels.stop}.</p>`,
      prompt: "What does the close say?",
      question: {
        id: "bsd-lab-close-drawdown",
        stem: "A made-up case. The practice book started the year at A$10.0m and reached a peak of A$10.4m. Tonight it is worth A$10.05m. Its mandate says: flag a fall of 3% from the peak, halve every position at 5%, stop at 7.5%. What does the close say?",
        options: [
          "Nothing: the book is still up on the year",
          "Halve every position",
          "Stop trading",
          "Flag: it is 3.4% below its peak",
        ],
        answer: 3,
        why: `(${mandate.peak} − ${tonight.value}) ÷ ${mandate.peak} = ${tonight.fall}. That is past the flag at ${levels.flag} and short of the halving at ${levels.cut}.`,
      },
      tool: "mandate",
      after: `<p>Step the value down, and watch for the night the action changes.</p>`,
    },
  ],
};
