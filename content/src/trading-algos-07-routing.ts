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
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
  rule,
} from "./trading-algos/common";

/**
 * Session 7 of the Trading algorithms course: finding liquidity. Principle: liquidity is split
 * across venues and partly hidden, and every look for it is a message, so find it without telling
 * the market what you want. Rules: lit and dark venues, the duty to seek the best price (the US
 * order protection rule and the EU's best execution duty), fees that bend a route, a minimum fill
 * size, and the information that every order shows. Cases: a 5,000-share child split across three
 * venues, a route that chases a quote already gone, and Barclays LX. Every fact is in
 * `trading-algos/sources-07-09.md`.
 */

const SOURCE_AG = `<span class="small">New York Attorney General, 1 Feb 2016</span>`;

/** One child order, three venues: two lit venues that show their offers, one dark pool that shows none. */
const VENUES = `<svg viewBox="0 0 360 150" width="360" role="img" aria-label="One child order of 5,000 shares goes to three venues. Lit venue A shows 2,000 shares offered at 50.01, and more above. Lit venue B shows 2,000 at 50.02. Dark pool C shows nothing.">
<rect class="part on" x="2" y="55" width="92" height="40"/><text x="48" y="73" text-anchor="middle">Child order</text><text x="48" y="89" text-anchor="middle">5,000</text>
<line class="line" x1="94" y1="75" x2="168" y2="21"/>
<line class="line" x1="94" y1="75" x2="168" y2="75"/>
<line class="line" x1="94" y1="75" x2="168" y2="129"/>
<rect class="part" x="168" y="4" width="190" height="34"/><text x="263" y="26" text-anchor="middle">A, lit: 2,000 at 50.01</text>
<rect class="part" x="168" y="58" width="190" height="34"/><text x="263" y="80" text-anchor="middle">B, lit: 2,000 at 50.02</text>
<rect class="part" x="168" y="112" width="190" height="34"/><text x="263" y="134" text-anchor="middle">C, dark: nothing shown</text>
</svg>`;

