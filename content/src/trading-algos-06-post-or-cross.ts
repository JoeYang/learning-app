import {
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
 * Session 6 of the trading algorithms course: placing a child order, post or cross. Principle:
 * posting keeps the spread but may never fill, and the fill you get is often the one you did not
 * want. Rules: post, peg or take; when to cross; pegs; icebergs; cancel and replace. Cases: a fill
 * just before a drop, ten orders posted or crossed, and a peg in a thin book. Every fact is in
 * `trading-algos/sources-04-06.md`.
 */

const deck: DeckSource = {
  id: "trading-algos-06-post-or-cross",
  version: 1,
  title: "Placing the child order: post or cross?",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 6 of 14. Posting keeps the spread but may never fill, and the fill you get is often the one you did not want. Crossing fills now and pays the spread. Incident facts are from the sources named.",
      "Welcome to session six of fourteen, on placing a child order. Do you post it and wait, or cross and pay the spread? We start with the principle, then the rules for posting, pegging, crossing and icebergs, then three cases with ACME. Five questions close the session.",
    ),

    principle(
      "Post or cross",
      `<p>Each child order, a slice of the parent, is either posted or crossed. ${hl("Post")}: rest a limit order and wait. ${hl("Cross")}: take what is offered now.</p>` +
        `<p>Suppose ACME, a made-up stock, has a bid of 49.99 and an offer of 50.01. To buy 2,000 shares, crossing pays 50.01. Posting at 49.99 pays 40 dollars less, if it fills.</p>` +
        `<p>Crossing pays the spread. Posting keeps it, but may never fill.</p>`,
      "Every child order faces a choice. Post it: rest a limit order in the queue, and wait to be filled. Or cross: take what is on offer now. Suppose ACME, a made-up stock, has a best bid of forty-nine dollars and ninety-nine cents, and a best offer of fifty dollars and one cent. To buy two thousand shares, crossing pays the offer. Posting at the bid pays two cents a share less: forty dollars on two thousand shares. If it fills. Crossing fills now and pays the spread. Posting keeps the spread, but may never fill.",
    ),
    principle(
      "The fill you did not want",
      `<p>A posted buy is filled by a seller who picks your price. Sellers who know the price will fall sell now.</p>` +
        `<p>So it fills most just before a drop, and misses the rises: ${hl("adverse selection")}.</p>` +
        `<p class="small">Perold (1988): “a curse if you have just been bagged by someone who knows more than you do”.</p>` +
        `<p>Our principle: the spread is the pay for posting; being picked off is the risk.</p>`,
      "Here is the catch. Who fills a posted buy? A seller who chooses to sell at your price. And the sellers most eager to sell are those who know the price is about to fall. So a posted order fills most often just before a drop, and misses the rises. This is adverse selection: the fills you get are the ones you did not want. Perold wrote in nineteen eighty-eight of a fill that is a curse, if you have just been bagged by someone who knows more than you do. Our principle: the spread is the pay for posting, and being picked off is the risk.",
    ),

    rule(
      "Post, peg or take",
      `<p><b>Post</b>: a limit order at your price. It joins the queue.</p>` +
        `<p><b>Peg</b>: a price that follows a reference for you, such as the best bid, or the midpoint, halfway between bid and offer.</p>` +
        `<p><b>Take</b>: a market order, or a limit order priced to cross. It fills now.</p>` +
        `<p class="small">ACME buy: post 49.99, midpoint peg 50.00, take 50.01.</p>`,
      "Three ways to place a child order. Post: a limit order at your price, which joins the queue. Peg: a price that follows a reference for you, such as the best bid, or the midpoint, halfway between bid and offer. Take: a market order, or a limit order priced to cross, which fills now. In ACME, posting a buy is forty-nine ninety-nine, the midpoint peg is fifty dollars, and taking is fifty dollars and one cent. Each step up the price buys more certainty of a fill, and costs one more cent.",
    ),
    rule(
      "When to cross",
      `<p>Our guidance: post by default, and cross when waiting costs more than the spread.</p>` +
        steps([
          "A deadline: the order is behind schedule",
          "A signal: the price looks about to move away, or a thin offer is about to be taken",
          "A long queue: too many shares ahead of you",
        ]) +
        `<p class="small">Suppose 1,000 shares a minute sell into ACME's bid. A buy of 2,000 behind 2,000 needs 4,000 sold: about 4 minutes, if no one ahead cancels.</p>`,
      "When should an algorithm cross? Our guidance: post by default, and cross when waiting costs more than the spread. Three signs. A deadline: the order is behind schedule, and must finish. A signal: the price looks about to move away from you, for example because a thin offer is about to be taken. Or a long queue: too many shares ahead of you. Suppose about a thousand shares a minute sell into ACME's bid. A buy of two thousand, behind two thousand, needs four thousand shares sold: about four minutes, if no one ahead cancels. If you do not have four minutes, cross.",
    ),
    rule(
      "Pegs follow the quote",
      `<p>A ${hl("peg")} re-prices itself as the quote moves. A bid peg stays at the best bid. A midpoint peg sits halfway, so it saves half the spread against crossing.</p>` +
        `<p>The cost: it goes where the quote goes. On most markets, a re-priced order also loses its place in the queue.</p>` +
        `<p>Our guidance: put a limit price on every peg.</p>`,
      "A peg re-prices itself as the quote moves, so you do not chase it by hand. A bid peg stays at the best bid. A midpoint peg sits halfway between bid and offer, which saves half the spread against crossing. The cost: a peg goes where the quote goes, and on most markets an order that is re-priced loses its place in the queue. In a thin book that can happen often. Our guidance: put a limit price on every peg, so that it cannot follow the quote anywhere.",
    ),
    rule(
      "Iceberg: show a little",
      `<p>An ${hl("iceberg")} order shows a small part and hides the rest. A big visible order tells everyone what you want.</p>` +
        `<p>Suppose a buy of 5,000 shows 500 at a time. When 500 fill, the next 500 appear.</p>` +
        `<p>The catch: on most markets each refill gets a new time stamp, so it joins the back of the queue at that price.</p>`,
      "An iceberg order shows a small part, and hides the rest. Why? A big visible order tells everyone what you want, and they may trade ahead of you. Suppose a buy of five thousand shares shows five hundred at a time. When the first five hundred fill, the next five hundred appear. The catch: on most markets each refill gets a new time stamp, so it joins the back of the queue at that price. You give up some of your place for some privacy, though a slice that keeps refilling at one price can still be spotted.",
    ),
    rule(
      "Cancel and replace loses your place",
      `<p>Your place in the queue is time priority: first in, first filled. Change the order and you may lose it.</p>` +
        `<p>On most markets, changing the price, or adding shares, sends you to the back, as does cancelling and entering anew.</p>` +
        `<p class="small">Suppose 2,000 are ahead of you at 49.99. Move to 49.98 and back, and you queue behind everyone resting there.</p>`,
      "Your place in the queue is time priority: first in, first filled. Change your order, and you may lose it. On most markets, changing the price, or adding shares, sends you to the back, and so does cancelling and entering a new order. Suppose two thousand shares are ahead of you at forty-nine ninety-nine. You move to forty-nine ninety-eight, and back again. Now you queue behind everyone resting at forty-nine ninety-nine. Our guidance: leave a posted order alone, unless there is a real reason to change it.",
    ),

    example(
      "A fill just before the drop",
      `<p>Suppose we post a buy of 2,000 at 49.99, with 2,000 ahead. A seller hits the bid with 4,000. The queue ahead fills, then ours.</p>` +
        `<p>Moments later the best bid is 49.95. The seller may have known.</p>` +
        `<p>We paid 49.99: 4 cents above the new price, 80 dollars on 2,000 shares. Posting saved 40 dollars against crossing, and left us 80 above the new market.</p>`,
      "Now the cases. Suppose we post a buy of two thousand ACME shares at forty-nine ninety-nine, with two thousand ahead of us. A seller hits the bid with four thousand shares. The queue ahead fills, then ours. Moments later, the best bid is forty-nine ninety-five. The seller may well have known. We paid forty-nine ninety-nine, four cents above the new price: eighty dollars on two thousand shares. Posting saved us forty dollars against crossing, and left us eighty dollars above the new market. The fill came with the drop.",
    ),
    example(
      "Ten orders, posted or crossed",
      `<p>Suppose ten buys of 2,000. In five, the price falls 4 cents and the posted order fills. In five, it rises 4 cents and never fills: we cross later at 50.05.</p>` +
        table(
          1,
          "Average cost against 50.00.",
          ["", "Post", "Cross"],
          [
            ["Fills", "5 at 49.99", "10 at 50.01"],
            ["Chased", "5 at 50.05", "none"],
            ["Average", "2 cents", "1 cent"],
          ],
        ),
      "A fair test needs many orders. Suppose, to make the point, ten buys of two thousand shares. In five, the price falls four cents, and the posted order fills at forty-nine ninety-nine. In the other five, the price rises four cents, the posted order never fills, and we cross later at fifty dollars and five cents. Posting averages two cents over the starting price. Crossing every time averages one cent. Posting looked cheap on every fill, and lost on the misses. Real fills are less one-sided than this. The pull is real.",
    ),
    example(
      "A peg in a thin book",
      `<p>Suppose a thin moment: bid 49.97 for 300 shares, offer 50.03 for 300. The midpoint is 50.00. Our buy pegged to it rests at 50.00, 3 cents under the offer.</p>` +
        `<p>A 300-share buy takes the offer. The next offer is 50.15. The midpoint is now 50.06, and our peg follows it up.</p>` +
        `<p>The peg cannot tell a real move from a thin book.</p>`,
      "A peg in a thin book. Suppose ACME has a thin moment: a bid of forty-nine ninety-seven for three hundred shares, and an offer of fifty dollars and three cents for three hundred. The midpoint is fifty dollars. Our buy pegged to the midpoint rests at fifty dollars, three cents under the offer. Then a three hundred share buy takes the whole offer, and the next offer is fifty fifteen. The midpoint is now fifty dollars and six cents, and our peg follows it up. One small order moved our price. A limit would have stopped it.",
    ),

    questionSlide({
      id: "ta6-spread-saved",
      heading: "Post or cross",
      stem: "ACME bid 49.98, offer 50.02. A posted buy of 3,000 shares fills at 49.98. How much less than crossing at once did it pay?",
      options: ["Nothing", "$60", "$120", "$240"],
      answer: 2,
      why: "Crossing pays 50.02 and posting pays 49.98: 4 cents a share less. Four cents on 3,000 shares is 120 dollars, if the order fills.",
      say: "ACME bid forty-nine ninety-eight, offer fifty dollars and two cents. A posted buy of three thousand shares fills at forty-nine ninety-eight. How much less than crossing at once did it pay? Tap the answer you think is right.",
      teaches: heading("Principle", "Post or cross"),
    }),
    questionSlide({
      id: "ta6-ten-orders",
      heading: "A bigger move",
      stem: "Suppose ten buys of 2,000 again, but each move is 6 cents: five posted fills at 49.99, five chased at 50.07. What is posting's average cost against 50.00?",
      options: ["1 cent", "3 cents", "4 cents", "7 cents"],
      answer: 1,
      why: "Each fill at 49.99 is 1 cent under 50.00, and each chase at 50.07 is 7 cents over. Five fills at 1 under and five chases at 7 over add to 30 over ten orders: 3 cents on average. Crossing every time would cost 1 cent.",
      say: "Suppose ten buys of two thousand again, but each move is six cents: five posted fills at forty-nine ninety-nine, five chased at fifty dollars and seven cents. What is posting's average cost against fifty dollars? Tap the answer you think is right.",
      teaches: heading("Cases", "Ten orders, posted or crossed"),
    }),
    questionSlide({
      id: "ta6-behind-schedule",
      heading: "Behind schedule",
      stem: "An ACME buy is 20,000 shares behind, with 5 minutes to a deadline it must meet. About 1,000 shares a minute sell into our bid, and 8,000 queue ahead of us. Best move?",
      options: [
        "Cross for the shares behind",
        "Keep posting to save the spread",
        "Cancel and re-post to move up",
        "Peg at the midpoint and wait",
      ],
      answer: 0,
      why: "8,000 ahead at 1,000 a minute is 8 minutes, longer than the 5 left. Even with no queue, 1,000 a minute for 5 minutes fills only 5,000 of the 20,000. A deadline and a long queue both say cross. Re-posting would send us to the back.",
      say: "An ACME buy is twenty thousand shares behind, with five minutes to a deadline it must meet. About a thousand shares a minute sell into our bid, and eight thousand queue ahead of us. What is the best move? Tap the answer you think is right.",
      teaches: heading("Rules", "When to cross"),
    }),
    questionSlide({
      id: "ta6-lose-place",
      heading: "Back in line",
      stem: "On most markets: our ACME buy at 49.99 has 500 shares ahead of it. We cancel it and enter the same order again. Where does it sit?",
      options: [
        "Where it was, 500 ahead",
        "At the back of the queue",
        "At the front, as the newest",
      ],
      answer: 1,
      why: "A new order gets a new time, so it joins the back of the queue behind everything resting at 49.99. Cancel and replace loses your place.",
      say: "On most markets: our ACME buy at forty-nine ninety-nine has five hundred shares ahead of it. We cancel it and enter the same order again. Where does it sit? Tap the answer you think is right.",
      teaches: heading("Rules", "Cancel and replace loses your place"),
    }),
    questionSlide({
      id: "ta6-thin-peg",
      heading: "Where is the peg?",
      stem: "A buy is pegged to the ACME midpoint. Bid 49.95, offer 50.05, midpoint 50.00. A small buy takes the offer; the next offer is 50.21, the bid unchanged. Where is the peg now?",
      options: ["50.00", "50.05", "50.08", "50.21"],
      answer: 2,
      why: "The midpoint is halfway between the bid 49.95 and the new offer 50.21: 50.08. The peg follows the quote up, and a limit price would have stopped it.",
      say: "A buy is pegged to the ACME midpoint. Bid forty-nine ninety-five, offer fifty dollars and five cents, midpoint fifty dollars. A small buy takes the offer; the next offer is fifty twenty-one, and the bid is unchanged. Where is the peg now? Tap the answer you think is right.",
      teaches: heading("Cases", "A peg in a thin book"),
    }),
  ],
};

export default deck;
