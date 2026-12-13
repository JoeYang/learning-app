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
 * Session 13 of the trading algorithms course: measuring execution. Principle: you improve only
 * what you measure, and a benchmark you can influence will flatter you. Rules: slippage against
 * arrival, against VWAP and the close, reversion after you finish, like with like, and the part
 * not filled. Cases: an ACME algo that beats VWAP because it was most of the volume, two brokers
 * compared on orders of different difficulty, and a reversion. No incident: every number is the
 * course's own, and every idea is common practice (`trading-algos/sources-12-14.md`).
 */

const deck: DeckSource = {
  id: "trading-algos-13-measuring",
  version: 1,
  title: "Measuring execution",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 13 of 14. You improve only what you measure, and a benchmark you can influence will flatter you: slippage, VWAP, reversion and fair comparisons, in ACME numbers. Its cases are the course's own.",
      "Welcome to session thirteen of fourteen. A desk runs algos all day, so how does it know which ones are good? This session is about measuring execution: the yardsticks, and how each one can flatter you. Then three cases in numbers, one of them an algo that beats VWAP for the wrong reason. Five questions close the session.",
    ),

    principle(
      "You improve what you measure",
      `<p>An algo hands back one thing: the average price it paid. By itself, that number says nothing.</p>` +
        `<p>You need a reference price, used the same way on every order, and you need the results kept.</p>` +
        `<p>Over many orders, you can see which algo, broker or setting costs less.</p>`,
      "A desk runs algos all day, and each order ends in one number: the average price it got. By itself that number says nothing. Was fifty dollars and three cents good? It depends on where the price was, and where it might have gone. So you pick a reference price, compare in the same way on every order, and keep the results. Over hundreds of orders, patterns appear: which algo costs less, which broker, which settings. Without the measurement you can only guess, and remember the good days.",
    ),
    principle(
      "A benchmark you can move",
      `<p>${hl("A benchmark is the reference price you are scored against.")}</p>` +
        `<p>If your own trading can move it, it moves your way, and the score looks better than the result.</p>` +
        `<p>Principle: score against prices your order cannot move, and compare like with like.</p>`,
      "Here is the catch. A benchmark is the reference price you are scored against. If your own trading can move it, it moves with you, and the score flatters the result. An average of the day's prices includes the trades you made. A closing price can be pushed by a big order into the close. So the principle has two halves. Prefer a benchmark your order cannot move, such as the price when the order arrived. And compare like with like: a big order in a wild market should not be scored against a small one in a calm market.",
    ),

    rule(
      "Slippage against arrival",
      `<p>${hl("Slippage")}: for a buy, the average price paid minus the arrival price, in cents a share. Times the shares, in dollars.</p>` +
        `<p>Suppose ACME, a made-up stock, arrives at 50.00 and the algo pays 50.02 on 400,000 shares: 2 cents, or 8,000 dollars.</p>` +
        `<p>For a sell, it is arrival minus the average price received. The arrival price is fixed before you trade, so you cannot move it.</p>`,
      "The first measure is slippage against arrival. For a buy, take the average price you paid, and subtract the price when the order arrived. For a sell, do it the other way round. Suppose ACME, a made up stock, arrives at fifty dollars, and the algo pays fifty dollars and two cents on four hundred thousand shares. That is two cents a share, or eight thousand dollars. Your order cannot move the arrival price, so it is hard to flatter. But whoever decides when the order reaches the algo picks it, so record the decision time too, as session five measured.",
    ),
    rule(
      "VWAP and the close",
      `<p><b>Against VWAP</b>: the average price of the trades in the period, bigger trades counting more (desks agree which prints count). It suits an order meant to follow the day's flow.</p>` +
        `<p><b>Against the close</b>: it suits an order meant to finish in the closing auction.</p>` +
        `<p>Your own trades are inside both. If you are most of the volume, the VWAP is mostly your own price.</p>`,
      "Two more yardsticks. Against VWAP: the volume weighted average price, the average of the trades in the period, with bigger trades counting more, and desks agree which prints count. It suits an order that is meant to follow the day's flow. Against the close: it suits an order meant to finish in the closing auction. Both have a weakness. Your own trades are inside them. If you are a big share of the volume, the VWAP is partly your own price, and a big order into the close can push the close itself. So read these two with the arrival price beside them, never alone.",
    ),
    rule(
      "Reversion",
      `<p>${hl("Reversion")}: after your last fill, the price drifts back toward where it was.</p>` +
        `<p>The part that comes back was your temporary impact. The part that stays mixes the market's move with your lasting impact: what your trading told others.</p>` +
        `<p>A rule of thumb of ours: fix one delay, such as an hour after the last fill, and use it on every order.</p>`,
      "The third measure is reversion. After your last fill, watch the price. If it drifts back toward where it was, the part that came back was your own temporary impact: you pushed it, and it relaxed. If it stays where you left it, it may be the market's own move, or the lasting part of your impact, what your trading told others. Reversion alone cannot tell those apart. So reversion shows how much of the move was your temporary push. Our guidance: choose one fixed delay, such as an hour after the last fill, and use it for every order.",
    ),
    rule(
      "Like with like",
      `<p>What an order costs depends on how hard it was:</p>` +
        steps([
          "Size, as a share of the day's volume",
          "Volatility: how far the price swings",
          "Urgency: how fast it had to finish",
        ]) +
        `<p>Compare orders in the same bucket. An average across a mix measures the mix.</p>`,
      "The fourth rule: compare like with like. How much an order costs depends on how hard it was. A large order against the day's volume costs more than a small one. A wild, swinging market costs more than a calm one. An urgent order costs more than a patient one. So an average over all your orders mostly tells you what mix you traded. To compare algos, brokers or settings, put orders into buckets of similar size, volatility and urgency, and compare inside each bucket. Case two shows how an average can point the wrong way.",
    ),
    rule(
      "The part not filled",
      `<p>Slippage is measured on the shares that filled.</p>` +
        `<p>An algo can look cheap by trading only when the price is kind, and leaving the rest.</p>` +
        `<p>Suppose it buys 300,000 of 400,000 shares cheaply, and stops as the price rises. The other 100,000 are still wanted, and now cost more.</p>` +
        `<p>Our guidance: report the fill rate beside the slippage.</p>`,
      "The fifth rule: count the part that did not fill. Slippage is measured on the shares that traded. An algo can look cheap by trading only when the price is kind, and leaving the rest undone. Suppose it buys three hundred thousand of the four hundred thousand shares at a low slippage, and stops when the price starts to rise. The other hundred thousand are still wanted, and the price has gone up. That is the opportunity cost from session one. So never report slippage alone. Report it beside the fill rate, the share of the order that actually traded.",
    ),

    example(
      "Beating VWAP",
      env(
        "example",
        "Suppose a thin day: ACME trades 600,000 shares in all. The algo's 400,000 are bought at 50.04, and its buying pushes the price up. The other 200,000 trade later, at 50.10.",
        { number: 1 },
      ) +
        table(
          1,
          "The same order, two yardsticks.",
          ["Against", "Result"],
          [
            ["VWAP, 50.06", "2 cents better"],
            ["Arrival, 50.00", "4 cents worse"],
          ],
        ) +
        `<p class="small">VWAP: two thirds at 50.04 and one third at 50.10 is 50.06. Arrival cost: 400,000 shares, 4 cents, 16,000 dollars.</p>`,
      "Now the cases. Suppose a thin day, when ACME trades only six hundred thousand shares in all. Two thirds are the algo's: four hundred thousand, bought at fifty dollars and four cents on average, and its buying pushes the price up. The other two hundred thousand trade later, at fifty dollars and ten cents. The day's VWAP is fifty dollars and six cents, so the algo paid two cents under it, and the report says it beat VWAP. But its own push lifted the later trades, and the VWAP with them. Against the arrival price, fifty dollars, it paid four cents more: sixteen thousand dollars of cost.",
    ),
    example(
      "Two brokers",
      env(
        "example",
        "Suppose a desk gives each broker 10 orders. Broker A averages 2.6 cents of slippage, Broker B 5.5. A looks better. Split the orders by size:",
        { number: 2 },
      ) +
        table(
          2,
          "Average slippage per order, cents a share; each order counts once. A did 9 small orders and 1 large; B did 1 small and 9 large.",
          ["Orders", "A", "B"],
          [
            ["Small", "2", "1"],
            ["Large", "8", "6"],
            ["All, average", "2.6", "5.5"],
          ],
        ),
      "A second case. Suppose a desk compares two brokers on ten orders each. Broker A averages two point six cents of slippage, and Broker B five point five. A looks better. Now split by size. Small orders: A pays two cents, B pays one. Large orders: A pays eight, B pays six. B is cheaper in both groups. A looks better overall only because nine of A's ten orders were small and easy, while nine of B's were large and hard. The average measured the mix of orders, not the broker.",
    ),
    example(
      "Reversion in ACME",
      env(
        "example",
        "Suppose ACME arrives at 50.00 and the price at the last fill is 50.06. An hour later it is 50.02.",
        { number: 3 },
      ) +
        steps([
          "It rose 6 cents while the order traded",
          "4 cents came back: our own impact",
          "2 cents stayed: the market's move, or our lasting impact",
        ]) +
        `<p class="small">If it still read 50.06 an hour later, nothing came back: reversion shows no temporary push.</p>`,
      "A last case, on reversion. Suppose the arrival price is fifty dollars, and by the last fill the price has risen to fifty dollars and six cents. An hour later it is back at fifty dollars and two cents. Of the six cents it rose, four came back. That part was our own temporary impact. Two cents stayed: that may be the market's own move, or the lasting part of our impact. Had the price still read fifty dollars and six cents an hour later, nothing would have come back, and reversion would show no temporary push. One order proves little. The pattern over many orders is the measure.",
    ),

    questionSlide({
      id: "ta13-arrival-cost",
      heading: "Cost against arrival",
      stem: "An algo buys 400,000 ACME. The arrival price was 50.00 and its average price is 50.03. What is the slippage against arrival?",
      options: [
        "12,000 dollars saved",
        "1,200 dollars of cost",
        "12,000 dollars of cost",
        "120,000 dollars of cost",
      ],
      answer: 2,
      why: "For a buy, slippage is the average price paid minus the arrival price: 3 cents a share. Times 400,000 shares is 12,000 dollars of cost.",
      say: "An algo buys four hundred thousand ACME. The arrival price was fifty dollars and its average price is fifty dollars and three cents. What is the slippage against arrival? Tap the answer you think is right.",
      teaches: heading("Rules", "Slippage against arrival"),
    }),
    questionSlide({
      id: "ta13-beat-vwap",
      heading: "A weak win",
      stem: "An algo traded 60 percent of the day's volume, and says it beat the day's VWAP by 1 cent. Why is that weak evidence?",
      options: [
        "Its trades are most of the VWAP",
        "VWAP only works for sell orders",
        "One cent is too small to matter",
        "VWAP leaves out the biggest trades",
      ],
      answer: 0,
      why: "The VWAP includes the algo's own trades. When it is most of the volume, the VWAP is mostly its own price, so beating it says little. Read it beside the arrival price.",
      say: "An algo traded sixty percent of the day's volume, and says it beat the day's VWAP by one cent. Why is that weak evidence? Tap the answer you think is right.",
      teaches: heading("Rules", "VWAP and the close"),
    }),
    questionSlide({
      id: "ta13-reversion",
      heading: "The price came back",
      stem: "After an algo's last fill, ACME had risen 6 cents. An hour later, 5 of those cents have come back. What does the reversion rule suggest?",
      options: [
        "The rise was news that held",
        "The algo bought too slowly",
        "The fill rate was too low",
        "Most of the rise was its own impact",
      ],
      answer: 3,
      why: "The part of a move that comes back after you finish was your own temporary impact. Five of the six cents came back, so most of the rise was the algo pushing the price.",
      say: "After an algo's last fill, ACME had risen six cents. An hour later, five of those cents have come back. What does the reversion rule suggest? Tap the answer you think is right.",
      teaches: heading("Rules", "Reversion"),
    }),
    questionSlide({
      id: "ta13-two-brokers",
      heading: "Why does A look better?",
      stem: "Broker B is cheaper among small orders and among large orders, yet A has the lower average. Why?",
      options: [
        "B charges fees that A does not",
        "A did mostly the small orders",
        "Averages are always misleading",
        "A's large orders were the cheapest",
      ],
      answer: 1,
      why: "Nine of A's ten orders were small and easy, nine of B's were large and hard. The overall average measured the mix of orders, so compare inside each size bucket.",
      say: "Broker B is cheaper among small orders and among large orders, yet A has the lower average. Why? Tap the answer you think is right.",
      teaches: heading("Cases", "Two brokers"),
    }),
    questionSlide({
      id: "ta13-unfilled",
      heading: "Cheap, but how much?",
      stem: "An algo reports 0.5 cent of slippage. It filled 300,000 of 400,000 shares and stopped as the price rose. What must be reported beside it?",
      options: [
        "The day's highest and lowest prices",
        "The closing price of ACME that day",
        "The fill rate: how much traded",
        "The name of the broker who traded",
      ],
      answer: 2,
      why: "Slippage covers only the shares that filled. The 100,000 left undone are still wanted and now cost more, so the fill rate must be reported beside the slippage.",
      say: "An algo reports half a cent of slippage. It filled three hundred thousand of four hundred thousand shares and stopped as the price rose. What must be reported beside it? Tap the answer you think is right.",
      teaches: heading("Rules", "The part not filled"),
    }),
  ],
};

export default deck;
