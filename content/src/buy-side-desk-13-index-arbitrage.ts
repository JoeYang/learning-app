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
  ARBITRAGE,
  arbitrageFairValue,
  arbitrageMarginCall,
  arbitrageSide,
  arbitrageTrade,
  aud,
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
import { arbitrageBasisChart } from "./buy-side-desk/figures";

/**
 * Session 13 of the buy-side desk course: index arbitrage, seen by the firm that trades it.
 * Principle: not free money, a thin margin on financing and operations. Rules: fair value, which
 * side to trade, the gap to expiry, funding and dividends, the other leg and expiry, margin and
 * capital. Cases: sixty days to expiry, the margin call and the practice desk. Every number shown
 * is computed by `buy-side-desk/book.ts`, and every fact is in `buy-side-desk/sources.md`.
 */

const count = (n: number) => n.toLocaleString("en-US");
/** Index points to one decimal, as "8,012.9". */
const points = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
const percent = (share: number) =>
  `${String(Number((share * 100).toFixed(2)))}%`;
const dollars = (n: number) => aud(Math.round(n));

const c = ARBITRAGE;
const t = arbitrageTrade(c);
const RISE = 0.05;
const call = arbitrageMarginCall(c.index, RISE, c.contracts, c.pointValue);

/** A row whose first cell has a note in small print under its name, to fit a phone. */
const noted = (name: string, note: string, what: string) => [
  `${name}<br><span class="small">${note}</span>`,
  what,
];

// The guide's check question.
const CHECK = { index: 7_500, rate: 0.04, days: 90, dividends: 60 };
const checked = arbitrageFairValue(
  CHECK.index,
  CHECK.rate,
  CHECK.days,
  CHECK.dividends,
);
const noDividends = arbitrageFairValue(CHECK.index, CHECK.rate, CHECK.days, 0);
const addedDividends = noDividends + CHECK.dividends;
const fullYear = arbitrageFairValue(
  CHECK.index,
  CHECK.rate,
  365,
  CHECK.dividends,
);

// The two new questions: the numbers are ours, and the book computes them.
const BAND = {
  index: 6_000,
  rate: 0.05,
  days: 73,
  dividends: 40,
  future: 6_022,
  costs: 3,
};
const bandFair = arbitrageFairValue(
  BAND.index,
  BAND.rate,
  BAND.days,
  BAND.dividends,
);
const bandGap = BAND.future - bandFair;
const bandSide = arbitrageSide(bandGap, BAND.costs);

const SHORT = { index: 7_000, rise: 0.03, contracts: 40 };
const owed = arbitrageMarginCall(
  SHORT.index,
  SHORT.rise,
  SHORT.contracts,
  c.pointValue,
);
const oneContract = arbitrageMarginCall(
  SHORT.index,
  SHORT.rise,
  1,
  c.pointValue,
);

