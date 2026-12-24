import {
  env,
  figure,
  hl,
  questionSlide,
  steps,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  REVIEW_MONTH,
  alphaPercent,
  aud,
  reviewAttribution,
  reviewCostShare,
  reviewShortSelection,
  type ReviewMonth,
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
import { reviewAttributionChart } from "./buy-side-desk/figures";

/**
 * Session 12 of the buy-side desk course: review, where the P&L came from. Principle: split the
 * result to see whether you were paid for skill or for exposure, then change the process. Rules:
 * market part and selection, shorts against the market, allocation and selection for benchmarked
 * funds, a review of decisions, and luck. Cases: one month with the market up 2%, and the practice
 * desk. Every number shown is computed by `buy-side-desk/book.ts`, and every fact is in
 * `buy-side-desk/sources.md`.
 */

const count = (n: number) => Math.abs(Math.round(n)).toLocaleString("en-US");
/** A result with its sign, as "+72,000" or "−108,000". */
const signed = (n: number) => `${n < 0 ? "−" : "+"}${count(n)}`;
/** A share, as "0.74%". */
const percent = (share: number) =>
  `${String(Number((share * 100).toFixed(2)))}%`;
/** A value in millions, as "A$8m". */
const millions = (value: number) => `A$${String(Math.abs(value) / 1e6)}m`;

const month = REVIEW_MONTH;
const a = reviewAttribution(month);
const costShare = `${String(Math.round(reviewCostShare(a.costs, a.selection) * 100))}%`;
const up = percent(month.market);

/** The sum for one side: value × beta × move, then the result less that. */
const side = (
  name: string,
  { value, beta, actual }: ReviewMonth["longs"],
  split: typeof a.longs,
) =>
  env(
    "example",
    `<b>${name}</b>: market ${value < 0 ? "−" : ""}${millions(value)} × ${String(beta)} × ${up} = ${signed(split.market)}<br>` +
      `Selection: ${signed(actual)} less ${signed(split.market)} = <b>${signed(split.selection)}</b>`,
  );

// The guide's two check questions on numbers: in percent.
const LONG_RUN = { rise: 5, beta: 1.2, market: 3 };
const longSelection = alphaPercent(
  LONG_RUN.rise,
  LONG_RUN.beta,
  LONG_RUN.market,
);
const SHORT_RUN = { rise: 1, beta: 1, market: 2 };
const shortSelection = reviewShortSelection(
  SHORT_RUN.rise,
  SHORT_RUN.beta,
  SHORT_RUN.market,
);

// The two new questions: the numbers are ours, and the book computes them.
const FALL = { value: 5_000_000, beta: 1.2, market: -0.03, actual: -150_000 };
const fall = reviewAttribution({
  ...month,
  market: FALL.market,
  longs: { value: FALL.value, beta: FALL.beta, actual: FALL.actual },
}).longs;
const SMALL = { long: 50_000, short: -10_000, costs: 8000 };
const smallSelection = SMALL.long + SMALL.short;
const smallTotal = smallSelection - SMALL.costs;
const smallShare = percent(reviewCostShare(SMALL.costs, smallSelection));

const deck: DeckSource = {
  id: "buy-side-desk-12-review",
  version: 1,
  title: "Review: where did the P&L come from?",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session twelve of fifteen. Split the result into market, stock selection and costs, then review the decisions behind it. One month is worked through.",
      "Welcome to session twelve of fifteen: review, or where did the profit and loss come from? A month has ended and the book made money. The question is why. First the principle, then the rules, then one month worked through, and a note for a practice desk. Five questions close the session.",
    ),

    principle(
      "Skill, or exposure?",
      `<p><b>Attribution</b> takes the result apart: the market, the picking of stocks, the costs.</p>` +
        `<p>So you can see whether you were paid for ${hl("skill or for exposure")}.</p>` +
        `<p>The review then <b>changes the process</b>. That closes the loop.</p>`,
      "Here is the principle. Attribution takes the result apart: how much was the market, how much the picking of stocks, and what the costs were. That shows whether your pay came from skill, or from exposure. Then the review changes the process. That is what closes the loop.",
    ),

    rule(
      "Split every position in two",
      `<p><b>Market part</b>: the position's beta × the market's move.</p>` +
        `<p><b>Selection</b>, the alpha: the rest.</p>` +
        steps([
          "Do longs and shorts separately",
          "Add the hedge",
          "Subtract costs",
        ]) +
        `<p class="small">Beta and alpha: session 1.</p>`,
      "Each position's return has two parts. The market explains one of them: take the position's beta, times what the market moved. Whatever is left is selection, also called alpha. Work out the longs on their own and the shorts on their own. Then bring in the hedge, and take away the costs.",
    ),
    rule(
      "Judge shorts against the market",
      `<p>Judge the shorts against the market: ${hl("zero is the wrong line")}.</p>` +
        `<p>When the market rises, even a good short book <b>loses money</b>.</p>` +
        `<p>The test: was the loss smaller than its beta predicted?</p>`,
      "Judge the shorts against the market. Zero is the wrong line. When the market rises, even a good short book loses money. The test is whether that loss was smaller than its beta predicted.",
    ),
    rule(
      "Benchmarked funds",
      `<p>For a fund scored against a benchmark, the split is different.</p>` +
        `<p>The standard method is named after <b>Gary Brinson</b>:</p>` +
        `<p><b>Allocation</b>: overweight the right sectors.</p>` +
        `<p><b>Selection</b>: picking the right shares inside each sector.</p>`,
      "For a fund that is scored against a benchmark, the split is different. The standard method is named after Gary Brinson. It separates allocation from selection. Allocation is being overweight the right sectors. Selection is picking the right shares inside each sector.",
    ),
    rule(
      "Review the decisions",
      `<p>Then review the decisions, not just the results.</p>` +
        steps([
          "Hit rate and win-to-loss ratio, by kind of idea",
          "Size: did larger positions earn more than smaller? If not, sizing adds nothing",
          "Each loss: thesis, timing, size or execution?",
          "Cost as a share of alpha",
        ]),
      "Then review the decisions, not just the results. Start with the hit rate and the win to loss ratio, by kind of idea. Ask whether the larger positions earned more than the smaller ones. If they did not, the sizing adds nothing. For each loss, ask what was wrong: the thesis, the timing, the size or the execution. And look at cost as a share of alpha.",
    ),
    rule(
      "Luck and the decision",
      `<p>A sound choice can still lose money, and a poor one can still make it.</p>` +
        `<p>Over a month, results are ${hl("mostly noise")}. Decisions are what you can improve.</p>` +
        `<p>The idea cards of session 4 record what you believed <b>before</b> you knew the outcome. That makes the review possible.</p>`,
      "A sound choice can still lose money, and a poor one can still make it. One month of results is mostly noise. What you can get better at is the choosing. The idea cards of session four allow that: each one holds your belief as it stood before the result came in.",
    ),

    example(
      "One month, market up 2%",
      `<p>A made-up case. The practice book of session 3 has ${millions(month.capital)}. The market rose ${up}.</p>` +
        steps([
          `Longs ${millions(month.longs.value)}, beta ${String(month.longs.beta)}: ${signed(month.longs.actual)}`,
          `Shorts ${millions(month.shorts.value)}, beta ${String(month.shorts.beta)}: ${signed(month.shorts.actual)}`,
          `Futures hedge, all market: ${signed(month.hedge)}`,
          `Costs: ${signed(-month.costs)}`,
        ]) +
        `<p class="small">Results in A$.</p>`,
      "A made-up case. It is one month. The practice book of session three has ten million Australian dollars, and the market rose two percent. The longs, eight million dollars at a beta of one point one, made two hundred and forty-eight thousand. The shorts, six million at a beta of zero point nine, lost eighty-four thousand. The futures hedge lost sixty-eight thousand, all of it the market. Costs were twenty-two thousand.",
    ),
    example(
      "Split longs and shorts",
      side("Longs", month.longs, a.longs) +
        side("Shorts", month.shorts, a.shorts) +
        `<p class="small">The hedge: market ${signed(a.hedge.market)}, selection 0.</p>`,
      "Split each side. For the longs, the market part is eight million, times one point one, times two percent: one hundred and seventy-six thousand. They made two hundred and forty-eight thousand, so selection is seventy-two thousand. For the shorts, the market part is a loss of one hundred and eight thousand. They lost only eighty-four thousand, so selection is plus twenty-four thousand. The hedge is all market, with no selection.",
    ),
    example(
      "The month's result",
      figure(
        reviewAttributionChart(),
        1,
        `A$ thousand. With the market hedged away, the picks earned the money, and costs took ${costShare} of what they earned.`,
      ),
      "Here is the month as a picture, in thousands of dollars. The hedged market is zero. The long picks add seventy-two. The short picks add twenty-four. Costs take off twenty-two. The total profit and loss is seventy-four. With the market hedged away, the picks earned the money, and costs took twenty-three percent of what they earned.",
    ),
    example(
      "What the month says",
      `<p>Market: ${signed(a.longs.market)} ${signed(a.shorts.market)} ${signed(a.hedge.market)} = <b>0</b>.</p>` +
        `<p>Selection ${count(a.longs.selection)} + ${count(a.shorts.selection)} = ${count(a.selection)}.</p>` +
        `<p>Less costs ${count(a.costs)} = <b>${aud(a.total)}</b>, ${percent(a.total / month.capital)} of the ${millions(month.capital)} book.</p>` +
        `<p>Shorts lost ${count(month.shorts.actual)} and did well: the rise in the market alone pointed to a loss of ${count(a.shorts.market)}.</p>` +
        `<p>Costs took ${hl(`${costShare} of the selection profit`)}: the number to push down next month.</p>`,
      "What does the month say? Selection was seventy-two thousand plus twenty-four thousand, which is ninety-six thousand. After costs, the book made seventy-four thousand Australian dollars, or zero point seven four percent of the ten million. The rise in the market gave the book nothing: the hedge offset it exactly. The short book lost eighty-four thousand, yet it did well, since the rise in the market on its own pointed to a loss of one hundred and eight thousand. Costs took twenty-three percent of the selection profit. That is the number to push down next month.",
    ),
    example(
      "On your practice desk",
      `<p>Every Friday, spend twenty minutes on a <b>review</b>. Ask the same three things:</p>` +
        steps([
          "Where did money come and go: picking, or exposure?",
          "Did I stretch a rule? Which?",
          "Next week, what is the one change?",
        ]) +
        `<p>Put the answers on paper. ${hl("A review with no written record does not happen.")}</p>`,
      "On a practice desk, spend twenty minutes each Friday on a review, and ask the same three things. Where did money come and go, and was that picking or exposure? Did I stretch a rule, and which one? Next week, what is the one change? Put the answers on paper. A review with no written record does not happen.",
    ),

    questionSlide({
      id: "bsd12-long-selection",
      heading: "How much is selection?",
      stem: `The market rises ${String(LONG_RUN.market)}%. A long position with a beta of ${String(LONG_RUN.beta)} rises ${String(LONG_RUN.rise)}%. How much is selection?`,
      options: [
        "2 percentage points",
        "3.6 percentage points",
        `${String(Number(longSelection.toFixed(1)))} percentage points`,
        "5 percentage points",
      ],
      answer: 2,
      why: `The market explains ${String(LONG_RUN.beta)} × ${String(LONG_RUN.market)}% = 3.6%. The rest of the ${String(LONG_RUN.rise)}% is selection: ${String(Number(longSelection.toFixed(1)))} percentage points.`,
      teaches: heading("Rules", "Split every position in two"),
    }),
    questionSlide({
      id: "bsd12-short-rise",
      heading: "Good or bad?",
      stem: `The market rises ${String(SHORT_RUN.market)}% and your shorts, with a beta of ${String(SHORT_RUN.beta)}.0, rise ${String(SHORT_RUN.rise)}%. How did the short book do?`,
      options: [
        `Good: selection added ${String(shortSelection)}% of the shorts' value`,
        "Bad: it lost money, so selection is −1%",
        "Bad: selection is −3%",
        "Neither: the loss is all market",
      ],
      answer: 0,
      why: `The short book lost ${String(SHORT_RUN.rise)}%, but the market should have cost it ${String(SHORT_RUN.market)}%. So selection added ${String(shortSelection)}%.`,
      teaches: heading("Rules", "Judge shorts against the market"),
    }),
    questionSlide({
      id: "bsd12-idea-first",
      heading: "Why before the trade?",
      stem: "Why record the idea before the trade?",
      options: [
        "So a winning trade proves the thesis was right",
        "So one month of results can judge the idea",
        "So the position need not change after the trade",
        "So the review can compare the outcome with what you believed",
      ],
      answer: 3,
      why: "The record holds what you actually believed, not a story rebuilt after the outcome was known.",
      teaches: heading("Rules", "Luck and the decision"),
    }),
    questionSlide({
      id: "bsd12-falling-market",
      heading: "A falling month",
      stem: `A made-up case. The market falls ${percent(-FALL.market)}. Longs of ${millions(FALL.value)} with a beta of ${String(FALL.beta)} lose ${aud(-FALL.actual)}. How much is selection?`,
      options: [
        "−A$150,000",
        `+${aud(fall.selection)}`,
        `−${aud(fall.selection)}`,
        "−A$330,000",
      ],
      answer: 1,
      why: `The market part is ${millions(FALL.value)} × ${String(FALL.beta)} × −${percent(-FALL.market)} = ${aud(fall.market)}. The longs lost less than that, so selection is +${aud(fall.selection)}.`,
      teaches: heading("Cases", "Split longs and shorts"),
    }),
    questionSlide({
      id: "bsd12-cost-share",
      heading: "What did costs take?",
      stem: `A made-up case. The market is fully hedged. Long picks made ${aud(SMALL.long)}, short picks lost ${aud(-SMALL.short)}, costs ${aud(SMALL.costs)}. The P&L, and costs as a share of selection profit?`,
      options: [
        `${aud(smallTotal)}; costs took 16%`,
        "A$52,000; costs took 13%",
        `${aud(smallTotal)}; costs took ${smallShare}`,
        `${aud(smallTotal)}; costs took 25%`,
      ],
      answer: 2,
      why: `Selection is ${aud(SMALL.long)} less ${aud(-SMALL.short)} = ${aud(smallSelection)}. Less costs, ${aud(smallTotal)}. Costs are ${aud(SMALL.costs)} of ${aud(smallSelection)}, or ${smallShare}.`,
      teaches: heading("Cases", "What the month says"),
    }),
  ],
};

export default deck;
