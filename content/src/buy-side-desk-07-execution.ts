import {
  env,
  figure,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  EDGE_BPS,
  ORDER,
  VOLATILITY,
  VWAP,
  aud,
  impactBps,
  shareWhereImpactIs,
  shortfall,
  slippageBps,
  type Cost,
  type Order,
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
import { impactCurve, paperGainSteps } from "./buy-side-desk/figures";

/**
 * Session 7 of the buy-side desk course: execution, as the client of the algorithm marks it.
 * Principle: execution is money lost between the decision and the fill. Rules: the four parts and
 * their owners, four benchmarks and what each hides, the square-root rule, and capacity. Cases:
 * one buy order of 100,000 shares, and the practice desk. Every number shown is computed by
 * `buy-side-desk/book.ts`, and every fact is in `buy-side-desk/sources.md`.
 */

const count = (n: number) => n.toLocaleString("en-US");
const price = (n: number) => n.toFixed(2);
/** A share of volume or a volatility, as "2.25%". */
const percent = (share: number) =>
  `${String(Number((share * 100).toFixed(2)))}%`;
const bps = (value: number) => String(Math.round(value));

const s = shortfall(ORDER);
const beatVwap = bps(-slippageBps(ORDER.averageFill, VWAP));
const gone = shareWhereImpactIs(EDGE_BPS, VOLATILITY);

/** A row whose first cell has a note in small print under its name, to fit a phone. */
const owned = (name: string, owner: string, why: string) => [
  `${name}<br><span class="small">${owner}</span>`,
  why,
];

/** A row of the money table: the working sits under the name, to fit a phone. */
const part = (name: string, working: string, cost: Cost) => [
  `${name}<br><span class="small">${working}</span>`,
  count(Math.round(cost.dollars)),
  bps(cost.bps),
];

// The two new questions: the numbers are ours, and the book computes them.
const CHECK: Order = {
  decided: 50_000,
  decisionPrice: 10,
  arrivalPrice: 10,
  filled: 40_000,
  averageFill: 10.06,
  close: 10.3,
  commissionBps: 0,
};
const LATE: Order = {
  decided: 60_000,
  decisionPrice: 8,
  arrivalPrice: 8.05,
  filled: 60_000,
  averageFill: 8.06,
  close: 8.1,
  commissionBps: 0,
};
const checked = shortfall(CHECK);
const late = shortfall(LATE);
const [CALM, SMALL_DAY] = [0.015, 0.09];
const calmGone = shareWhereImpactIs(EDGE_BPS, CALM);

const deck: DeckSource = {
  id: "buy-side-desk-07-execution",
  version: 2,
  title: "Execution: what getting in costs",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session seven of fifteen. The buy-side marks an algorithm by the money lost between the decision and the fill: four parts, four benchmarks, and why size costs.",
      "Welcome to session seven of fifteen: execution, or what getting in costs. A manager has an idea, and somebody has to buy the shares. We take the side of the client, who marks how well that was done. First the principle, then the rules, then one buy order worked through, and a note for a practice desk. Five questions close the session.",
    ),

    principle(
      "Lost between decision and fill",
      `<p>The buy-side measures execution by the ${hl("money lost on the way from decision to fill")}.</p>` +
        `<p>The measure is <b>implementation shortfall</b>.</p>` +
        `<p>Imagine a <b>paper portfolio</b>: it bought everything at the decision price, for free. The shortfall is its gap to what really happened.</p>`,
      "Here is the principle. The buy side measures execution by the money lost on the way from the decision to the fill. The measure is called implementation shortfall. Picture two portfolios. The first is on paper: it bought everything the manager wanted, at the price on the screen when they decided, and it paid nothing to do it. The second is the real one, with its real fills and its real fees. The gap between them is the shortfall. It is the price of turning an idea into shares.",
    ),

    rule(
      "Four parts and their owners",
      table(
        1,
        "The gap, in the standard textbook form. Owners in small print.",
        ["Part", "Why it costs"],
        [
          owned(
            "Delay",
            "PM and process",
            "Price moved before the order arrived",
          ),
          owned(
            "Impact",
            "Trader and algorithm",
            "Our own order pushed the price",
          ),
          owned(
            "Opportunity",
            "Too much patience",
            "Some never filled; the stock went on",
          ),
          owned("Explicit", "No owner named", "Commission, fees, taxes"),
        ],
      ),
      "The gap splits into four parts. This is the standard textbook form. Delay: after the decision, the price moved before the order got to the market. That belongs to the portfolio manager and the process. Impact: the order itself pushed the price, so its fills were worse than the price it found on arrival. That belongs to the trader and the algorithm. Opportunity cost: some shares were never filled, and the stock moved on without you. It is the price of being too patient. Last, explicit costs: commission, fees and taxes. The split matters because the parts have different owners.",
    ),
    rule(
      "Four benchmarks",
      table(
        2,
        "Small print: what each is good for.",
        ["Against", "What it hides"],
        [
          owned("Arrival price", "Judges the trader", "Delay before arrival"),
          owned(
            "Decision price",
            "Cost of the whole idea",
            "Needs a recorded decision time",
          ),
          owned("VWAP", "Patient, no view", "A big order flatters itself"),
          owned("Close", "Index funds", "Crowds the closing auction"),
        ],
      ) +
        `<p class="small">VWAP: the day's volume-weighted average price. Your own order is part of it.</p>`,
      "A benchmark is the price you are scored against, and each one hides something. The arrival price is good for judging the trader, but it says nothing about delay before the order arrived. The decision price gives the whole cost of an idea, but it needs a recorded decision time. VWAP, the volume weighted average price, suits patient orders with no view. But your own order is part of it, so a big order flatters itself. The close suits index funds, which are valued at the close, but it crowds the closing auction.",
    ),
    rule(
      "The square-root rule",
      `<p>Many studies find: impact ≈ daily volatility × √(order ÷ daily volume), roughly.</p>` +
        `<p class="small">One of them: Tóth and co-authors, 2011, futures trades by Capital Fund Management.</p>` +
        figure(
          impactCurve(VOLATILITY, [0.01, 0.04, 0.1, 0.25]),
          1,
          `A stock with ${percent(VOLATILITY)} daily volatility. Four times the size, twice the cost per share.`,
        ),
      "Now, why size costs. Many studies find a pattern in the price impact of an order. It is roughly the daily volatility of the stock, multiplied by the square root of the order size as a share of a day's volume, and by a constant close to one. One of them is by Toth and co-authors, in twenty eleven, on futures trades by Capital Fund Management. Take a stock with two percent daily volatility. One percent of a day's volume costs about twenty basis points. Four percent costs forty. Ten percent, sixty-three. Twenty-five percent, a hundred. Four times the size costs twice as much per share.",
    ),
    rule(
      "A scale from real trades",
      `<p>US$1.7 trillion of real trades by one large manager, 1998 to 2016.</p>` +
        `<p>Average impact for orders finished within a day: ${hl("just under 9 basis points")}.</p>` +
        `<p class="small">Frazzini, Israel and Moskowitz, “Trading Costs”, read through a published summary.</p>`,
      "For a sense of scale, here is one large manager. Across one point seven trillion US dollars of real trades, from nineteen ninety-eight to twenty sixteen, the average impact was just under nine basis points, for orders finished within a day. That is from Frazzini, Israel and Moskowitz, in a paper called Trading Costs, read through a published summary.",
    ),
    rule(
      "Capacity",
      `<p>Cost per dollar rises with size, so every strategy has a size where costs eat the whole edge.</p>` +
        `<p>An idea worth ${String(EDGE_BPS)} bps a trade, volatility ${percent(VOLATILITY)}:</p>` +
        steps([
          `At 1% of volume, impact is about ${bps(impactBps(VOLATILITY, 0.01))} bps: profit`,
          `At ${percent(gone)}, impact reaches ${bps(impactBps(VOLATILITY, gone))} bps: nothing left`,
        ]) +
        `<p>This is why funds close to new money.</p>`,
      "This leads to capacity. Cost per dollar rises with size, so for any strategy there is a size where costs take all of the edge. Take an idea worth thirty basis points a trade, in our stock with two percent volatility. Trade one percent of the daily volume, and impact is about twenty basis points, so money is left. Trade two and a quarter percent, and impact reaches thirty. Nothing is left. This is why funds close to new money.",
    ),

    example(
      "Paper against real",
      `<p>The PM decides to buy ${count(ORDER.decided)} shares at ${price(ORDER.decisionPrice)}. It reaches the market at ${price(ORDER.arrivalPrice)}.</p>` +
        `<p>${count(ORDER.filled)} fill at ${price(ORDER.averageFill)} on average. The close is ${price(ORDER.close)}. Commission: ${String(ORDER.commissionBps)} bps.</p>` +
        steps([
          `Paper gain: ${aud(s.paper)}`,
          `Real gain: ${aud(s.real)}`,
          `Shortfall: <b>${aud(s.total.dollars)}</b>, or ${bps(s.total.bps)} bps of ${aud(s.decidedValue)}`,
        ]),
      "Now the case, with a pretend order. The manager decides to buy one hundred thousand shares, with the price at twenty dollars. When the order reaches the market, the price is twenty dollars and two cents. By the close, eighty thousand shares are filled at an average of twenty dollars and eight cents, and the stock closes at twenty twenty. Commission is five basis points. On paper, the gain is twenty thousand Australian dollars. In fact it is eight thousand, seven hundred and ninety-seven. The shortfall is eleven thousand, two hundred and three dollars, or fifty-six basis points of the two million decided.",
    ),
    example(
      "The four parts in money",
      table(
        3,
        "The order's shortfall, split.",
        ["Part", "A$", "bps"],
        [
          part(
            "Delay",
            `${count(ORDER.filled)} × ${price(ORDER.arrivalPrice - ORDER.decisionPrice)}`,
            s.delay,
          ),
          part(
            "Impact",
            `${count(ORDER.filled)} × ${price(ORDER.averageFill - ORDER.arrivalPrice)}`,
            s.impact,
          ),
          part(
            "Opportunity",
            `${count(ORDER.decided - ORDER.filled)} × ${price(ORDER.close - ORDER.decisionPrice)}`,
            s.opportunity,
          ),
          part(
            "Commission",
            `${String(ORDER.commissionBps)} bps of fills`,
            s.commission,
          ),
        ],
      ),
      "Split the shortfall. Delay: eighty thousand shares times two cents is sixteen hundred dollars, or eight basis points. Impact: the same shares times six cents is four thousand eight hundred, or twenty-four basis points. Opportunity: the twenty thousand shares never bought, times the twenty cents the stock moved, is four thousand, or twenty basis points. Commission: eight hundred and three dollars, or four basis points. So the trader and the algorithm own the largest part here, but not most of the bill. Delay and the unfilled shares are larger together.",
    ),
    example(
      "Where the paper gain went",
      figure(
        paperGainSteps(ORDER),
        2,
        "From the paper gain down to the real one.",
      ),
      "Here is the same order as a picture. Start with the paper gain of twenty thousand dollars. Take off sixteen hundred for delay. Take off four thousand eight hundred for impact. Take off four thousand for the shares that never filled. Take off eight hundred and three for commission. What is left is the real gain: eight thousand, seven hundred and ninety-seven dollars. Less than half of what the idea made on paper.",
    ),
    example(
      "Both statements are true",
      `<p>The same order. Suppose the day's VWAP was ${price(VWAP)}.</p>` +
        env(
          "example",
          `The fill of ${price(ORDER.averageFill)} <b>beat VWAP</b> by ${beatVwap} bps.`,
        ) +
        env(
          "example",
          `The order <b>lost ${aud(s.total.dollars)}</b>, ${bps(s.total.bps)} bps, against the decision.`,
        ) +
        `<p>The benchmark you pick decides what you see.</p>`,
      "One more look at the same order. Suppose the day's volume weighted average price was twenty dollars and ten cents. The trader paid twenty dollars and eight cents, so the report says: beat VWAP by ten basis points. The shortfall report says: lost eleven thousand, two hundred and three dollars against the decision. Both statements are true. They answer different questions. The first asks how the fills compare with the day. The second asks what it cost to act on the idea. Which benchmark you pick decides what you see.",
    ),
    example(
      "On your practice desk",
      `<p>${hl("Paper fills are too generous.")}</p>` +
        `<p>One paper broker's documentation says its simulator leaves out market impact, queue position and latency slippage.</p>` +
        steps([
          "Add a cost model: the square-root rule plus half the spread",
          "Record three prices: decision, arrival, fill",
          "Compute the shortfall each evening",
        ]),
      "On a practice desk, fills on paper are too generous. According to one paper broker's documentation, market impact, queue position and latency slippage are all missing from its simulator. Another one fills only at the top of the order book. So add a cost model of your own, made of the square root rule plus half the spread. Then record three prices for every order: the price at the decision, the price at arrival, and the price of the fill. Each evening, compute the shortfall. The split then shows where the money goes.",
    ),

    questionSlide({
      id: "bsd7-shortfall-bps",
      heading: "What did it cost?",
      stem: `You decide to buy ${count(CHECK.decided)} shares at ${price(CHECK.decisionPrice)}. You fill ${count(CHECK.filled)} at ${price(CHECK.averageFill)} and the stock closes at ${price(CHECK.close)}. Ignore commission. What is the shortfall?`,
      options: [
        "48 basis points",
        `${bps(checked.total.bps)} basis points`,
        "60 basis points",
        "135 basis points",
      ],
      answer: 1,
      why: `Fills: ${aud(checked.impact.dollars)}. Unfilled shares: ${aud(checked.opportunity.dollars)}. Together ${aud(checked.total.dollars)}, over the ${aud(checked.decidedValue)} decided: ${bps(checked.total.bps)} basis points.`,
      teaches: heading("Cases", "The four parts in money"),
    }),
    questionSlide({
      id: "bsd7-impact",
      heading: "Expected impact",
      stem: `Daily volatility is ${percent(CALM)} and the order is ${percent(SMALL_DAY)} of a day's volume. By the square-root rule, what impact do you expect?`,
      options: [
        "About 13.5 basis points",
        "About 150 basis points",
        `About ${bps(impactBps(CALM, SMALL_DAY))} basis points`,
        "About 450 basis points",
      ],
      answer: 2,
      why: `${percent(CALM)} times the square root of 0.09, which is 0.3, gives about ${bps(impactBps(CALM, SMALL_DAY))} basis points.`,
      teaches: heading("Rules", "The square-root rule"),
    }),
    questionSlide({
      id: "bsd7-arrival-hides",
      heading: "A clean report",
      stem: "A manager decided in the morning. The order reached the trader in the afternoon, after the price had run up, and filled at about the arrival price. What does a report against arrival leave out?",
      options: [
        "The move between decision and arrival",
        "The impact of the trader's own fills",
        "The trader's volume inside the benchmark",
        "Nothing: the order cost nothing",
      ],
      answer: 0,
      why: "The arrival price judges the trader. It says nothing about delay before arrival, which belongs to the manager and the process. Measure from the decision price to see it.",
      teaches: heading("Rules", "Four benchmarks"),
    }),
    questionSlide({
      id: "bsd7-capacity",
      heading: "How big can it be?",
      stem: `An idea is worth ${String(EDGE_BPS)} basis points a trade, in a stock with ${percent(CALM)} daily volatility. Counting impact alone, at what share of a day's volume is the edge gone?`,
      options: ["2.25%", "20%", "0.4%", percent(calmGone)],
      answer: 3,
      why: `Impact reaches ${String(EDGE_BPS)} basis points when ${percent(CALM)} × √share = 0.3%. So √share is 0.2, and the share is ${percent(calmGone)}. A calmer stock takes a bigger order.`,
      teaches: heading("Rules", "Capacity"),
    }),
    questionSlide({
      id: "bsd7-owner",
      heading: "Whose cost?",
      stem: `You decide to buy ${count(LATE.decided)} shares at ${price(LATE.decisionPrice)}. The order reaches the market at ${price(LATE.arrivalPrice)} and all of it fills at ${price(LATE.averageFill)}. Ignore commission. Which part is biggest, and whose is it?`,
      options: [
        "Impact: the trader and algorithm",
        "Delay: the manager and the process",
        "Opportunity: too much patience",
        "Delay: the trader and algorithm",
      ],
      answer: 1,
      why: `Delay is ${aud(late.delay.dollars)}, from the decision to the market. Impact is only ${aud(late.impact.dollars)}. Delay belongs to the manager and the process.`,
      teaches: heading("Rules", "Four parts and their owners"),
    }),
  ],
};

export default deck;