const deck: DeckSource = {
  id: "buy-side-desk-13-index-arbitrage",
  version: 1,
  title: "Index arbitrage: a thin margin",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session thirteen of fifteen. A future against the basket of shares, from the side of the firm that trades it: fair value, what eats the gap, and the cash it can demand.",
      "Welcome to session thirteen of fifteen: index arbitrage, seen from the buy side. The question of this part of the course is what arbitrage looks like from here. First the principle, then the rules, then one case of sixty days to expiry, with its margin call, and a note for a practice desk. Five questions close the session.",
    ),

    principle(
      "Not free money",
      `<p>Arbitrage is a ${hl("thin-margin business")} of financing and operations.</p>` +
        `<p>Its measures:</p>` +
        steps([
          "The basis: the future less the index",
          "The funding rate",
          "The capital it uses",
          "What can break",
        ]),
      "Here is the principle. For the firm that trades it, arbitrage gives no money away. It earns a thin margin, and it is a matter of financing and operations. Four things measure it. First the basis, which here means the future less the index. Next, the rate you fund at. Then how much capital the trade ties up. Last, whatever can break.",
    ),

    rule(
      "Fair value",
      `<p>The price of the other road: buy the shares today and hold them to expiry.</p>` +
        `<p>${hl("fair value = index × (1 + rate × days ÷ 365) − dividends to expiry")}</p>` +
        steps([
          "Start with the index",
          "Add interest on the money",
          "Take off the dividends you would collect",
        ]),
      "First, fair value. There is another road to owning the index at expiry: buy the shares today and hold them. The future should cost the same as that road. So start with the index. Add the interest on the money you tie up. Then take off the dividends the shares pay you on the way. That is the formula: the index, times one plus the rate times days over three hundred and sixty five, minus the dividends to expiry.",
    ),
    rule(
      "Which side to trade",
      table(
        1,
        "Trade only when the gap is bigger than your costs.",
        ["The future is", "You"],
        [
          noted(
            "Above fair value",
            "by more than costs",
            "Sell the future, buy the basket of shares",
          ),
          noted(
            "Below fair value",
            "by more than costs",
            "The reverse, with borrowed shares",
          ),
        ],
      ) + `<p>At expiry the two prices meet, and you keep the gap.</p>`,
      "Which way round. Suppose the future is dearer than fair value, and the gap is wider than your costs. Then you sell the future and buy the basket, which means the shares of the index. At expiry the two prices meet, and the gap is yours. Now suppose the future is cheaper than fair value, again by more than the costs. Then you do the opposite. That needs borrowed shares, because you sell shares you do not hold.",
    ),
    rule(
      "Basis to expiry",
      figure(
        arbitrageBasisChart(c),
        1,
        "Future less index should shrink to zero at expiry. A trade exists only outside the cost band.",
      ) +
        `<p class="small">The line is fair value less the index, drawn straight to zero.</p>`,
      "Here is the basis on its way to expiry. Across the bottom are the days left, sixty at the left edge and zero at the right, so time moves from left to right. The line is fair value less the index, and it narrows to nothing as you move right. The shaded band around it is your costs, and there is no trade inside it. Today, at the left edge, the future is twenty one points over the index, above the band.",
    ),
    rule(
      "Funding and dividends",
      `<p>Fair value turns on the rate <b>you</b> pay. So a bank, a fund and a market maker get different figures.</p>` +
        `<p>${hl("The edge belongs to whoever funds most cheaply.")}</p>` +
        `<p>Dividends are only a forecast until declared. Borrow costs differ too.</p>` +
        `<p>In the ${String(c.days)}-day case, a 5-point error is the whole profit.</p>`,
      "Two things move fair value. The first is your own funding rate. That is why fair value differs between a bank, a fund and a market maker. The edge belongs to whoever funds most cheaply. The second is dividends. Until a company declares a dividend, your number is a forecast. In the case later, an error of five points in that estimate is the whole profit. The cost of borrowing shares differs from firm to firm too.",
    ),
    rule(
      "Borrow, legging and expiry",
      table(
        2,
        "What can break.",
        ["Risk", "Why"],
        [
          noted(
            "Borrow",
            "the reverse trade",
            "A fee to pay, and the shares can be recalled",
          ),
          noted(
            "Legging",
            "200 shares and a future",
            "They cannot all trade at one instant",
          ),
          noted(
            "Expiry",
            "SPI 200, ASX contract specification",
            "Cash settled at a special opening quotation on expiry morning: sell the shares in that auction",
          ),
        ],
      ),
      "Three things can break. Borrow: the reverse trade needs shares to short. You pay a fee, and the lender can recall them. Legging: two hundred shares and a future cannot all be traded at the same instant. Expiry: by the ASX contract specification, the SPI two hundred is settled in cash, at a special opening quotation of the index, on the morning it expires. So to get that same price, you sell the shares in the opening auction.",
    ),
    rule(
      "Margin and capital",
      `<p>${hl("Futures gains and losses are paid in cash every day.")}</p>` +
        `<p>The gains on the shares are only on paper. So a position can be hedged, show no loss, and still run out of cash.</p>` +
        `<p>The trade ties up millions to earn thousands. So measure the <b>return on the capital it uses</b>.</p>`,
      "Last, cash and capital. Gains and losses on futures are paid in cash every day. Gains on the shares are only on paper. So a position can be fully hedged, show no loss, and still have no cash left. And the trade ties up millions to earn thousands. The real measure of it is the return on the capital it uses.",
    ),

    example(
      "Sixty days to expiry",
      `<p class="small">Teaching numbers. Index ${count(c.index)}, your funding rate ${percent(c.rate)}, dividends ${String(c.dividends)} points, future ${count(c.future)}, ${String(c.days)} days.</p>` +
        steps([
          `Interest: ${count(c.index)} × ${String(c.rate)} × ${String(c.days)} ÷ 365 = ${points(t.interest)}`,
          `Fair value: ${count(c.index)} + ${points(t.interest)} − ${String(c.dividends)} = <b>${points(t.fair)}</b>`,
          `The future is <b>${points(t.rich)} points</b> rich`,
          `Less ${String(c.costs)} points of costs: net edge <b>${points(t.net)} points</b>`,
        ]),
      "Now the case, with round teaching numbers. The index is at eight thousand. Your funding rate is four point four per cent. The dividends you expect before expiry are worth forty five index points. The future trades at eight thousand and twenty one, with sixty days to go. Interest for sixty days is fifty seven point nine points. Fair value is eight thousand and twelve point nine. So the future is eight point one points rich. Take three points for all trading costs, in and out, and the net edge is five point one points.",
    ),
    example(
      "What the trade earns",
      table(
        3,
        "Sell the future, buy the basket.",
        ["Measure", "Amount"],
        [
          noted(
            "One contract",
            `A$${String(c.pointValue)} a point`,
            `about ${dollars(t.perContract)}`,
          ),
          noted(
            `${String(c.contracts)} contracts`,
            `a ${dollars(t.basket)} basket`,
            `about ${dollars(t.profit)}`,
          ),
          noted(
            "On the basket",
            `over ${String(c.days)} days`,
            `${t.bps.toFixed(1)} basis points`,
          ),
          noted(
            "A year",
            "above your funding cost",
            `roughly ${String(Math.round(t.yearlyBps))} basis points`,
          ),
        ],
      ) +
        `<p class="small">Net edge ${points(t.net)} points; basket ${String(c.contracts)} × ${count(c.index)} × A$${String(c.pointValue)}. Computed from the unrounded edge.</p>`,
      "What is that worth? At twenty five Australian dollars a point, one contract earns about one hundred and twenty eight dollars. On one hundred contracts you buy a basket of twenty million dollars, and expect to make about twelve thousand, eight hundred and forty two. That is six point four basis points of the basket over sixty days, or roughly thirty nine basis points a year above your funding cost.",
    ),
    example(
      "The A$1.0m margin call",
      `<p>Next week the market rises. ${percent(RISE)} of ${count(c.index)} = ${count(c.index * RISE)} points.</p>` +
        `<p>The ${String(c.contracts)} short futures lose ${count(c.index * RISE)} × A$${String(c.pointValue)} × ${String(c.contracts)} = ${hl(dollars(call))}, to be paid the following morning.</p>` +
        `<p>The basket has gained as much, but only on paper.</p>` +
        `<p>Without cash or credit arranged, the “riskless” trade gets closed at the worst moment.</p>`,
      "Now the margin. Suppose the market rises five per cent next week. That is four hundred points. You are short one hundred futures, so they lose four hundred points, times twenty five dollars, times one hundred: one million Australian dollars, in cash, by the following morning. Your shares are up by the same sum, but that gain is only on paper. So arrange the cash or the credit before you need it. Without it, the so called riskless trade gets closed at the worst moment.",
    ),
    example(
      "On your practice desk",
      `<p>Build a <b>fair value calculator</b>. Four inputs:</p>` +
        steps(["Index", "Rate", "Days", "Dividends"]) +
        `<p>Each day, log the future's gap to fair value.</p>` +
        `<p>Watch it around dividend season and expiry.</p>`,
      "On a practice desk, build a fair value calculator with four inputs: the index, the rate, the days and the dividends. Each day, log how far the future is from fair value. Then watch how that gap behaves around dividend season, and around expiry. This is observation.",
    ),

    questionSlide({
      id: "bsd13-fair-value",
      heading: "Fair value",
      stem: `A made-up case. The index is ${count(CHECK.index)}, the rate ${percent(CHECK.rate)}, expiry is ${String(CHECK.days)} days away, and dividends to expiry are ${String(CHECK.dividends)} points. What is fair value?`,
      options: [
        points(noDividends),
        points(checked),
        points(addedDividends),
        points(fullYear),
      ],
      answer: 1,
      why: `${count(CHECK.index)} + ${count(CHECK.index)} × ${String(CHECK.rate)} × ${String(CHECK.days)} ÷ 365 − ${String(CHECK.dividends)} = ${points(checked)}.`,
      teaches: heading("Rules", "Fair value"),
    }),
    questionSlide({
      id: "bsd13-two-views",
      heading: "Two firms, two values",
      stem: "Two firms work out fair value for the same future and get different answers. How can both be right?",
      options: [
        "Fair value is one market figure, so one firm has slipped",
        "Each uses its own funding rate, borrow cost and dividend forecast",
        "The firm trading more contracts gets a higher fair value",
        "Each may pick either the future or the index as fair value",
      ],
      answer: 1,
      why: "Fair value depends on the rate you pay and the dividends you expect, and going short has its own borrow fee. These differ from firm to firm.",
      teaches: heading("Rules", "Funding and dividends"),
    }),
    questionSlide({
      id: "bsd13-forced-sale",
      heading: "Hedged, and forced to sell",
      stem: "An arbitrage position is perfectly hedged. How can it still force the firm to sell?",
      options: [
        "The hedge stops working when the market moves far",
        "The future and the index never meet at expiry",
        "Futures losses are due in cash daily; the share gains are only on paper",
        "Share gains are paid out in cash daily, and tax takes them",
      ],
      answer: 2,
      why: "The loss on the futures must be paid at once, while the matching gain on the shares has not been received. With no cash or credit, the position has to be cut.",
      teaches: heading("Rules", "Margin and capital"),
    }),
    questionSlide({
      id: "bsd13-band",
      heading: "Trade or not?",
      stem: `A made-up case. Index ${count(BAND.index)}, your rate ${percent(BAND.rate)}, ${String(BAND.days)} days, dividends ${String(BAND.dividends)} points. The future is at ${count(BAND.future)} and all costs are ${String(BAND.costs)} points. What do you do?`,
      options: [
        "Sell the future and buy the basket",
        "Buy the future and short the basket",
        "Sell the future and short the basket",
        "Nothing: the gap is inside the costs",
      ],
      answer: 3,
      why: `Fair value is ${count(BAND.index)} + ${String(BAND.index * BAND.rate * (BAND.days / 365))} − ${String(BAND.dividends)} = ${count(bandFair)}. The future is ${String(bandGap)} points above, less than the ${String(BAND.costs)} of costs: ${bandSide}.`,
      teaches: heading("Rules", "Which side to trade"),
    }),
    questionSlide({
      id: "bsd13-margin",
      heading: "The cash call",
      stem: `A made-up case. You are short ${String(SHORT.contracts)} futures at A$${String(c.pointValue)} a point against a basket of shares. The index is ${count(SHORT.index)} and rises ${percent(SHORT.rise)}. What cash must you pay on the futures?`,
      options: [
        "Nothing: the basket's gain covers it",
        dollars(oneContract),
        dollars(owed),
        dollars(owed * 10),
      ],
      answer: 2,
      why: `${percent(SHORT.rise)} of ${count(SHORT.index)} is ${String(SHORT.index * SHORT.rise)} points. Times A$${String(c.pointValue)}, times ${String(SHORT.contracts)}: ${dollars(owed)}. The basket's gain is only on paper.`,
      teaches: heading("Cases", "The A$1.0m margin call"),
    }),
  ],
};

export default deck;
