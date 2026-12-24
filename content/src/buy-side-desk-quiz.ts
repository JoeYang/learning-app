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
} from "./buy-side-desk/book";
import { TRACK } from "./buy-side-desk/common";

/**
 * The closing quiz of the buy-side desk course: the twelve problems of the guide's session 15, in
 * its order, each on made-up numbers of this course, so that it tests the sum and not memory.
 * A quiz is its manifest only; `buy-side-desk/write-quiz.ts` writes it. Every option is computed
 * by `buy-side-desk/book.ts` or is a learner's slip worked from the same inputs, and every
 * problem is in `buy-side-desk/sources.md`.
 */

const count = (n: number) => n.toLocaleString("en-US");
const millions = (dollars: number) => `A$${String(dollars / 1e6)} million`;
const whole = (share: number) => `${String(Math.round(share * 100))}%`;
const percent = (share: number) => `${(share * 100).toFixed(1)}%`;
const tidy = (n: number) => String(Number(n.toFixed(2)));

/** A question with the right option at `answer` and the three slips around it, in order. */
function problem(
  id: string,
  answer: number,
  prompt: string,
  right: string,
  slips: readonly [string, string, string],
  why: string,
) {
  const options: string[] = [...slips];
  options.splice(answer, 0, right);
  return {
    id: `bsd16-${id}`,
    prompt: `A made-up case. ${prompt}`,
    options,
    answer,
    why,
  };
}

// 1. Gross and net exposure.
const CAPITAL = 20_000_000;
const LONGS = 22_000_000;
const SHORTS = 14_000_000;
const { gross, net } = exposure(
  CAPITAL,
  [{ value: LONGS, beta: 1 }],
  [{ value: SHORTS, beta: 1 }],
);
const sides = (g: number, n: number) =>
  `Gross ${whole(g).replace("-", "−")}, net ${whole(n).replace("-", "−")}`;

// 2. Sizing by volatility.
const BUDGET = { bps: 20, capital: 10_000_000 };
const budget = (BUDGET.capital * BUDGET.bps) / 10_000;
const MOVE = 0.04;
const position = positionByVolatility(budget, MOVE);

// 3. Expectancy.
const HIT = 0.3;
const WIN = 6;
const LOSS = 2;
const units = (n: number) => `${n < 0 ? "−" : "+"}${tidy(Math.abs(n))} units`;

// 4. Implementation shortfall.
const ORDER = {
  decided: 20_000,
  decisionPrice: 25,
  arrivalPrice: 25,
  filled: 15_000,
  averageFill: 25.1,
  close: 25.6,
  commissionBps: 0,
};
const short = shortfall(ORDER);
const cost = (dollars: number, bps: number) =>
  `${aud(dollars)}, which is ${String(Math.round(bps))} basis points`;
const bpsOfDecided = (dollars: number) =>
  (dollars / short.decidedValue) * 10_000;
const onFills = short.impact.dollars + short.delay.dollars;
const missed = short.opportunity.dollars;

// 5. Value at risk.
const VAR = { capital: 20_000_000, daily: 0.004 };
const atRisk = (multiplier: number, daily = VAR.daily) =>
  riskValueAtRisk(VAR.capital, daily, multiplier);

// 6. The gain that wins back a fall.
const FALL = 0.375;

// 7. Years to a confidence score of 2.
const SHARPE = 0.5;

// 8. Fair value of a future.
const FUTURE = { index: 7_300, rate: 0.05, days: 73, dividends: 40 };
const { index, rate, days, dividends } = FUTURE;
const points = (n: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: 1 });
const fair = arbitrageFairValue(index, rate, days, dividends);

// 9. What the investor keeps.
const FEES = { gross: 14, assetCharge: 2, profitShare: 0.25 };
const kept = investorKeeps(FEES);
const fee = (n: number) => `${n.toFixed(1)}%`;

// 10. Days to liquidate.
const HELD = { position: 6_000_000, daily: 5_000_000, share: 0.1 };
const toSell = daysToLiquidate(HELD.position, HELD.daily, HELD.share);
const spell = (n: number) => `${tidy(Number(n.toFixed(2)))} days`;

