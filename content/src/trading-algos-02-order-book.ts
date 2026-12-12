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
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
  rule,
} from "./trading-algos/common";

/**
 * Session 2 of the Trading algorithms course: the order book. Principle: orders wait somewhere,
 * so a price is not a number but a queue. Rules: limit and market orders, how to read the book,
 * price-time priority, passive and aggressive, and the tick. Cases: a market order that walks the
 * book, two orders at one price, and the same spread over a thinner book. Every fact is in
 * `trading-algos/sources-01-03.md`: all of it is common practice or the course's own numbers.
 */

/** ACME's book: the price, and the shares waiting at it, bars to scale. Offers above, bids below. */
const OFFERS: readonly (readonly [string, number])[] = [
  ["50.04", 4000],
  ["50.03", 3000],
  ["50.02", 2000],
  ["50.01", 2000],
];
const BIDS: readonly (readonly [string, number])[] = [
  ["49.99", 2000],
  ["49.98", 2000],
  ["49.97", 3000],
  ["49.96", 4000],
];

function row(
  price: string,
  shares: number,
  y: number,
  on: boolean,
  note: string,
): string {
  const width = Math.round((shares / 4000) * 150);
  return (
    `<text x="56" y="${String(y + 14)}" text-anchor="end">${price}</text>` +
    `<rect class="part${on ? " on" : ""}" x="66" y="${String(y)}" width="${String(width)}" height="18"/>` +
    `<text x="${String(66 + width + 8)}" y="${String(y + 14)}">${shares.toLocaleString("en-US")}</text>` +
    (note === ""
      ? ""
      : `<text x="358" y="${String(y + 14)}" text-anchor="end">${note}</text>`)
  );
}

const BOOK = `<svg viewBox="0 0 360 220" width="360" role="img" aria-label="ACME's order book. Offers, from the top: 4,000 shares at 50.04, 3,000 at 50.03, 2,000 at 50.02, and 2,000 at 50.01, the best offer. Then the spread of 2 cents. Bids, from the top: 2,000 shares at 49.99, the best bid, 2,000 at 49.98, 3,000 at 49.97 and 4,000 at 49.96.">
${OFFERS.map(([price, shares], i) => row(price, shares, 4 + i * 24, false, i === 0 ? "sellers" : i === 3 ? "best offer" : "")).join("\n")}
<line class="soft" x1="2" y1="101" x2="358" y2="101"/>
<text x="180" y="118" text-anchor="middle">spread: 2 cents</text>
${BIDS.map(([price, shares], i) => row(price, shares, 124 + i * 24, true, i === 0 ? "best bid" : i === 3 ? "buyers" : "")).join("\n")}
</svg>`;

