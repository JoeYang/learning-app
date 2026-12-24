import {
  env,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { recordGap, settlementDay } from "./buy-side-desk/book";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
  rule,
} from "./buy-side-desk/common";

/**
 * Session 9 of the buy-side desk course: reconcile and run the day.
 * Principle: the book in the system must be the book that exists. Rules: the day of a desk, the
 * three-way reconciliation, what a break is, settlement and its cycles, and what operations are
 * scored on. Cases: a break of 600 shares, and the practice desk. Every number is from the guide
 * or computed by `buy-side-desk/book.ts`, and every fact is in `buy-side-desk/sources.md`.
 */

const count = (n: number) => n.toLocaleString("en-US");

// The case, with the guide's made-up inputs.
const HELD = 20_000;
const AT_BROKER = 19_400;
const gap = count(HELD - AT_BROKER);

// A new question: our numbers, and the book computes the gap.
const OURS = 12_500;
const THEIRS = 11_750;
const short = count(recordGap(OURS, THEIRS, THEIRS));
// A new question: our weekday, at the Australian cycle of two business days.
const settles = settlementDay("Thursday", 2);

const deck: DeckSource = {
  id: "buy-side-desk-09-reconcile",
  version: 1,
  title: "Reconcile and run the day",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session nine of fifteen. Is the book in the system the book in the world? A desk's day, the daily three-way match, settlement, and a break traced to its cause.",
      "Welcome to session nine of fifteen: reconcile, and run the day. After the trades, somebody has to make sure that the records are right. First the principle, then the rules, then a break of six hundred shares and its cause, and a note for a practice desk. Five questions close the session.",
    ),

    principle(
      "The book that exists",
      `<p>Operations are there so the ${hl("records inside the fund match what is really out there")}.</p>` +
        `<p>Their measures are about <b>breaks</b>, <b>failed settlements</b> and <b>time</b>.</p>`,
      "Here is the principle. The job of operations is to make sure that the fund's records match what is really out there. So the measures of operations are about breaks, about settlements that fail, and about time.",
    ),

    rule(
      "A Sydney desk: to the close",
      table(
        1,
        "Times are indicative.",
        ["When", "What happens"],
        [
          [
            "7:00",
            "News and markets overnight. Positions, cash, margin against the prime broker's report",
          ],
          ["8:00", "Meeting: changes, plans, what is near a limit"],
          ["9:30", "Orders staged, pre-trade checks run"],
          ["10:00", "Market opens; through the day, orders are worked"],
          ["16:10", "Closing auction; fills allocated and booked"],
        ],
      ),
      "Here is a day on a Sydney desk. The times are indicative. At seven, the overnight markets and news, and a check of positions, cash and margin against the prime broker's report. At eight, the morning meeting: what changed, what is planned, and what is near a limit. At half past nine, orders are staged and run through the pre-trade checks. At ten the market opens, and the orders are worked through the day. At ten past four comes the closing auction, and the fills are allocated and booked.",
    ),
    rule(
      "After the close",
      table(
        2,
        "Times are indicative.",
        ["When", "What happens"],
        [
          ["17:00", "Brokers confirm trades; first P&L and risk reports"],
          ["Overnight", "Data sent to the prime broker and administrator"],
          ["Next morning", "Three-way reconciliation, before any new order"],
        ],
      ),
      "The times are still indicative. After the close, at five, the trades are confirmed with the brokers, and the day's first reports on profit and loss and on risk come out. Overnight, the files are sent to the prime broker and the administrator. The next morning, before the first new order, comes the three-way reconciliation.",
    ),
    rule(
      "Three records, every day",
      steps([
        "The fund's own records",
        "The prime broker's",
        "The administrator's",
      ]) +
        `<p>They are compared ${hl("every day")}.</p>` +
        `<p>An industry guide for fund operations (AIMA Journal, 2023) calls daily matching against both <b>standard</b>, and stresses fixing a break <b>the day it appears</b>.</p>`,
      "Three sets of records are compared every day: the fund's, the prime broker's and the administrator's. An industry guide for fund operations, in the AIMA Journal in twenty twenty-three, describes daily reconciliation against both outside records as standard. It stresses fixing breaks on the day they appear.",
    ),
    rule(
      "A break is any difference",
      table(
        3,
        "What can differ.",
        ["Break in", "Meaning"],
        [
          ["Position", "The share counts differ"],
          ["Cash", "The balances differ"],
          ["Trade", "Price or quantity differs"],
          ["Missing trade", "One side does not have it"],
          ["Dividend", "One side booked it, the other did not"],
        ],
      ),
      "A break is any difference between the records. It can be in a position, or in a cash balance. It can be in the price or the quantity of a trade. A trade can be missing. Or a dividend can be booked by one side and not by the other.",
    ),
    rule(
      "Settlement",
      `<p>A trade only promises. <b>Settlement</b> is the handover of the shares and the money.</p>` +
        table(
          4,
          "T+1: one business day after the trade.",
          ["Market", "Cycle"],
          [
            [
              "Australia",
              `T+2<br><span class="small">ASX has asked for views on T+1. As of December 2026, its page gave no decision or date</span>`,
            ],
            ["United States", "T+1 since 28 May 2024"],
            ["EU, UK, Switzerland", "T+1 planned for 11 October 2027"],
          ],
        ),
      "A trade only makes a promise. At settlement, the shares and the money are really handed over. In Australia that is two business days after the trade, written T plus two. The exchange, the ASX, has asked for views on moving to one day. As of December twenty twenty-six, its page gave no decision or date. The United States has settled in one day since May twenty twenty-four. The European Union, the United Kingdom and Switzerland plan the move for October twenty twenty-seven.",
    ),
    rule(
      "What a shorter cycle does",
      `<p>The US move to T+1 (SIFMA, ICI and DTCC review):</p>` +
        steps([
          "Trades confirmed by 9 pm on trade date: 73% to almost 95%",
          "Failed settlements: about the same, roughly 2% to 3%",
          "The clearing house's fund: US$3.0 billion less, down 23%",
        ]) +
        env(
          "note",
          "It frees capital and collateral and cuts the risk before settlement. It takes away the spare day for repairing errors.",
        ),
      "What did the American move do? A review by SIFMA, ICI and DTCC reports three things. The share of trades confirmed by nine in the evening on trade date rose from seventy-three per cent to almost ninety-five. Failed settlements stayed about the same, at roughly two to three per cent. And the clearing house's fund fell by three billion US dollars, or twenty-three per cent. So a shorter cycle frees up capital and collateral, and cuts the risk between the trade and settlement. But it leaves no spare day for fixing mistakes.",
    ),
    rule(
      "What operations are scored on",
      steps([
        "Open breaks, and the age of the oldest",
        "Share of trades confirmed the same day",
        "Share that fail to settle on time",
        "NAV on time, and how often it is corrected",
        "Margin calls met; cash forecast against truth",
      ]) + `<p class="small">NAV: session 8 explains it.</p>`,
      "Operations have their own scorecard. First, the open breaks, and how old the oldest one is. Then, what share of trades is confirmed on the day of the trade, and what share fails to settle on time. Then whether the net asset value, the NAV, was delivered on time, and how often it had to be corrected. Last, whether margin calls were met, and how far the cash forecast was from the truth.",
    ),

    example(
      "A break of 600 shares",
      table(
        5,
        "Stock ABC: one holding, two records.",
        ["Record", "Shares"],
        [
          ["The fund", count(HELD)],
          ["The prime broker", count(AT_BROKER)],
          ["The break", gap],
        ],
      ) +
        `<p>The cause, in yesterday's fills: a fill of ${gap} was booked by the fund, but the broker rejected it: it carried a <b>wrong account code</b>.</p>`,
      "Now the case. The fund's records show twenty thousand shares of A B C. The prime broker shows nineteen thousand four hundred. The difference is six hundred shares. Operations look at yesterday's fills, and find the cause. One fill of six hundred shares was booked in the fund's system. But the broker rejected it, because it carried a wrong account code.",
    ),
    example(
      "Why its age counts",
      `<p>Until it is repaired:</p>` +
        steps([
          "The fund counts shares it does not have",
          "Its exposure report is wrong",
          `If the ${gap} are sold tomorrow, that sale will fail`,
        ]) +
        `<p>Fixed the same day, it takes ${hl("five minutes")}. Left until the trade is old, it can take days.</p>` +
        `<p class="small">An old break is more work to fix, and a true loss may hide in it. A new one is usually a typing mistake.</p>`,
      "Until this is repaired, three things are true. The fund is counting shares that it does not have. Its exposure report is wrong. And if the six hundred are sold tomorrow, that sale will fail. Fixed the same day, it takes five minutes. Left until the trade is old, it can take days. So the age of a break is one of the first numbers to watch. An old one is more work to fix, and a true loss may be hiding in it. A new one is usually just a typing mistake.",
    ),
    example(
      "On your practice desk",
      `<p>Each evening, ${hl("close the book")} in about 10 minutes:</p>` +
        steps([
          "Bring in the fills",
          "Match positions and cash to the broker's statement",
          "Price the book and explain the P&L",
          "Run the risk report; add a journal line",
        ]) +
        `<p>Monthly, put an error into your own books on purpose. Time how long the matching takes to catch it.</p>`,
      "On a practice desk, close the book each evening. It takes about ten minutes. First load the day's fills. Then check what you hold, and your cash, against what the broker says. Put prices on the book, and say where the profit or loss came from. Then the risk report, and a single line for your journal. And every month, put an error into your own books deliberately. Measure the time until the matching catches it.",
    ),

    questionSlide({
      id: "bsd9-what-breaks",
      heading: "Which is a break?",
      stem: "Which of these is a break?",
      options: [
        "A share price that fell since yesterday, shown by all three records",
        "A dividend the prime broker has booked and the fund has not",
        "A loss on a position that all three records agree on",
        "An order staged this morning that has not yet traded",
      ],
      answer: 1,
      why: "A break is a difference between the records: a position, cash, a trade's price or quantity, a missing trade, or a dividend booked on one side only. A price move or a loss that all records show is not one.",
      teaches: heading("Rules", "A break is any difference"),
    }),
    questionSlide({
      id: "bsd9-cycle",
      heading: "Gain and loss",
      stem: "A market moves to a shorter settlement cycle. What does it give, and what does it take away?",
      options: [
        "It gives a spare day to repair errors, and takes away free capital",
        "It ends failed settlements, and takes away the need to reconcile",
        "It frees capital and cuts risk, and takes away the spare day for repairs",
        "It cuts the risk before settlement, and takes away same-day confirming",
      ],
      answer: 2,
      why: "Capital and collateral are freed and there is less time at risk. There is also less time to fix a mistake. In the US review, fails stayed about the same.",
      teaches: heading("Rules", "What a shorter cycle does"),
    }),
    questionSlide({
      id: "bsd9-age",
      heading: "Count and age",
      stem: "Why is the age of the oldest break watched, and not only the count of breaks?",
      options: [
        "Old breaks close by themselves, so age shows which to skip",
        "A break grows by the same number of shares each day",
        "Old breaks are usually just typing errors, which can wait",
        "An old one is harder to fix and may hide a true loss",
      ],
      answer: 3,
      why: "A five-minute fix on the day can become days of work, and a true loss may hide in an old break.",
      teaches: heading("Cases", "Why its age counts"),
    }),
    questionSlide({
      id: "bsd9-sell-all",
      heading: "Sell the lot?",
      stem: `A made-up case. The fund's records show ${count(OURS)} shares and the prime broker ${count(THEIRS)}. The only difference is one fill the fund booked and the broker rejected. Selling all ${count(OURS)} now, what happens?`,
      options: [
        `The sale of ${short} shares will fail`,
        "All of it settles, on the fund's own records",
        `The sale of all ${count(THEIRS)} at the broker fails`,
        "Nothing: the administrator covers it",
      ],
      answer: 0,
      why: `${count(OURS)} − ${count(THEIRS)} = ${short}. Those shares are in the fund's records but not at the broker, so that part of the sale will fail.`,
      teaches: heading("Cases", "Why its age counts"),
    }),
    questionSlide({
      id: "bsd9-settle-day",
      heading: "Which day?",
      stem: "A made-up case. No holidays. You buy shares in Australia on a Thursday. When do the shares and cash change hands?",
      options: ["Thursday", "Friday", settles, "Tuesday"],
      answer: 2,
      why: `Australia is T+2: two business days after the trade. Friday is the first and ${settles} the second.`,
      teaches: heading("Rules", "Settlement"),
    }),
  ],
};

export default deck;