// 11. Kelly.
const CHANCE = 0.58;
const kelly = kellyBet(CHANCE, 1);

// 12. The square-root rule.
const DAILY = 0.03;
const SHARE = 0.04;
const impact = (bps: number) => `About ${String(Math.round(bps))} basis points`;

export const QUIZ = {
  id: "buy-side-desk-16-twelve-problems",
  version: 1,
  title: "Twelve problems",
  track: TRACK,
  minutes: 9,
  kind: "quiz",
  questions: [
    problem(
      "exposure",
      0,
      `A fund has capital of ${millions(CAPITAL)}. It is long ${millions(LONGS)} and short ${millions(SHORTS)}. What are its gross and net exposure, as a share of capital?`,
      sides(gross.share, net.share),
      [
        sides(net.share, gross.share),
        sides(LONGS / CAPITAL, net.share),
        sides(gross.share, -net.share),
      ],
      `Session 6: gross is longs plus shorts over capital, ${whole(gross.share)}. Net is longs less shorts over capital, ${whole(net.share)}.`,
    ),
    problem(
      "sizing",
      2,
      `The daily risk budget for one position is ${String(BUDGET.bps)} basis points of capital of ${millions(BUDGET.capital)}. The stock typically moves ${whole(MOVE)} a day. Sizing by volatility, how large is the position?`,
      aud(position),
      [
        aud(budget),
        aud(budget * MOVE),
        aud(positionByVolatility(budget * 10, MOVE)),
      ],
      `Session 5: the budget is ${aud(budget)} a day. ${aud(budget)} ÷ ${String(MOVE)} = ${aud(position)}.`,
    ),
    problem(
      "expectancy",
      1,
      `A strategy wins on ${whole(HIT)} of its trades. A win averages ${String(WIN)} units and a loss ${String(LOSS)} units. What is the expectancy of one trade?`,
      units(expectancy(HIT, WIN, LOSS)),
      [
        units(HIT * WIN),
        units(HIT * WIN - LOSS),
        units(expectancy(1 - HIT, WIN, LOSS)),
      ],
      `Session 4: ${String(HIT)} × ${String(WIN)} − ${tidy(1 - HIT)} × ${String(LOSS)} = ${units(expectancy(HIT, WIN, LOSS))}.`,
    ),
    problem(
      "shortfall",
      3,
      `A manager chooses to buy ${count(ORDER.decided)} shares with the price at A$${ORDER.decisionPrice.toFixed(2)}. Only ${count(ORDER.filled)} are filled, at A$${ORDER.averageFill.toFixed(2)}. The close is A$${ORDER.close.toFixed(2)} and there is no commission. What is the implementation shortfall?`,
      cost(short.total.dollars, short.total.bps),
      [
        cost(onFills, bpsOfDecided(onFills)),
        cost(missed, bpsOfDecided(missed)),
        cost(
          short.total.dollars,
          (short.total.dollars / (ORDER.filled * ORDER.decisionPrice)) * 10_000,
        ),
      ],
      `Session 7: ${aud(onFills)} on the filled shares plus ${aud(missed)} on those missed is ${aud(short.total.dollars)}, over the ${aud(short.decidedValue)} decided: ${String(Math.round(short.total.bps))} basis points.`,
    ),
    problem(
      "var",
      2,
      `Capital is ${millions(VAR.capital)} and daily volatility is ${(VAR.daily * 100).toFixed(1)}%. What is the 95% one-day VaR?`,
      aud(atRisk(1.645)),
      [aud(atRisk(1)), aud(atRisk(2.326)), aud(atRisk(1.645, VAR.daily * 10))],
      `Session 11: 1.645 × ${String(VAR.daily)} × ${aud(VAR.capital)} = ${aud(atRisk(1.645))}.`,
    ),
    problem(
      "recover",
      0,
      `A book is ${percent(FALL)} below its peak. What gain does it need to get back there?`,
      percent(gainToRecover(FALL)),
      [percent(FALL), percent(FALL / (1 + FALL)), percent(1 / (1 - FALL))],
      `Session 3: ${String(FALL)} ÷ ${String(1 - FALL)} = ${percent(gainToRecover(FALL))}.`,
    ),
    problem(
      "years",
      3,
      `A track record has a Sharpe ratio of ${String(SHARPE)}. After roughly how many years does its confidence score reach 2?`,
      `${tidy(performanceYearsNeeded(SHARPE))} years`,
      [
        `${tidy(2 / SHARPE)} years`,
        `${tidy((2 * SHARPE) ** 2)} year`,
        `${tidy(2 / SHARPE ** 2)} years`,
      ],
      `Session 10: years ≈ (2 ÷ ${String(SHARPE)})², which is ${tidy(performanceYearsNeeded(SHARPE))}, roughly.`,
    ),
    problem(
      "fair-value",
      1,
      `An index stands at ${count(index)}. The interest rate is ${whole(rate)} a year, the future expires in ${String(days)} days, and dividends due before then are worth ${String(dividends)} points. What is the fair value of the future?`,
      points(fair),
      [
        points(arbitrageFairValue(index, rate, days, 0) + dividends),
        points(arbitrageFairValue(index, rate, days, 0)),
        points(arbitrageFairValue(index, rate, 365, dividends)),
      ],
      `Session 13: ${count(index)} × (1 + ${String(rate)} × ${String(days)} ÷ 365) − ${String(dividends)} = ${points(fair)}.`,
    ),
    problem(
      "net-return",
      2,
      `In one year a fund earns ${String(FEES.gross)}% before fees. It charges ${String(FEES.assetCharge)}% of assets first, and then ${whole(FEES.profitShare)} of the profit that remains. What is the net return?`,
      fee(kept),
      [
        fee(FEES.gross * (1 - FEES.profitShare) - FEES.assetCharge),
        fee(FEES.gross - FEES.assetCharge),
        fee(investorKeeps({ ...FEES, assetCharge: 0 })),
      ],
      `Session 1: (${String(FEES.gross)} − ${String(FEES.assetCharge)}) × ${String(1 - FEES.profitShare)} = ${fee(kept)}.`,
    ),
    problem(
      "liquidate",
      3,
      `A fund holds ${millions(HELD.position)} of a stock that trades ${millions(HELD.daily)} a day. It will sell no more than ${whole(HELD.share)} of a day's volume. How many days does selling the whole position take?`,
      spell(toSell),
      [
        spell(daysToLiquidate(HELD.position, HELD.daily, 1)),
        spell((HELD.position * HELD.share) / HELD.daily),
        `${(HELD.daily / (HELD.share * HELD.position)).toFixed(1)} days`,
      ],
      `Session 6: ${millions(HELD.position)} ÷ (${String(HELD.share)} × ${millions(HELD.daily)}) = ${spell(toSell)}.`,
    ),
    problem(
      "kelly",
      0,
      `A bet at even odds comes off ${whole(CHANCE)} of the time. What fraction of capital does the Kelly rule stake?`,
      whole(kelly),
      [whole(CHANCE), whole(1 - CHANCE), whole(kelly / 2)],
      `Session 5: at even odds, ${whole(CHANCE)} − ${whole(1 - CHANCE)} = ${whole(kelly)} of capital.`,
    ),
    problem(
      "impact",
      1,
      `A stock has daily volatility of ${whole(DAILY)}. An order is ${whole(SHARE)} of its daily volume. By the square-root rule, roughly what impact should it expect?`,
      impact(impactBps(DAILY, SHARE)),
      [
        impact(DAILY * SHARE * 10_000),
        impact(impactBps(DAILY, 1)),
        impact(DAILY * Math.sqrt(SHARE * 100) * 10_000),
      ],
      `Session 7: ${whole(DAILY)} × √${String(SHARE)} = ${String(DAILY * 100)}% × ${tidy(Math.sqrt(SHARE))}, about ${String(Math.round(impactBps(DAILY, SHARE)))} basis points.`,
    ),
  ],
};

/** The files of the quiz's folder, as text: the manifest only. */
export function quizFiles(): { "manifest.json": string } {
  return { "manifest.json": `${JSON.stringify(QUIZ, null, 2)}\n` };
}