const deck: DeckSource = {
  id: "trading-algos-02-order-book",
  version: 1,
  title: "The order book",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 2 of 14. A price is not a number but a queue: limit and market orders, who trades first, and what taking from the book costs. Its cases are the course's own.",
      "Welcome to session two of fourteen, on the order book. Every algorithm in this course ends by placing orders in one. This session covers how the book is built, the two kinds of order, the rule that decides who trades first, and what it costs to take from it. First the principle, then five rules, then three cases. Five questions close the session.",
    ),

    principle(
      "Orders wait somewhere",
      `<p>A buyer rarely arrives at the moment a seller does. So an exchange keeps every order that has not yet traded, on a list.</p>` +
        `<p>That list is the ${hl("order book")}.</p>` +
        `<p>A trade happens when a new order meets a waiting order on the other side.</p>`,
      "Start with why a book exists at all. A buyer rarely turns up at the very moment a seller does. So the exchange keeps every order that has not yet traded, and holds them on a list. That list is the order book. Buyers wait on one side and sellers on the other. A trade happens when a new order meets a waiting order from the opposite side. Everything an execution algorithm does, in the end, is send orders into this book or take orders out of it.",
    ),
    principle(
      "A price is a queue",
      `<p>Many orders can wait at the same price.</p>` +
        `<p>So a best offer of 50.01 is not one seller. It is a line of sellers, and the line has a length.</p>` +
        `<p>${hl("A price is not a number but a queue.")} What you get depends on how much you want, and where you stand in the line.</p>`,
      "Here is the consequence. Many orders can wait at the same price. So when the screen shows a best offer of 50.01, that is not one seller. It is a line of sellers, and the line has a length. If you want more shares than the line holds, the rest come from the next line, at a worse price. And if you join a line rather than take from it, your place in it matters. That is the principle: a price is not a number but a queue.",
    ),

    rule(
      "Limit and market orders",
      `<p>A ${hl("limit order")} names a price: buy at 49.98 or lower. If no one sells that low, it waits in the book.</p>` +
        `<p>A ${hl("market order")} names no price: buy now, from whatever is waiting.</p>` +
        `<p>The limit order controls the price. The market order controls the timing.</p>`,
      "There are two basic orders. A limit order names a price. A buy limit at 49.98 says: buy at 49.98 or lower. If nobody is selling that low, the order waits in the book until someone does. A market order names no price. It says: buy now, from whatever is waiting. It trades at once, at the prices the book offers. So a limit order controls the price but not whether it trades, and a market order controls whether it trades but not the price.",
    ),
    rule(
      "Reading the book",
      `<p>ACME's book (ACME is our made-up stock). Bids are buyers, offers are sellers.</p>` +
        figure(BOOK, 1, "Shares waiting at each price. Bars to scale.") +
        `<p><b>Spread</b>: best offer minus best bid. <b>Depth</b>: the shares waiting at each price. <b>Tick</b>: the smallest step in an order's price.</p>`,
      "Here is the book of ACME, our made-up stock. Offers, the sellers, are on top, and bids, the buyers, below. The best offer is 50.01, with 2,000 shares waiting. The best bid is 49.99, also with 2,000. The spread is the gap between them: two cents. Depth is how many shares wait at each price, and in this book it grows as you move away from the best prices. The tick is the smallest step an order's price may take, and for ACME it is one cent.",
    ),
    rule(
      "Price-time priority",
      `<p>Two rules decide who trades first.</p>` +
        steps([
          "Better price first: the highest bid, the lowest offer.",
          "Same price: the earliest order first.",
        ]) +
        `<p>On most markets, this is ${hl("price-time priority")}. Every price is a queue, and the front trades first.</p>`,
      "Who trades first? Two rules decide. First, the better price goes first: the highest bid, or the lowest offer. Second, at the same price, the order that arrived earlier goes first. On most markets this is called price-time priority. So every price is a queue, and the front of the queue trades first. A buyer who bids one cent more jumps ahead of everyone waiting at the lower price. A buyer who bids the same price goes to the back.",
    ),
    rule(
      "Passive and aggressive",
      `<p>${hl("Passive")}: join a queue and wait to be hit. A buy limit at 49.99 does this.</p>` +
        `<p>${hl("Aggressive")}: take from a queue now. A market buy does, and so does a buy limit at 50.01, which meets the offer.</p>` +
        `<p>Passive may earn the spread and may never trade. Aggressive trades now and pays the spread.</p>`,
      "Orders are also described by what they do to the book. A passive order joins a queue and waits for someone to trade with it. A buy limit at 49.99, where the best bid already is, does that. An aggressive order takes from a queue now. A market buy does, and so does a buy limit at 50.01, because it meets the best offer and trades at once. Passive may earn the spread, but it may never trade. Aggressive trades now, and pays the spread. Session six returns to that choice.",
    ),
    rule(
      "The tick sets the queue",
      `<p>Orders are priced in whole ticks. ACME's tick is one cent: no order can be priced at 50.015.</p>` +
        `<p>ACME's spread is two ticks, so 50.00 sits between the best bid and offer. A spread of one tick leaves no such price.</p>` +
        `<p>Then queues at the best price tend to be long, and arrival time decides much of who trades.</p>`,
      "The tick matters more than it looks. Orders are priced in whole ticks, so for ACME no order can be priced at 50.015. ACME's spread is two ticks, so there is one price, 50.00, between the best bid and the best offer, and a new order can step into it and go to the front. A stock whose spread is one tick has no such price. Nobody can bid better without crossing, so orders tend to pile up at the best price, the queue gets long, and arrival time decides much of who trades.",
    ),

    example(
      "A market order walks the book",
      `<p>Suppose a market order buys 5,000 ACME shares. It takes the first line, then the next, then the next.</p>` +
        table(
          1,
          "A market buy of 5,000 shares, from Figure 1's book.",
          ["Price", "Shares", "Cost"],
          [
            ["50.01", "2,000", "$100,020"],
            ["50.02", "2,000", "$100,040"],
            ["50.03", "1,000", "$50,030"],
          ],
        ) +
        `<p>Total $250,090. Average paid: 50.018, 1.8 cents above the middle.</p>`,
      "Now the first case. Suppose a market order buys 5,000 ACME shares from the book you saw. It takes all 2,000 shares at 50.01, then all 2,000 at 50.02, then the last 1,000 from the line at 50.03. The money is 100,020, plus 100,040, plus 50,030, which is 250,090 dollars. Divide by 5,000 shares and the average price is 50.018: less than a cent worse than the best offer of 50.01, and 1.8 cents above the middle price of 50.00. The order walked three levels.",
    ),
    example(
      "Two orders, one price",
      `<p>Suppose the bid at 49.99 holds two orders of 1,000 shares: the other buyer's, then yours. A seller sells 1,500 shares at 49.99.</p>` +
        `<p>The other buyer fills all 1,000. You get 500, and 500 still wait.</p>` +
        `<p>ACME then rises 5 cents: they gain $50, you gain $25, and your 500 unfilled shares miss $25. To be first, you needed to bid 50.00.</p>`,
      "Now the queue. Suppose the bid at 49.99 holds two orders of a thousand shares each: another buyer's, and then yours, a moment later. A seller sells 1,500 shares into that bid. Price-time priority says the other buyer fills first, all thousand shares. You get the other 500, and 500 of yours still wait. If ACME then rises five cents, they gain fifty dollars and you gain twenty five, while your unfilled 500 shares miss another twenty five. To have been first, you needed to bid 50.00, one cent more.",
    ),
    example(
      "The same spread, a thinner book",
      `<p>Suppose a quiet moment. ACME still shows 2 cents between the bid and the offer, but the offers are thin.</p>` +
        table(
          2,
          "The same 5,000-share market buy, on a thin book.",
          ["Price", "Shares", "Cost"],
          [
            ["50.01", "500", "$25,005"],
            ["50.05", "1,500", "$75,075"],
            ["50.10", "3,000", "$150,300"],
          ],
        ) +
        `<p>Average paid: 50.076, about $290 more than before. The spread prices the first shares. Depth prices the rest.</p>`,
      "Last case. Suppose a quiet moment. ACME still shows two cents between the best bid and the best offer, but the offers are thin: 500 shares at 50.01, 1,500 at 50.05, and 3,000 at 50.10. The same 5,000 share market buy now costs 250,380 dollars, an average of 50.076, about 290 dollars more than before. The spread looks the same in both books. It prices only the first shares. How much the order moves the price depends on the depth behind it.",
    ),

    questionSlide({
      id: "ta2-resting-limit",
      heading: "A limit below the bid",
      stem: "ACME shows a bid of 49.99 and an offer of 50.01. You send a limit order to buy 1,000 at 49.98. What happens at once?",
      options: [
        "It trades at 50.01, the best offer",
        "It trades at 49.98, its own price",
        "It waits in the book",
        "It is turned away: the price is too low",
      ],
      answer: 2,
      why: "No one is selling at 49.98 or lower, so nothing trades. A limit order that cannot trade rests in the book, behind the bids at 49.99, until a seller comes down to its price.",
      say: "ACME shows a bid of 49.99 and an offer of 50.01. You send a limit order to buy 1,000 at 49.98. What happens at once? Tap the answer you think is right.",
      teaches: heading("Rules", "Limit and market orders"),
    }),
    questionSlide({
      id: "ta2-four-thousand",
      heading: "Four thousand shares",
      stem: "ACME's offers are 2,000 shares at 50.01, 2,000 at 50.02, then 3,000 at 50.03. A market order buys 4,000 shares. What average price does it pay?",
      options: ["50.01", "50.015", "50.02", "50.03"],
      answer: 1,
      why: "It takes 2,000 at 50.01 and 2,000 at 50.02: $100,020 plus $100,040 is $200,060. Divided by 4,000 shares, the average is 50.015, not the last price it reached.",
      say: "ACME's offers are 2,000 shares at 50.01, 2,000 at 50.02, then 3,000 at 50.03. A market order buys 4,000 shares. What average price does it pay? Tap the answer you think is right.",
      teaches: heading("Cases", "A market order walks the book"),
    }),
    questionSlide({
      id: "ta2-behind-the-front",
      heading: "Behind the front",
      stem: "On a market with price-time priority, two buy limits rest at the same price: another buyer's for 3,000 shares first, then yours for 2,000. A seller sells 3,500 shares at that price. How many shares do you get?",
      options: ["500", "1,400", "1,750", "2,000"],
      answer: 0,
      why: "The earlier order is filled first, in full: 3,000 shares. Only 500 are left for you. Sharing the 3,500 in proportion would give 1,400, but that is not how price-time priority works.",
      say: "On a market with price-time priority, two buy limits rest at the same price: another buyer's for 3,000 shares first, then yours for 2,000. A seller sells 3,500 shares at that price. How many shares do you get? Tap the answer you think is right.",
      teaches: heading("Rules", "Price-time priority"),
    }),
    questionSlide({
      id: "ta2-aggressive",
      heading: "Which order is aggressive?",
      stem: "ACME shows a bid of 49.99 and an offer of 50.01. Which of these limit orders is aggressive?",
      options: [
        "Buy at 49.99",
        "Sell at 50.02",
        "Buy at 50.01",
        "Sell at 50.01",
      ],
      answer: 2,
      why: "A buy at 50.01 meets the best offer and trades at once: it takes. The other three join a queue and wait. A sell at 50.01 joins the offers, and a buy at 49.99 joins the bids.",
      say: "ACME shows a bid of 49.99 and an offer of 50.01. Which of these limit orders is aggressive? Tap the answer you think is right.",
      teaches: heading("Rules", "Passive and aggressive"),
    }),
    questionSlide({
      id: "ta2-equal-spreads",
      heading: "Equal spreads",
      stem: "Two moments in ACME both show a spread of 2 cents. At one, thousands of shares wait at each price. At the other, only hundreds. You must buy 5,000 shares at market. Which is right?",
      options: [
        "Both cost about the same",
        "The thin moment costs more",
        "The deep moment costs more",
      ],
      answer: 1,
      why: "The spread prices only the first shares. A market buy of 5,000 shares has to walk further up a thin book, so its average price is higher, as in the 50.076 against 50.018 of the case.",
      say: "Two moments in ACME both show a spread of 2 cents. At one, thousands of shares wait at each price. At the other, only hundreds. You must buy 5,000 shares at market. Which is right? Tap the answer you think is right.",
      teaches: heading("Cases", "The same spread, a thinner book"),
    }),
  ],
};

export default deck;
