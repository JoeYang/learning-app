import {
  env,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
  rule,
} from "./trading-algos/common";

/**
 * Session 5 of the trading algorithms course: implementation shortfall, and urgency as a dial.
 * Principle: measure against the price when you decided; trading fast pays impact, trading slowly
 * takes risk. Rules: what the shortfall adds up, front-load when risk wins, slow down when the
 * order is big, the cheapest plan for the risk, and the benchmark that fits the reason. Cases: the
 * ACME order at two urgencies, the shares not bought, and an idea that fades by noon. Every fact is
 * in `trading-algos/sources-04-06.md`.
 */

const deck: DeckSource = {
  id: "trading-algos-05-shortfall",
  version: 1,
  title: "Implementation shortfall: how urgent is it?",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 5 of 14. Measure an order against the price when you decided, and treat urgency as a dial: trade fast and pay impact, trade slowly and carry risk. Incident facts are from the sources named.",
      "Welcome to session five of fourteen, on implementation shortfall. We ask how urgent an order is. First the principle: measure from the moment you decided, and treat urgency as a dial. Then the rules for setting the dial, and three cases with ACME. Five questions close the session.",
    ),

    principle(
      "Measure from the decision",
      `<p>The manager decides to buy ACME, a made-up stock, at 50.00. Everything you pay above that is the cost of getting it done.</p>` +
        `<p>${hl("Implementation shortfall")}: “the difference between the price that an investor decides to trade and the average execution price that is actually achieved”.</p>` +
        `<p class="small">Definition: Cesari, Marzo and Zagaglia (2012). Perold (1988) introduced the measure, and set the real trade against one “on paper”.</p>`,
      "Start with a question: what did this trade cost? The manager decided to buy ACME, a made-up stock, at fifty dollars. Everything you pay above that price is the cost of getting the order done. This is implementation shortfall: the difference between the price at which an investor decides to trade, and the average price actually achieved. Perold's paper of nineteen eighty-eight introduced the measure, and set the real trade against a trade on paper. Measure from the decision, because that is when the manager's idea had its value.",
    ),
    principle(
      "Urgency is the dial",
      `<p>Trade fast, and you pay ${hl("impact")}: your own buying pushes the price up. Trade slowly, and you carry ${hl("timing risk")}: the price may run away while you wait.</p>` +
        env(
          "note",
          "Almgren and Chriss (December 2000) set “trade everything now at a known, but high cost” against “equal sized packets over a fixed time at relatively lower cost”.",
        ) +
        `<p>Our principle: urgency is a dial. Set it from the reason for the trade.</p>`,
      "Now the second half of the principle. Every way of trading pays one of two prices. Trade fast, and you pay impact: your own buying pushes the price up. Trade slowly, and you carry timing risk: the price may run away while you wait. Almgren and Chriss, in their paper of December two thousand, set trading everything now at a known but high cost against equal sized packets over a fixed time at a lower cost, which comes at the expense of greater uncertainty. So urgency is a dial. Our principle: set it from the reason for the trade.",
    ),

    rule(
      "What the shortfall adds up",
      `<p>Leaving fees aside, two parts, both against the decision price.</p>` +
        `<p><b>Shares bought</b>: the gap between your average price and 50.00, times the shares.</p>` +
        `<p><b>Shares not bought</b>: the gap between the price at the end and 50.00, times the shares you missed. If the price ran away, it is a cost.</p>` +
        `<p class="small">Suppose 50,000 bought at an average of 50.06: shortfall 3,000 dollars.</p>`,
      "Here is how the shortfall adds up. Leaving fees aside, there are two parts, both measured against the decision price. First, the shares you bought: take the gap between your average price and fifty dollars, and multiply by the number of shares. Second, the shares you did not buy: the gap between the price at the end and fifty dollars, times the shares you missed. If the price ran away, that is a cost. Suppose fifty thousand shares are bought at an average of fifty dollars and six cents. The shortfall on them is three thousand dollars.",
    ),
    rule(
      "Front-load when risk wins",
      `<p>${hl("Front-load")}: do more of the order early. Our guidance: do it when waiting costs more than impact.</p>` +
        steps([
          "The idea is short-lived",
          "News is due, and you want the shares before it",
          "The order is small against volume, so impact is cheap",
        ]) +
        `<p class="small">Suppose 40,000 ACME shares: one percent of a normal day.</p>`,
      "When should you speed up? Front-loading means doing more of the order early. Our guidance is to do it when waiting costs more than impact. Three signs. The idea is short-lived, so each hour of delay gives away some of its value. News is due, and you want the shares before it lands. Or the order is small against the day's volume, so impact is cheap. Suppose forty thousand ACME shares, one percent of a normal day. Taking them early pushes the price very little, so there is little to gain by waiting.",
    ),
    rule(
      "Slow down when the order is big",
      `<p>Our guidance: slow down when the order is large against the day's volume, and you have no view on the price.</p>` +
        `<p>Ours is 400,000 of 4,000,000: ten percent. Suppose 1,000,000 shares trade in the first hour, ours included. Finishing in it would make us 40 percent of the volume, and the price would pay.</p>` +
        `<p>With no view, waiting costs no edge.</p>`,
      "Our guidance: slow down when the order is large against the day's volume, and you have no view on the price. Ours is four hundred thousand of four million: ten percent. Suppose one million shares trade in the first hour, ours included. Finishing in that hour would make us forty percent of the volume, and the price would pay for it. With no view on the price, waiting costs no edge. Almgren and Chriss make a related point about the stock, not the order: all else equal, a trader will choose to execute a block of an illiquid security less rapidly than a liquid security.",
    ),
    rule(
      "The cheapest plan for the risk",
      `<p>Plans run from “trade everything now” to a slow, even pace.</p>` +
        `<p>Almgren and Chriss build the ${hl("efficient frontier")}: for each level of risk, the plan with the lowest expected cost.</p>` +
        `<p>How much risk is “partly subjective and a function of the trader’s tolerance for risk”.</p>` +
        `<p>Our reading: the manager picks the risk; the desk picks the cheapest plan for it.</p>`,
      "Between trading everything now and a slow even pace lie many plans. Almgren and Chriss build what they call the efficient frontier: for each level of risk, the plan with the lowest expected cost. No other plan is both cheaper and safer than a plan on it. Then comes the choice. How much risk to accept is, in their words, partly subjective and a function of the trader's tolerance for risk. Our reading: the manager picks the risk, and the desk picks the cheapest plan for it. No formula is needed to use the idea.",
    ),
    rule(
      "Match the benchmark to the reason",
      `<p>A benchmark is the price you are judged against. Our guidance: match it to the reason, or you reward the wrong plan.</p>` +
        table(
          1,
          "The reason picks the benchmark.",
          ["The reason", "The benchmark"],
          [
            ["A view that fades fast", "Decision price"],
            ["A rebalance, no view", "The day's VWAP"],
            ["A fund valued at the close", "The closing price"],
          ],
        ) +
        `<p class="small">VWAP: the day's average price, weighted by volume.</p>`,
      "Last rule: match the benchmark to the reason for the trade. A benchmark is the price you are judged against. Our guidance: match it to the reason, or you reward the wrong plan. A view that fades fast points to the decision price, which is shortfall. A rebalance with no view on the price can be judged against the day's VWAP, the average price weighted by volume. A fund that is valued at the close can be judged against the closing price. Ask first why the manager is trading. The benchmark, and then the urgency, follow from the answer.",
    ),

    example(
      "Fast and slow, in numbers",
      table(
        2,
        "ACME shortfall, 400,000 shares.",
        ["Price by the close", "Fast", "Slow"],
        [
          ["No drift", "$48,000", "$12,000"],
          ["Up 40 cents", "$60,000", "$92,000"],
          ["Down 40 cents", "$36,000", "gain $68,000"],
        ],
      ) +
        `<p class="small">Suppose fast: done in the first hour, so it carries about 3 cents of the drift; impact 12 cents. Slow: spread over the day, impact 3 cents; a steady drift costs it half its size.</p>`,
      "Here is the ACME order at two urgencies. Suppose a fast plan finishes in the first hour, with twelve cents of impact. It carries about three cents of any drift, so it costs forty-eight thousand dollars if the price is flat, sixty thousand if it rises, thirty-six thousand if it falls. A slow plan spreads the order over the day, and pays only three cents of impact: twelve thousand if flat. But it carries about half of any drift: ninety-two thousand if the price rises forty cents, and a gain of sixty-eight thousand if it falls. Fast is dear and steady. Slow is cheap and uncertain.",
    ),
    example(
      "The shares not bought",
      `<p>Suppose the slow plan has a price limit of 50.25. The price climbs to 50.40, and the algorithm stops.</p>` +
        steps([
          "300,000 bought at an average of 50.04: 12,000 dollars",
          "100,000 not bought, price at the end 50.40: 40,000 dollars",
          "Shortfall: 52,000 dollars",
        ]) +
        `<p class="small">Per share bought, it looks cheap. The unbought shares carry most of the cost.</p>`,
      "Now the part of the order that never trades. Suppose the slow plan has a price limit of fifty dollars and twenty-five cents. The price climbs to fifty dollars and forty cents, and the algorithm stops. It bought three hundred thousand shares at an average of fifty dollars and four cents: twelve thousand dollars of shortfall. The other hundred thousand were not bought, and the price at the end is forty cents above the decision: forty thousand dollars. The total is fifty-two thousand dollars. Per share bought, the execution looks cheap. The unbought shares carry most of the cost.",
    ),
    example(
      "An idea that fades by noon",
      `<p>Suppose ACME rises evenly from 50.00 to 50.40 by noon, then stays. The manager's idea is spent by noon.</p>` +
        `<p><b>VWAP to the close</b>, buying evenly through the morning: 160,000 by noon at 50.23, the other 240,000 at 50.43. Average 50.35: shortfall 140,000 dollars.</p>` +
        `<p><b>High urgency, one hour</b>: average 50.20: shortfall 80,000 dollars.</p>` +
        `<p>The algorithm did its job. The benchmark did not fit the reason.</p>`,
      "Last, a manager whose idea fades by noon. Suppose ACME rises evenly from fifty dollars to fifty dollars and forty cents by noon, then stays there. The manager gives the order to a VWAP algorithm, which finishes at the close. Suppose it buys evenly through the morning: by noon it has bought a hundred sixty thousand shares at fifty twenty-three, and the other two hundred forty thousand at fifty forty-three. The average is fifty thirty-five: a shortfall of one hundred forty thousand dollars. A high urgency plan, done in an hour, averages fifty twenty: eighty thousand. The algorithm did its job. The benchmark did not fit the reason.",
    ),

    questionSlide({
      id: "ta5-paid-vs-decided",
      heading: "Paid against decided",
      stem: "The manager decided to buy ACME at 50.00. We bought 80,000 shares at an average of 50.05. What is the shortfall on those shares?",
      options: ["$400", "$800", "$4,000", "$40,000"],
      answer: 2,
      why: "The gap between the average price and the decision price is 5 cents. Five cents times 80,000 shares is 4,000 dollars.",
      say: "The manager decided to buy ACME at fifty dollars. We bought eighty thousand shares at an average of fifty dollars and five cents. What is the shortfall on those shares? Tap the answer you think is right.",
      teaches: heading("Rules", "What the shortfall adds up"),
    }),
    questionSlide({
      id: "ta5-speed-up",
      heading: "News at two",
      stem: "A manager expects ACME to jump on news at 2 p.m., and wants shares before it. The order is 40,000 shares, one percent of the day. Which urgency fits?",
      options: [
        "Low: spread it over the day",
        "High: finish before 2 p.m.",
        "Low: trade only after the news",
        "None: wait until the news is out",
      ],
      answer: 1,
      why: "News is due and the order is small against volume, so impact is cheap and waiting is dear. Front-load: do the order early.",
      say: "A manager expects ACME to jump on news at two in the afternoon, and wants shares before it. The order is forty thousand shares, one percent of the day. Which urgency fits? Tap the answer you think is right.",
      teaches: heading("Rules", "Front-load when risk wins"),
    }),
    questionSlide({
      id: "ta5-slow-down",
      heading: "A big rebalance",
      stem: "A fund must buy 1,200,000 ACME shares, 30 percent of a normal day, to rebalance. It has no view on the price. Which urgency fits?",
      options: [
        "Low: spread it out",
        "High: finish in the first hour",
        "High: finish before lunch",
      ],
      answer: 0,
      why: "The order is large against volume and there is no view, so waiting costs no edge. Giving up speed cuts impact.",
      say: "A fund must buy one million two hundred thousand ACME shares, thirty percent of a normal day, to rebalance. It has no view on the price. Which urgency fits? Tap the answer you think is right.",
      teaches: heading("Rules", "Slow down when the order is big"),
    }),
    questionSlide({
      id: "ta5-fades-by-noon",
      heading: "Done by the close",
      stem: "The manager's idea fades by noon, but a VWAP algorithm spreads the order to the close. What is wrong with the setup?",
      options: [
        "The algorithm trades too fast",
        "Nothing: it tracks VWAP well",
        "The benchmark does not fit",
        "Its price limit is too wide",
      ],
      answer: 2,
      why: "VWAP spreads buying past the life of the idea: shortfall of 140,000 dollars against 80,000 for a one-hour plan. The algorithm did its job; the benchmark did not fit the reason.",
      say: "The manager's idea fades by noon, but a VWAP algorithm spreads the order to the close. What is wrong with the setup? Tap the answer you think is right.",
      teaches: heading("Cases", "An idea that fades by noon"),
    }),
    questionSlide({
      id: "ta5-dial",
      heading: "Turning it up",
      stem: "A desk doubles the speed of the ACME order, to carry less price risk. Which cost goes up?",
      options: [
        "Timing risk: the price drifts",
        "Impact: we push the price",
        "The part never filled, left behind",
        "Nothing: speed costs us nothing",
      ],
      answer: 1,
      why: "Trading fast pays impact, as our own buying pushes the price up. Trading slowly takes timing risk. Urgency is the dial between them.",
      say: "A desk doubles the speed of the ACME order, to carry less price risk. Which cost goes up? Tap the answer you think is right.",
      teaches: heading("Principle", "Urgency is the dial"),
    }),
  ],
};

export default deck;