const deck: DeckSource = {
  id: "trading-algos-07-routing",
  version: 1,
  title: "Finding liquidity: routing and dark pools",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 7 of 14. Liquidity is split across venues and partly hidden. How an order looks for it without telling the market what it wants. Incident facts are from the sources named.",
      "Welcome to session seven of fourteen, on finding liquidity. The shares you want are spread across many venues, and some of them are hidden. We ask how an order can look for them without telling the market what it wants. First the principle, then five rules, then three cases. Five questions close the session.",
    ),

    principle(
      "Liquidity is split and partly hidden",
      `<p>Suppose ACME, a made-up stock, trades on three <b>venues</b>, the places where orders meet.</p>` +
        `<p>Two are exchanges, which show most of their orders. One is a dark pool, which shows none.</p>` +
        figure(VENUES, 1, "One child order, three venues."),
      "Start with where the shares are. A stock like ACME does not trade in one place. It trades on several exchanges, and in dark pools, which are venues that do not show their orders. Each exchange keeps its own queue, so the best offer you can read is the best of several queues. And some shares sit where you cannot read them at all. So when our desk wants to buy four hundred thousand shares, it cannot read the whole market off one screen. It has to go and find the shares, a piece at a time.",
    ),
    principle(
      "Every look is a message",
      `<p>To find hidden shares you must send orders. But an order you show tells the market that someone wants ACME.</p>` +
        `<p>If the shares are not there, you gave that away for nothing. If they are, others may move the price before your next order lands.</p>` +
        `<p>${hl("Find the shares without telling the market what you want.")}</p>`,
      "Here is the catch. Looking for shares is not free. To find hidden shares you have to send orders, and every order you show is a message. It tells the market that someone wants ACME. If the shares are not there, you gave that away for nothing. If they are there, anyone who saw you may move the price before your next order lands. Session one showed that a big order moves the price against itself. Searching adds a second leak. So the principle is this: find the shares without telling the market what you want.",
    ),

    rule(
      "Lit and dark",
      table(
        1,
        "What each kind of venue shows.",
        ["", "Lit venue", "Dark pool"],
        [
          ["Orders", "most shown to all", "shown to none"],
          ["You learn", "what is there", "only by trading"],
          ["Others learn", "your order, at once", "a trade, after"],
        ],
      ) +
        `<p>A dark pool often trades at the <b>midpoint</b>, halfway between the best bid and offer: 50.00 for ACME.</p>`,
      "First rule: know the two kinds of venue. A lit venue, such as an exchange, shows most of its orders to everyone, so everyone can read what is on offer. Exchanges also take hidden and iceberg orders, as session six showed, so even a lit book hides some shares. A dark pool shows no orders before they trade. You only learn that shares are there when you trade. Dark pools often trade at the midpoint, the price halfway between the best bid and the best offer, which for ACME is fifty dollars. Lit shows most of what is there. Dark hides what you want.",
    ),
    rule(
      "The duty to seek the best price",
      `<p><b>United States</b>, the order protection rule: each <b>trading center</b> must keep policies “reasonably designed to prevent trade-throughs”, with exceptions. A trade-through is trading at a worse price than another exchange's best quote. In June 2026 the SEC proposed to rescind it; in December 2026 it still applies.</p>` +
        `<p><b>European Union</b>: firms must “take all sufficient steps to obtain, when executing orders, the best possible result for their clients”.</p>` +
        `<p>Our guidance: record why each venue was chosen.</p>`,
      "Second rule: the law shapes where an order may trade. In the United States, the order protection rule binds each trading center, such as an exchange or a dark pool. It must keep policies reasonably designed to prevent trade-throughs, which are trades at a worse price than another exchange's best displayed quote, with some exceptions. In June 2026 the SEC proposed to rescind it; in December 2026 it still applies. The European Union puts a duty on the firm: take all sufficient steps to get clients the best possible result. A US broker separately owes best execution. Our guidance: record why each venue was chosen.",
    ),
    rule(
      "Fees bend the route",
      `<p>Many venues pay the trader who posts an order and charge the one who takes it: <b>maker-taker</b>.</p>` +
        table(
          2,
          "Suppose ACME is offered at 50.01 on both.",
          ["Venue", "Fee to take", "You pay"],
          [
            ["A", "0.30 cent", "50.013"],
            ["B", "0.10 cent", "50.011"],
          ],
        ) +
        `<p>B is 0.2 cent a share cheaper: 2 dollars on 1,000 shares. Our guidance: compare prices after fees.</p>`,
      "Third rule: fees bend the route. Many venues use maker-taker pricing. The maker, who posts an order, is paid a rebate. The taker, who hits that order, pays a fee. Suppose ACME is offered at 50.01 on both exchange A and exchange B. A charges the taker three tenths of a cent a share, and B charges one tenth. The displayed price is the same, but B is cheaper by two tenths of a cent, which is two dollars on a thousand shares. Our guidance: compare prices after fees, and ask whether a route was chosen for your fill or for the broker's rebate.",
    ),
    rule(
      "A minimum fill size",
      `<p>An order in a dark pool can carry a <b>minimum fill size</b>: it trades only with a match at least that big. On most pools you set it on your own order; some block pools set one for all.</p>` +
        env(
          "example",
          "Suppose the minimum is 1,000 shares, and 1,500 ACME are for sale there. A probe of 100 shares finds nothing. An order of 1,000 fills.",
        ) +
        `<p>Our guidance: send into a pool only the size you are willing to trade.</p>`,
      "Fourth rule: a minimum fill size defends against probing. A small probing order is a cheap way to learn who is sitting in a pool. So an order can carry a minimum: it trades only with a match at least that big. On most pools you set it on your own order, and some pools set one for everyone. Suppose the minimum is a thousand shares and fifteen hundred ACME are for sale. A probe of one hundred finds nothing. An order of a thousand fills. Our guidance: send into a pool only the size you are willing to trade, and do not ping.",
    ),
    rule(
      "Every order you show is information",
      `<p>Suppose a router always goes to A, then B, then C, with the same size each time.</p>` +
        steps([
          "The fill on A is a trade that others can see.",
          "They know a buyer is working.",
          "They raise their offers on B, and pull their orders from C, before your next piece arrives.",
        ]) +
        `<p>This is <b>information leakage</b>. Our guidance: vary the size, the venue order and the timing.</p>`,
      "Fifth rule: assume every order you show is read. A fill on exchange A is a trade that others can see. Suppose our router always goes to A, then B, then C, with the same size each time. After the fill on A, anyone watching knows a buyer is working. They can raise their offers on B, and pull their orders from C, before the next piece gets there, and the price you meet is higher. This is information leakage, and a predictable route causes it. Our guidance: vary the size, the order of venues, and the timing, so that no pattern shows.",
    ),

    example(
      "Five thousand shares, three venues",
      `<p>Suppose a 5,000-share buy. Lit A offers 2,000 at 50.01 and 3,000 at 50.03. Lit B offers 2,000 at 50.02. Dark pool C holds 1,500 at the midpoint, 50.00.</p>` +
        table(
          3,
          "The child order, cheapest first.",
          ["Venue", "Shares", "Price"],
          [
            ["C, dark", "1,500", "50.00"],
            ["A, lit", "2,000", "50.01"],
            ["B, lit", "1,500", "50.02"],
          ],
        ) +
        `<p>Total $250,050: average 50.01. Lit only: $250,090. The dark pool saved $40.</p>`,
      "Now the cases. Suppose a child order buys five thousand ACME. Lit exchange A offers two thousand at 50.01 and three thousand at 50.03. Lit exchange B offers two thousand at 50.02. Dark pool C holds fifteen hundred at the midpoint, 50.00. Take the cheapest first: fifteen hundred from C, two thousand from A, and fifteen hundred from B. The total is 250,050 dollars, an average of 50.01. On the lit venues alone, the same order costs 250,090, the price you saw in session two. The dark pool saved forty dollars, but only because someone was there.",
    ),
    example(
      "A quote that is already gone",
      env(
        "example",
        "Suppose the router sends 2,000 shares to A and 1,500 to B at once, with a limit of 50.03. A fills at 50.01. Someone quoting on B sees that trade, and moves their offer from 50.02 to 50.03.",
      ) +
        `<p>B still fills, a cent higher: $15 more. With a limit of 50.02 it would not fill.</p>` +
        `<p>Our guidance: a limit on every leg, and legs that arrive together.</p>`,
      "Now a route that goes wrong. Suppose the router sends two thousand shares to A and fifteen hundred to B at the same moment, with a limit of 50.03. The order reaches A first and fills at 50.01. Someone quoting on B sees that trade, and moves their offer from 50.02 to 50.03 before our order arrives. We still get filled, but a cent higher: fifteen dollars more on fifteen hundred shares. With a limit of 50.02 we would not have filled at all. Our guidance: put a limit on every leg, and send the legs so that they arrive together.",
    ),
    example(
      "Barclays LX: what clients were told",
      `<p>Barclays “admitted to core facts” alleging misrepresentations about its dark pool, Barclays LX, and “will pay a penalty of $70 million, split equally between the State of New York and the SEC”.</p>` +
        `<p>Its “Liquidity Profiling” service, meant to let clients avoid the most aggressive high-speed traders, was “riddled with exceptions for favored high-speed clients”.</p>` +
        `<p>Our guidance: a venue's description is a claim. Check it against your own fills.</p>${SOURCE_AG}`,
      "Last, a precedent about trust. In 2016, the New York Attorney General announced that Barclays admitted core facts alleging misrepresentations about how it ran its dark pool, Barclays LX, and would pay a penalty of seventy million dollars, split equally between the state and the SEC. The release says a service meant to let clients opt out of the most aggressive high-speed traders was riddled with exceptions for favored high-speed clients. For a router, the lesson is our own: what a venue says about itself is a claim. Check it against your own fills.",
    ),

    questionSlide({
      id: "ta7-quiet-probes",
      heading: "Small orders, no fills",
      stem: "A router posts small displayed buy orders on three lit exchanges for a few seconds, hoping sellers will meet them. None fill, and all are cancelled. What may that have cost?",
      options: [
        "Nothing, since unfilled orders are never seen",
        "The spread on each exchange",
        "The rebate on each exchange",
        "A hint that a buyer is about",
      ],
      answer: 3,
      why: "Displayed orders are seen by everyone. Each one told the market that someone wants ACME, even with no fill. The spread and the rebate are paid only when a trade happens.",
      say: "A router posts small displayed buy orders on three lit exchanges for a few seconds, hoping sellers will meet them. None fill, and all are cancelled. What may that have cost? Tap the answer you think is right.",
      teaches: heading("Principle", "Every look is a message"),
    }),
    questionSlide({
      id: "ta7-minimum-fill",
      heading: "Below the minimum",
      stem: "One seller rests 1,500 ACME in a pool, with a minimum fill of 1,000 shares. No one else is selling. You send a 200-share probe. What happens?",
      options: [
        "It fills all 200 shares",
        "It fills 1,000 shares",
        "It does not fill",
        "It fills 1,500 shares",
      ],
      answer: 2,
      why: "The pool trades only if the match is at least the minimum. A 200-share order is below 1,000, so it does not fill, and it shows you nothing about the seller.",
      say: "One seller rests fifteen hundred ACME in a pool, with a minimum fill of a thousand shares. No one else is selling. You send a two hundred share probe. What happens? Tap the answer you think is right.",
      teaches: heading("Rules", "A minimum fill size"),
    }),
    questionSlide({
      id: "ta7-trade-through",
      heading: "A worse price",
      stem: "A US stock, in regular hours. Exchange B shows its best displayed offer, 50.00. Exchange A executes a buy at 50.01. No exception applies, and the order protection rule is in force. What does the rule require of exchange A?",
      options: [
        "Written policies to prevent it",
        "Nothing: the buyer chose A",
        "To fill every buy at the best price",
        "To pay exchange B a fee",
      ],
      answer: 0,
      why: "A buy at 50.01 while B shows 50.00 is a trade-through. The rule makes each trading center keep written policies reasonably designed to prevent them, with exceptions. It does not promise every order the best price. In June 2026 the SEC proposed to rescind it.",
      say: "A US stock, in regular hours. Exchange B shows its best displayed offer, 50.00. Exchange A executes a buy at 50.01. No exception applies, and the order protection rule is in force. What does the rule require of exchange A? Tap the answer you think is right.",
      teaches: heading("Rules", "The duty to seek the best price"),
    }),
    questionSlide({
      id: "ta7-fee-gap",
      heading: "Same price, different fee",
      stem: "Both exchanges offer ACME at 50.01. A charges takers 0.25 cent a share, B charges 0.05 cent. You buy 2,000 shares. How much cheaper is B?",
      options: ["40 cents", "4 dollars", "40 dollars", "400 dollars"],
      answer: 1,
      why: "The fees differ by 0.20 cent a share. On 2,000 shares that is 400 cents, which is 4 dollars. Same displayed price, but B costs less after fees.",
      say: "Both exchanges offer ACME at 50.01. A charges takers a quarter of a cent a share, B charges a twentieth of a cent. You buy two thousand shares. How much cheaper is B? Tap the answer you think is right.",
      teaches: heading("Rules", "Fees bend the route"),
    }),
    questionSlide({
      id: "ta7-gone-quote",
      heading: "The leg that arrives late",
      stem: "A router sends buy legs to A and B at once, each with a limit of 50.02. Both offers were 50.01. A fills. Before the B leg arrives, B's offer moves to 50.03. What happens when the B leg arrives?",
      options: [
        "It fills at 50.01",
        "It fills at 50.02",
        "It does not fill",
        "It fills at 50.03",
      ],
      answer: 2,
      why: "The limit is 50.02, and B now offers at 50.03. A buy with that limit cannot take it, so the leg does not fill. A limit on each leg caps what a moved quote can cost.",
      say: "A router sends buy legs to A and B at once, each with a limit of 50.02. Both offers were 50.01. A fills. Before the B leg arrives, B's offer moves to 50.03. What happens when the B leg arrives? Tap the answer you think is right.",
      teaches: heading("Cases", "A quote that is already gone"),
    }),
  ],
};

export default deck;
