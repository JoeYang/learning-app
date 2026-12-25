import {
  questionSlide,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  daysToLiquidate,
  gainToRecover,
  investorKeeps,
  kellyBet,
  performanceYearsNeeded,
  type Fees,
} from "./buy-side-desk/book";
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
 * Session 15 of the buy-side desk course: exercises and a four-week plan. Principle: paper first,
 * then four weeks. Rules: the formulas of five of the course's twelve problems, each from the
 * session that teaches it. Cases: the four-week plan, and how far to trust a number. The five
 * questions are those five problems, on the guide's inputs. Every answer is computed by
 * `buy-side-desk/book.ts`, and every fact is in `buy-side-desk/sources.md`.
 */

const FEES: Fees = { gross: 10, assetCharge: 1.5, profitShare: 0.15 };
const FALL = 0.15;
const WIN = 0.52;
const HELD = { position: 2_400_000, daily: 4_000_000, share: 0.2 };
const SHARPE = 0.4;

const percent = (share: number) => `${(share * 100).toFixed(1)}%`;
const net = `${investorKeeps(FEES).toFixed(1)}%`;
const recover = percent(gainToRecover(FALL));
const kelly = kellyBet(WIN, 1);
const whole = (share: number) => `${String(Math.round(share * 100))}%`;
const days = daysToLiquidate(HELD.position, HELD.daily, HELD.share);
const years = performanceYearsNeeded(SHARPE);

/** A week of the plan, with the sessions to read in small print under it, to fit a phone. */
const week = (name: string, read: string, work: string) => [
  `${name}<br><span class="small" style="white-space: nowrap">${read}</span>`,
  work,
];

const formula = (text: string) => `<p><b>${text}</b></p>`;
const from = (session: number, about: string) =>
  `<p class="small">From session ${String(session)}: ${about}.</p>`;

