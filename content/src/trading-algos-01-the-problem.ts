import {
  figure,
  hl,
  questionSlide,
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
 * Session 1 of the Trading algorithms course: the problem an algo solves. Principle: a big order
 * moves the price against itself, and waiting has a price too, so every execution algorithm is a
 * position on one trade-off. Rules: parent and child orders, the four costs, the benchmark, and
 * size against volume. Cases: the ACME order sent at once, then worked over the day, then both
 * side by side. Every fact is in `trading-algos/sources-01-03.md`: all of it is common practice
 * or the course's own made-up numbers.
 */

/** One line from finishing fast to finishing slow, and what each end pays. */
const DIAL = `<svg viewBox="0 0 360 100" width="360" role="img" aria-label="A line from finish fast to finish slow. Finishing fast pays impact. Finishing slow takes timing risk. An algorithm sits somewhere on the line.">
<rect class="part" x="2" y="6" width="104" height="34"/><text x="54" y="28" text-anchor="middle">Fast</text>
<line class="line" x1="106" y1="23" x2="254" y2="23"/>
<rect class="part on" x="170" y="13" width="20" height="20"/>
<rect class="part" x="254" y="6" width="104" height="34"/><text x="306" y="28" text-anchor="middle">Slow</text>
<text x="54" y="62" text-anchor="middle">pays impact</text>
<text x="306" y="62" text-anchor="middle">takes risk</text>
<text x="180" y="90" text-anchor="middle">an algorithm sits on this line</text>
</svg>`;

const deck: DeckSource = {
  id: "trading-algos-01-the-problem",
  version: 1,
  title: "The problem an algo solves",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 1 of 14. Why a big order is worked in pieces: it moves the price against itself, and waiting has a price too. Its cases are the course's own.",
      "Welcome to session one of fourteen, on trading algorithms. We start with the problem that every execution algorithm exists to solve: what happens when a big order meets the market. First the principle, then the rules for thinking about it, then three cases in numbers. Five questions close the session.",
    ),

    principle(
      "A big order moves the price",
      `<p>Every share you buy comes from a seller. The cheapest sellers go first, so the next share costs a little more.</p>` +
        `<p>A small order barely notices. A big order ${hl("moves the price against itself")}.</p>` +
        `<p>Its own buying uses up the cheap shares, and the average price it pays gets worse.</p>`,
      "Start with a simple fact about buying. Every share you buy comes from a seller, and the cheapest sellers go first. So the next share costs a little more than the last one. A small order hardly notices. A big order feels it on every lot, because its own buying uses up the cheap shares and pushes the price away from it. The price it ends up paying is worse than the price it saw when it decided to trade. That gap is why a big order is rarely sent to the book in one piece.",
    ),
    principle(
      "Waiting has a price too",
      `<p>Slow down, and the market has time to refill. Your impact on the price falls.</p>` +
        `<p>But while you wait, the price keeps moving, and it may move against you.</p>` +
        figure(DIAL, 1, "One trade-off: finish fast, or finish slow.") +
        `<p>${hl("Every execution algorithm is a position on this trade-off.")}</p>`,
      "So why not simply wait? Because waiting has a price too. If you slow down, the market has time to refill, and your impact on the price falls. But while you wait, the price keeps moving, and it may move against you. Finishing fast pays in impact. Finishing slowly pays in risk. That is the principle: every execution algorithm is a position on this one trade-off. Some lean fast, some lean slow, and the next sessions are about where to stand.",
    ),

    rule(
      "Parent and child orders",
      `<p>The ${hl("parent order")} is what the portfolio manager wants done. Our example: buy 400,000 shares of ACME, a made-up stock at about $50.</p>` +
        `<p>That is about $20 million, and a tenth of a normal day's volume of 4,000,000 shares.</p>` +
        `<p>The algorithm cuts it into ${hl("child orders")}: small pieces, sent to the market one at a time.</p>`,
      "Here is the example we will use all course. A portfolio manager gives the desk a parent order: buy 400,000 shares of ACME. ACME is a made-up stock, trading at about fifty dollars, so the order is worth about twenty million dollars. A normal day trades four million ACME shares, so this order is a tenth of the day. The algorithm's job is to cut that parent into child orders, small pieces that go to the market one at a time.",
    ),
    rule(
      "Two costs of trading",
      `<p><b>Spread</b>: the gap between the best bid, the highest price a buyer will pay, and the best offer, the lowest a seller will take. ACME shows 49.99 and 50.01. Buying at the offer costs one cent above the middle, 50.00.</p>` +
        `<p><b>Impact</b>: the price moves because of your own order.</p>`,
      "Four costs matter, and the first two are paid by trading. The spread is the gap between the best bid, which is the highest price a buyer will pay, and the best offer, the lowest price a seller will take. ACME shows 49.99 and 50.01, so the middle is 50.00, and buying at the offer costs one cent a share above it. The second cost is impact: the price moves because of your own order. Impact is what session two's order book will explain in detail.",
    ),
    rule(
      "Two costs of waiting",
      `<p><b>Timing risk</b>: while you wait, the price may move. It can move for you or against you.</p>` +
        `<p><b>Opportunity cost</b>: the part never filled. Suppose the desk buys only 300,000 shares and ACME climbs 40 cents. The other 100,000 each missed 40 cents: $40,000.</p>`,
      "The other two costs are paid by waiting. Timing risk is the chance that the price moves while you work the order. It can move for you or against you, so it is a risk, not a certain loss. Opportunity cost is the part never filled. Suppose the desk buys only three hundred thousand shares, and ACME climbs forty cents. The hundred thousand shares it never bought each missed forty cents, which is forty thousand dollars the manager did not earn.",
    ),
    rule(
      "The benchmark names the goal",
      `<p>The ${hl("benchmark")} is the price you measure yourself against. It sets the goal.</p>` +
        `<p><b>Arrival price</b>: the price when the order arrived, 50.00. Goal: stay close, so lean early.</p>` +
        `<p><b>VWAP</b>: the day's average price, weighted by shares traded. Goal: match it, so trade through the day.</p>` +
        `<p><b>The close</b>: the official closing price. Goal: match it, so trade near the end.</p>` +
        `<p class="small">Our reading of each goal.</p>`,
      "The benchmark names the goal. It is the price you measure yourself against, and different benchmarks want different behaviour. Against the arrival price, the price when the order arrived, you want to finish close to it, which means leaning early. Against VWAP, the day's average price weighted by shares traded, you want to pay the average price per share that the market paid, which means trading through the day. Against the close, you trade near the end, because many funds are valued at the closing price. Same order, three goals, three different plans. That is our reading of each goal.",
    ),
    rule(
      "Size against the day's volume",
      `<p>A rule of thumb of ours: the bigger the order against the day's volume, the more impact matters, and the more a plan is worth.</p>` +
        table(
          1,
          "Orders in ACME, against 4,000,000 shares a day.",
          ["Order", "Part of the day"],
          [
            ["4,000 shares", "a thousandth"],
            ["40,000 shares", "a hundredth"],
            ["400,000 shares", "a tenth"],
          ],
        ),
      "How hard is the problem? A rule of thumb of ours: look at the order against the day's volume. The bigger it is, the more your own buying shows in the price, and the more a plan is worth. In ACME, an order for four thousand shares is a thousandth of the day. Forty thousand shares is a hundredth. Our parent order, four hundred thousand, is a tenth of the day. That is big enough that sending it carelessly will cost real money.",
    ),

    example(
      "Sent all at once",
      `<p>Suppose all 400,000 ACME shares go out at once, into a deep book that refills as you buy. The cheap shares still run out: each lot of 40,000 costs 2 cents more than the last.</p>` +
        table(
          2,
          "Ten lots of 40,000 shares: the average price of each.",
          ["Lot", "Price"],
          [
            ["1st", "50.02"],
            ["2nd", "50.04"],
            ["…", "…"],
            ["10th", "50.20"],
          ],
        ) +
        `<p>Average paid: 50.11. That is 11 cents over the arrival price: $44,000.</p>`,
      "Now the first case. Suppose all four hundred thousand ACME shares are sent at once, into a deep book that refills as you buy. The cheap shares still run out, so each lot of forty thousand costs two cents more than the one before. In our made-up numbers, the first lot averages 50.02, the second 50.04, and so on up to 50.20 for the tenth. The average price paid is 50.11, eleven cents above the arrival price of 50.00. On four hundred thousand shares, that is forty four thousand dollars: four thousand of spread, and forty thousand of impact.",
    ),
    example(
      "Worked over the day",
      `<p>Suppose the desk buys 40,000 in each tenth of the day, 2 cents over the going price: 1 cent of spread, 1 cent of impact. That is $8,000.</p>` +
        `<p>ACME drifts up 4 cents a tenth, to 50.40, and each slice trades at its tenth's end price. The slices pay 50.06 up to 50.42: average 50.24, $96,000 over arrival. That is $8,000 of cost and $88,000 of drift.</p>`,
      "Now the same order worked over the day, forty thousand shares in each tenth. Each slice is small against the market, so suppose it pays two cents over the going price: one cent of spread and one cent of impact. That is eight thousand dollars in all. Suppose ACME also drifts up four cents a tenth, ending at 50.40, and each slice trades at the price at the end of its tenth. The slices pay 50.06 up to 50.42, an average of 50.24. That is ninety six thousand dollars over arrival: eight thousand of cost, eighty eight thousand of drift.",
    ),
    example(
      "Neither plan wins by itself",
      table(
        3,
        "Cost against the arrival price. The drift is 4 cents a tenth.",
        ["Day", "Over the day", "All at once"],
        [
          ["ACME rises", "$96,000", "$44,000"],
          ["ACME flat", "$8,000", "$44,000"],
          ["ACME falls", "gain $80,000", "$44,000"],
        ],
      ) +
        `<p>All at once costs the same every day. Over the day costs less or more, by a drift nobody knows in advance.</p>`,
      "Put the two plans side by side, on three days. Sending everything at once costs forty four thousand dollars whatever the price does afterwards, because it is all done at the start. Working the order over the day costs ninety six thousand if ACME rises forty cents, only eight thousand if it stays flat, and earns a gain of eighty thousand if it falls forty cents. Impact is a cost you can estimate. Drift is a risk you cannot. Choosing between them is what every execution algorithm does.",
    ),

    questionSlide({
      id: "ta1-two-buyers",
      heading: "Two buyers",
      stem: "Two buyers, each alone against ACME's normal book: one wants 100 shares, the other 400,000. Which pays the higher average price per share?",
      options: [
        "The 400,000-share buyer",
        "The 100-share buyer",
        "Neither: the price is the same",
      ],
      answer: 0,
      why: "The big buyer uses up the cheapest shares and keeps going, so each next lot costs more and the average rises. The 100-share buyer is filled from the best price on offer.",
      say: "Two buyers, each alone against ACME's normal book: one wants 100 shares, the other 400,000. Which pays the higher average price per share? Tap the answer you think is right.",
      teaches: heading("Principle", "A big order moves the price"),
    }),
    questionSlide({
      id: "ta1-never-bought",
      heading: "The shares never bought",
      stem: "The desk gets only 250,000 of its 400,000 shares and stops. ACME then rises 60 cents. The 150,000 shares never bought each missed 60 cents. Which cost is that?",
      options: [
        "The spread",
        "Impact from its own order",
        "Timing risk",
        "Opportunity cost",
      ],
      answer: 3,
      why: "Opportunity cost is the part never filled: here 150,000 shares times 60 cents, $90,000 of gain missed. Timing risk is the chance of a move while you work, before you know which way it goes.",
      say: "The desk gets only 250,000 of its 400,000 shares and stops. ACME then rises 60 cents. The 150,000 shares never bought each missed 60 cents. Which cost is that? Tap the answer you think is right.",
      teaches: heading("Rules", "Two costs of waiting"),
    }),
    questionSlide({
      id: "ta1-average-trader",
      heading: "The average trader",
      stem: "A fund's goal is to pay no more than the average price per share paid in ACME today. Which benchmark is that, and how does it shape the plan?",
      options: [
        "Arrival price: lean toward the start",
        "The close: trade only near the end",
        "VWAP: trade through the day",
      ],
      answer: 2,
      why: "VWAP is the day's average price, weighted by shares traded. To pay about that, the order has to trade through the day, as the market does. The arrival price leans toward the start, and the close toward the end.",
      say: "A fund's goal is to pay no more than the average price per share paid in ACME today. Which benchmark is that, and how does it shape the plan? Tap the answer you think is right.",
      teaches: heading("Rules", "The benchmark names the goal"),
    }),
    questionSlide({
      id: "ta1-half-order",
      heading: "Half the order",
      stem: "A smaller order of 200,000 ACME shares goes out at once, in five lots of 40,000 at 50.02, 50.04, 50.06, 50.08 and 50.10. The arrival price was 50.00. What did it cost against the arrival price?",
      options: ["$6,000", "$12,000", "$22,000", "$44,000"],
      answer: 1,
      why: "The five lots average 50.06: 6 cents a share over arrival, times 200,000 shares, is $12,000. Half the shares cost well under half of $44,000, because the dearest lots are the ones you do not buy.",
      say: "A smaller order of 200,000 ACME shares goes out at once, in five lots of 40,000 at 50.02, 50.04, 50.06, 50.08 and 50.10. The arrival price was 50.00. What did it cost against the arrival price? Tap the answer you think is right.",
      teaches: heading("Cases", "Sent all at once"),
    }),
    questionSlide({
      id: "ta1-which-day",
      heading: "Which day hurts?",
      stem: "A desk must buy 400,000 ACME. It can send the order all at once, or work it over the day. On which day does working it over the day cost more than sending it all at once?",
      options: [
        "ACME falls 40 cents",
        "ACME stays flat",
        "ACME rises 40 cents",
      ],
      answer: 2,
      why: "For a buy, a rising price makes the slices dearer: $96,000 against $44,000 all at once. On a flat day the slices cost only $8,000, and on a falling day they earn a gain.",
      say: "A desk must buy 400,000 ACME. It can send the order all at once, or work it over the day. On which day does working it over the day cost more than sending it all at once? Tap the answer you think is right.",
      teaches: heading("Cases", "Neither plan wins by itself"),
    }),
  ],
};

export default deck;
