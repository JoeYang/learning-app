import {
  figure,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  MANDATE,
  RISK,
  aud,
  exposure,
  riskBreachesExpected,
  riskDailyVolatility,
  riskExpectedShortfall,
  riskSpreadLoss,
  riskValueAtRisk,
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
import { riskReturnHistogram } from "./buy-side-desk/figures";

/**
 * Session 11 of the buy-side desk course: risk, how much can it lose. Principle: three questions,
 * and limits that turn the answers into actions. Rules: value at risk, expected shortfall, stress
 * tests, factor risk, margin and liquidity. Cases: the risk report of the practice book, with a
 * VaR of 0.6% and stress losses many times larger, and the practice desk. Every number shown is
 * computed by `buy-side-desk/book.ts`, and every fact is in `buy-side-desk/sources.md`.
 */

const percent = (share: number, digits = 2) =>
  `${String(Number((share * 100).toFixed(digits)))}%`;
const millions = (dollars: number) => `A$${String(dollars / 1_000_000)}m`;
/** A value at risk as the guide prints it, to the nearest hundred dollars. */
const hundreds = (dollars: number) => aud(Math.round(dollars / 100) * 100);
const loss = (dollars: number) => `−${aud(dollars)}`;
const ofCapital = (dollars: number) => percent(dollars / MANDATE.capital, 1);

const DAILY = riskDailyVolatility(RISK.annualVolatility);
const var95 = riskValueAtRisk(MANDATE.capital, DAILY, RISK.z95);
const var99 = riskValueAtRisk(MANDATE.capital, DAILY, RISK.z99);
const tenDay = riskValueAtRisk(MANDATE.capital, DAILY, RISK.z99, 10);

// The three stress tests, on the book of session 6 before its futures hedge.
const book = exposure(
  MANDATE.capital,
  [{ value: RISK.longs, beta: 1.1 }],
  [{ value: RISK.shorts, beta: 0.9 }],
);
const MARKET = 0.1 * book.betaNet.dollars;
const UNWIND = riskSpreadLoss(RISK.longs, RISK.shorts, -0.05, 0.05);
const SQUEEZE = riskSpreadLoss(RISK.longs, RISK.shorts, 0, 0.2);

// The guide's check questions.
const [SMALL_CAPITAL, SMALL_VOL] = [5_000_000, 0.005];
const small = riskValueAtRisk(SMALL_CAPITAL, SMALL_VOL, RISK.z95);
const smallWide = riskValueAtRisk(SMALL_CAPITAL, SMALL_VOL, RISK.z99);
const smallTen = riskValueAtRisk(SMALL_CAPITAL, SMALL_VOL, RISK.z95, 10);
const expected = `${String(Math.floor(riskBreachesExpected(250, 0.95)))} or ${String(Math.ceil(riskBreachesExpected(252, 0.95)))}`;

// The two new questions: the numbers are ours, and the book computes them.
const LINE = 50_000;
const BAD_DAYS = [55_000, 60_000, 70_000, 95_000];
const tail = riskExpectedShortfall(BAD_DAYS, LINE);
const [CAPITAL2, LONGS2, SHORTS2, MOVE2] = [
  8_000_000, 7_000_000, 5_000_000, 0.06,
];
const spread = riskSpreadLoss(LONGS2, SHORTS2, -MOVE2, MOVE2);
const net2 = riskSpreadLoss(LONGS2, SHORTS2, -MOVE2, -MOVE2);
const longOnly2 = LONGS2 * MOVE2;
const shortOnly2 = SHORTS2 * MOVE2;
const share2 = (dollars: number) => percent(dollars / CAPITAL2);

/** A row whose first cell has a note in small print under its name, to fit a phone. */
const noted = (name: string, note: string, value: string) => [
  `${name}<br><span class="small">${note}</span>`,
  value,
];

const deck: DeckSource = {
  id: "buy-side-desk-11-risk",
  version: 1,
  title: "Risk: how much can it lose?",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session eleven of fifteen. A normal bad day, a crisis, and bets that are secretly the same bet: how the buy-side measures what it could lose, and what a limit does with the answer.",
      "Welcome to session eleven of fifteen: risk, or how much can it lose? The last session asked whether the results were any good. This one asks what could go wrong from here. First the principle, then the rules, then the risk report of one book worked through, and a note for a practice desk. Five questions close the session.",
    ),

    principle(
      "Three separate questions",
      `<p>Measuring risk means ${hl("three different questions")}.</p>` +
        steps([
          "An ordinary bad day: how bad?",
          "A crisis: how much then?",
          "Which bets are one bet in disguise?",
        ]) +
        `<p><b>Limits</b> then say what to do about each answer.</p>`,
      "Here is the principle. Measuring risk means three different questions. How bad is an ordinary bad day? How much goes in a crisis? And which of your bets are really one bet in disguise? Limits then turn the answers into action.",
    ),

    rule(
      "Value at risk: the normal bad day",
      `<p><b>VaR</b>: a loss that only a chosen share of days should pass.</p>` +
        `<p class="small">At 95% over one day, A$62,000 means: expect a bigger loss about one day in 20.</p>` +
        `<p>95%: ${String(RISK.z95)} × daily volatility × capital. For 99%: ${String(RISK.z99)}.</p>` +
        `<p>${hl("Count the breaches.")} At 95%, about ${expected} a year is right. Many more: the model is wrong.</p>`,
      "Value at risk, or VaR, describes the normal bad day. You choose a share of days, and VaR is the loss that only that share should pass. Say the ninety-five percent one day VaR is sixty-two thousand Australian dollars. Then expect a bigger loss about one day in twenty. To compute it at ninety-five percent, take one point six four five, times the daily volatility, times the capital. At ninety-nine percent, the multiplier is two point three two six. Then count how often it really happens. About twelve or thirteen breaches a year is right. Many more means the model is wrong.",
    ),
    rule(
      "Expected shortfall: how bad when bad",
      `<p>VaR is silent on what lies past its line. <b>Expected shortfall</b> averages the losses of those days.</p>` +
        figure(
          riskReturnHistogram(),
          1,
          "The simulated book of session 10. The 95% VaR is 0.62% of capital; the average loss beyond it is 0.87%.",
        ),
      "Value at risk stops at its line. It is silent on how large the losses past it are. Expected shortfall fills that gap: it averages the losses of the days that cross the line. The picture shows the daily returns of the simulated book from session ten. It is a made-up fund, not a real one. The ninety-five percent VaR is zero point six two percent of capital. The average loss beyond it is zero point eight seven percent.",
    ),
    rule(
      "Stress tests: the crisis",
      `<p>Choose ${hl("particular events")}, and price the book again under each. A plain “what if”, with no statistics.</p>` +
        `<p>When a book is hedged, this matters more than VaR, since the danger is not in ordinary days.</p>` +
        `<p>With no net market bet, the risk sits in the <b>gap</b> between longs and shorts. A squeeze or a crowded unwind can shift it while the index stands still.</p>`,
      "Stress tests are for the crisis. Choose particular events, and price the book again under each one. It is a plain what if, with no statistics. When a book is hedged, this table matters more than value at risk, since the danger is not in ordinary days. Take a market neutral book. Its risk sits in the gap between the longs and the shorts. A squeeze, or a crowded unwind, can shift that gap while the index stands still.",
    ),
    rule(
      "Bets that are the same bet",
      `<p>Twenty positions can share ${hl("one hidden driver")}:</p>` +
        steps([
          "Small or cheap companies",
          "Last year's winners, or one sector",
          "One crowd of funds holding them all",
        ]) +
        `<p>A risk model sorts risk three ways: market, factors, and each stock's own. <b>Pod shops</b> aim to hold mostly the last, and hedge away the others.</p>`,
      "The third question is factor risk: bets that turn out to be one bet. Twenty positions can share one hidden driver. It may be small companies, cheap companies, last year's winners, or one sector. It may simply be that one crowd of funds holds them all. A risk model sorts the book's risk three ways: the market, the factors, and each stock's own. Pod shops aim to hold mostly the last kind, and they hedge away the others.",
    ),
    rule(
      "Leverage and margin",
      `<p>The portfolio secures the prime broker's loan. When it loses value, the broker wants <b>more collateral</b>.</p>` +
        `<p>If the fund cannot find it, ${hl("the broker sells the positions")}, at any price going.</p>` +
        `<p>Session 3's limits make the fund cut first, by its own hand.</p>`,
      "Next, leverage and margin. The prime broker lends money, and the portfolio secures the loan. When the portfolio loses value, the broker wants more collateral. If the fund cannot find it, the broker sells the positions, at any price going. The limits we met in session three are there to make the fund cut first, by its own hand.",
    ),
    rule(
      "Liquidity moves with stress",
      `<p><b>Days to liquidate</b> (session 6) assumes a calm market.</p>` +
        `<p>Under stress your names may trade less, while ${hl("funds similar to yours sell them too")}.</p>`,
      "Last of the rules: liquidity moves with stress. Days to liquidate, from session six, assumes a calm market. Under stress, the shares you hold may trade less. At the same time, funds similar to yours are selling them too.",
    ),

    example(
      "The VaR report",
      `<p>The practice book: capital ${aud(MANDATE.capital)} (session 3), ${percent(RISK.annualVolatility)} volatility a year, about ${percent(DAILY)} a day (${percent(RISK.annualVolatility)} ÷ √252; the table uses the unrounded figure).</p>` +
        table(
          1,
          "The working is in small print.",
          ["Measure", "Value"],
          [
            noted(
              "95% one-day VaR",
              `${String(RISK.z95)} × daily volatility`,
              hundreds(var95),
            ),
            noted(
              "99% one-day VaR",
              `${String(RISK.z99)} × daily volatility`,
              hundreds(var99),
            ),
            noted("99% ten-day VaR", "one-day × √10", hundreds(tenDay)),
          ],
        ),
      "Now the case: the risk report for the practice book, on ten million Australian dollars. The book runs at six percent volatility a year, which is zero point three eight percent a day. The ninety-five percent one day value at risk is sixty-two thousand, two hundred dollars. At ninety-nine percent it is eighty-seven thousand, nine hundred. Over ten days, at ninety-nine percent, multiply by the square root of ten: two hundred and seventy-eight thousand dollars.",
    ),
    example(
      "Three stress tests",
      table(
        2,
        `The book of session 6, before its futures hedge: longs ${millions(RISK.longs)}, shorts ${millions(RISK.shorts)}.`,
        ["Scenario", "Loss"],
        [
          noted(
            "Market falls 10%",
            `beta-adjusted net is A$3.4m`,
            `${loss(MARKET)}<br><span class="small">−${ofCapital(MARKET)} of capital</span>`,
          ),
          noted(
            "Crowded unwind",
            "longs fall 5%, shorts rise 5%",
            `${loss(UNWIND)}<br><span class="small">−${ofCapital(UNWIND)}</span>`,
          ),
          noted(
            "Short squeeze",
            "every short rises 20%",
            `${loss(SQUEEZE)}<br><span class="small">−${ofCapital(SQUEEZE)}</span>`,
          ),
        ],
      ),
      "Now three stress tests, on the book from session six, before its futures hedge. First, the market falls ten percent. The book's beta adjusted net is three point four million dollars, so it loses three hundred and forty thousand, or three point four percent of capital. Second, a crowded unwind: the longs fall five percent and the shorts rise five percent. The loss is seven hundred thousand, seven percent. Third, a short squeeze: every short rises twenty percent. The loss is one million two hundred thousand dollars, twelve percent.",
    ),
    example(
      "5 to 20 times the VaR",
      `<p>VaR is near ${hl("0.6% of capital")}. The stress tests lose <b>5 to 20 times</b> as much.</p>` +
        `<p>The squeeze alone goes straight through the ${percent(MANDATE.stop)} stop (session 3).</p>` +
        `<p class="small">The ${percent(MANDATE.stop)} level is a pod-shop figure from secondary articles.</p>` +
        `<p>Hence the caps on gross exposure and on each short: ${hl("VaR alone would not call for them")}.</p>`,
      "Put the two side by side. Value at risk is near zero point six percent of capital. The stress tests lose five to twenty times as much. The squeeze alone goes straight through the seven and a half percent stop from session three. The seven and a half percent level is a pod shop figure from secondary articles. Hence the caps on gross exposure and on each short position. Value at risk alone would not have called for them.",
    ),
    example(
      "On your practice desk",
      `<p>${hl("Print one risk report every evening:")}</p>` +
        steps([
          "Gross, net and beta-adjusted net",
          "The five largest positions",
          "VaR, and all three stress losses",
          "Drawdown from peak",
          "How much of each limit is used",
        ]) +
        `<p>Add colour only above 80% of a limit.</p>`,
      "On a practice desk, print one risk report every evening. Put in gross, net, and beta adjusted net. The five largest positions. The value at risk, and all three stress losses. How far the book is below its peak. And how much of each limit is used. Add colour only when something is above eighty percent of a limit.",
    ),

    questionSlide({
      id: "bsd11-var-small",
      heading: "One bad day",
      stem: `Capital is A$5 million and daily volatility is ${percent(SMALL_VOL)}. What is the 95% one-day VaR?`,
      options: [
        aud(SMALL_CAPITAL * SMALL_VOL),
        aud(small),
        aud(smallWide),
        aud(smallTen),
      ],
      answer: 1,
      why: `${String(RISK.z95)} × ${String(SMALL_VOL)} × 5,000,000 = ${aud(small)}.`,
      teaches: heading("Rules", "Value at risk: the normal bad day"),
    }),
    questionSlide({
      id: "bsd11-breaches",
      heading: "Thirty breaches",
      stem: "A 95% one-day VaR was breached 30 times last year. What does that tell you?",
      options: [
        "Nothing: VaR says nothing about losses beyond the line",
        "The model overstates risk: the line is too far out",
        "The model understates risk",
        "All is well: a 95% VaR is passed on about 30 days a year",
      ],
      answer: 2,
      why: `About ${expected} breaches a year were expected. Many more means the model is wrong: it shows too little risk.`,
      teaches: heading("Rules", "Value at risk: the normal bad day"),
    }),
    questionSlide({
      id: "bsd11-neutral",
      heading: "A quiet market",
      stem: "The index hardly moves, yet a market-neutral book has a large loss. How can that be?",
      options: [
        "Its risk is the spread between longs and shorts, which can move on its own",
        "It cannot: with no net market exposure, a flat market means no loss",
        "Its VaR is measured over ten days, not one",
        "Its broker asks for collateral only when the index is flat",
      ],
      answer: 0,
      why: "A crowded unwind or a squeeze moves the spread between the longs and the shorts without moving the index.",
      teaches: heading("Rules", "Stress tests: the crisis"),
    }),
    questionSlide({
      id: "bsd11-shortfall",
      heading: "Beyond the line",
      stem: `A made-up case. A book's VaR is ${aud(LINE)}. On the four days that crossed it, the losses were ${BAD_DAYS.map(aud).join(", ")}. What is the expected shortfall?`,
      options: [
        aud(tail - LINE),
        aud(65_000),
        aud(Math.max(...BAD_DAYS)),
        aud(tail),
      ],
      answer: 3,
      why: `Expected shortfall is the average loss on the days that cross the line: the four losses average ${aud(tail)}.`,
      teaches: heading("Rules", "Expected shortfall: how bad when bad"),
    }),
    questionSlide({
      id: "bsd11-unwind",
      heading: "An unwind",
      stem: `A made-up case. Capital ${aud(CAPITAL2)}, longs ${aud(LONGS2)}, shorts ${aud(SHORTS2)}. The longs fall ${percent(MOVE2)} and the shorts rise ${percent(MOVE2)}. What is lost, against a ${percent(MANDATE.stop)} stop on capital?`,
      options: [
        `${share2(net2)} of capital: well inside the stop`,
        `${share2(spread)} of capital: through the stop`,
        `${share2(longOnly2)} of capital: inside the stop`,
        `${share2(shortOnly2)} of capital: inside the stop`,
      ],
      answer: 1,
      why: `Longs lose ${aud(longOnly2)} and shorts ${aud(shortOnly2)}: ${aud(spread)}, or ${share2(spread)} of capital. Both sides lose at once.`,
      teaches: heading("Cases", "Three stress tests"),
    }),
  ],
};

export default deck;