const deck: DeckSource = {
  id: "buy-side-desk-15-exercises",
  version: 2,
  title: "Exercises and a four-week plan",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session fifteen of fifteen. Practice on paper: five of the course's problems, each with its formula, and a plan of four weeks that turns the sessions into a running desk.",
      "Welcome to session fifteen of fifteen: exercises, and a four week plan. The question is how to practise on paper. First the principle. Then five formulas from earlier sessions. Then the plan, week by week, and a word on how far to trust the numbers. Five questions close the session, and each one is a sum.",
    ),

    principle(
      "Paper first, then the desk",
      `<p>The calculations of the course come back as <b>twelve short problems</b>.</p>` +
        `<p>Work them <b>on paper first</b>.</p>` +
        `<p>Then follow a <b>four-week plan</b> that turns the sessions into a running desk.</p>` +
        `<p class="small">This session takes 5 of the twelve.</p>`,
      "Here is the principle. Twelve short problems cover the calculations of the course. Work them on paper first. Then follow a plan of four weeks, which turns the sessions into a running desk. This session takes five of the twelve, from five different sessions.",
    ),

    rule(
      "What the investor keeps",
      formula(
        "(return before fees − charge on assets) × (1 − share of profit)",
      ) +
        `<p>The charge on assets comes off first. The share is taken only from the profit that is left.</p>` +
        from(1, "how a fund is paid"),
      "First formula, from session one. What does the investor keep? Start with the return before fees. Take off the charge on assets. That comes off first. Then the manager takes a share of the profit that is left. So multiply what is left by one minus that share.",
    ),
    rule(
      "The gain that wins back a fall",
      formula("gain needed = fall ÷ (1 − fall)") +
        `<p>Write the fall as a share of the peak. The gain is measured on what is left.</p>` +
        from(3, "the mandate"),
      "Second formula, from session three, on the mandate. After a fall, what gain wins it back? Divide the fall by one minus the fall. The fall is a share of the peak. The gain is measured on what is left, which is smaller than the peak.",
    ),
    rule(
      "The Kelly size of a bet",
      formula("Kelly = edge ÷ odds") +
        `<p>At even odds: chance of winning − chance of losing, as a share of capital.</p>` +
        `<p><b>Half Kelly</b> is half that size.</p>` +
        from(5, "sizing"),
      "Third formula, from session five, on sizing. The Kelly size of a bet is the edge divided by the odds. At even odds, where a win pays what a loss costs, that is the chance of winning less the chance of losing, as a share of capital. Half Kelly is half that size.",
    ),
    rule(
      "Days to sell out",
      formula("days = position ÷ (your share of volume × daily volume)") +
        `<p>Daily volume is the average amount traded in a day. Your share is the most of it you will be.</p>` +
        from(6, "exposure and the pre-trade check"),
      "Fourth formula, from session six. How many days does it take to get out of a position? Take your share of the daily volume times the average daily volume. That is what you can sell in one day. Divide the position by it.",
    ),
    rule(
      "Years to trust a record",
      formula("score ≈ Sharpe ratio × √years") +
        `<p>2 is the usual bar, so years ≈ (2 ÷ Sharpe ratio)², roughly.</p>` +
        from(10, "performance, and the Sharpe ratio"),
      "Fifth formula, from session ten, which explains the Sharpe ratio. How sure is a track record? Roughly, it is the Sharpe ratio, multiplied by the square root of the number of years. Two is the usual bar. So the years needed are roughly two divided by the Sharpe ratio, all squared.",
    ),

    example(
      "Weeks 1–2",
      table(
        1,
        "The plan. Sessions to read are in small print.",
        ["Week", "Do"],
        [
          week(
            "1",
            "Sessions 1–3",
            "Write a mandate on one page. Start a ledger with ten pretend positions",
          ),
          week(
            "2",
            "Sessions 4–6",
            "Build a sizing calculator and an order ticket. Use them for your first ten paper trades",
          ),
        ],
      ),
      "Now the plan. In week one, with sessions one to three, write a mandate on one page, and start a ledger with ten pretend positions. In week two, with sessions four to six, build a sizing calculator and an order ticket, and use them for your first ten paper trades.",
    ),
    example(
      "Weeks 3–4",
      table(
        2,
        "The plan, continued.",
        ["Week", "Do"],
        [
          week(
            "3",
            "Sessions 7–9",
            "Add a cost model. Close every evening. Plant one break, then find it",
          ),
          week(
            "4",
            "Sessions 10–12",
            "Print a first risk report and one-pager. Hold reviews on two Fridays",
          ),
        ],
      ),
      "In week three, with sessions seven to nine, add a cost model, and close every evening. Plant one break, then find it. In week four, with sessions ten to twelve, print a first risk report and one pager, and hold reviews on two Fridays.",
    ),
    example(
      "After week four",
      `<p>Read <b>session 13</b>, on index arbitrage.</p>` +
        `<p>Build a calculator for <b>fair value</b>.</p>` +
        `<p>Keep a log of the <b>basis</b> for a month.</p>`,
      "After the four weeks comes session thirteen, on index arbitrage. Build a calculator for fair value. Keep a log of the basis for a month.",
    ),
    example(
      "Before you trust a number",
      `<p>The worked examples are sums on <b>made-up inputs</b>.</p>` +
        `<p>Index levels, rates and fees are round teaching numbers, not today's market.</p>` +
        `<p>Nothing here recommends a trade, a product or a provider. It is education, not advice.</p>`,
      "One note before the questions. The worked examples are sums on made up inputs. Index levels, rates and fees are round numbers for teaching, not today's market. Nothing here recommends a trade, a product or a provider. This is education, not advice. The aim is to understand how the job is done.",
    ),

    questionSlide({
      id: "bsd15-net-return",
      heading: "After both fees",
      stem: `Before fees a fund earns ${String(FEES.gross)}%. It takes ${String(FEES.assetCharge)}% of assets, and after that ${whole(FEES.profitShare)} of the profit still there. What is the net return?`,
      options: ["7.0%", "8.5%", net, "1.3%"],
      answer: 2,
      why: `The charge first: ${String(FEES.gross)} − ${String(FEES.assetCharge)} = ${String(FEES.gross - FEES.assetCharge)}. The investor keeps ${String(1 - FEES.profitShare)} of that: ${net}.`,
      teaches: heading("Rules", "What the investor keeps"),
    }),
    questionSlide({
      id: "bsd15-recover",
      heading: "Back to the peak",
      stem: `A book has fallen ${whole(FALL)} from its peak. What gain brings it back?`,
      options: [recover, "15.0%", "13.0%", "30.0%"],
      answer: 0,
      why: `${String(FALL)} ÷ ${String(1 - FALL)} gives ${recover}. The gain works on the smaller amount that is left, so it is more than the fall.`,
      teaches: heading("Rules", "The gain that wins back a fall"),
    }),
    questionSlide({
      id: "bsd15-kelly",
      heading: "The Kelly share",
      stem: `At even odds, you win a bet ${whole(WIN)} of the time. What share of capital is the full Kelly size?`,
      options: [whole(WIN), "2%", "48%", whole(kelly)],
      answer: 3,
      why: `${whole(WIN)} − ${whole(1 - WIN)} = ${whole(kelly)} of capital. Half Kelly would be ${whole(kelly / 2)}.`,
      teaches: heading("Rules", "The Kelly size of a bet"),
    }),
    questionSlide({
      id: "bsd15-days",
      heading: "Time to get out",
      stem: `A made-up case. You hold A$2.4 million of a stock. A$4 million of it trades each day, and you will be at most ${whole(HELD.share)} of that. How many days to sell it all?`,
      options: [
        "0.6 days",
        `${String(Math.round(days))} days`,
        "5 days",
        "12 days",
      ],
      answer: 1,
      why: `${whole(HELD.share)} of A$4 million is A$0.8 million a day. A$2.4 million ÷ A$0.8 million = ${String(Math.round(days))} days.`,
      teaches: heading("Rules", "Days to sell out"),
    }),
    questionSlide({
      id: "bsd15-years",
      heading: "Long enough?",
      stem: `A made-up case. A record has a Sharpe ratio of ${String(SHARPE)}. After about how many years does its confidence score reach 2?`,
      options: [
        "5 years",
        "12.5 years",
        `${String(Number(years.toFixed(2)))} years`,
        "0.8 years",
      ],
      answer: 2,
      why: `2 ÷ ${String(SHARPE)} = 5, and 5 squared is ${String(Number(years.toFixed(2)))} years.`,
      teaches: heading("Rules", "Years to trust a record"),
    }),
  ],
};

export default deck;
