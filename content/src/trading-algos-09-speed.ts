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
 * Session 9 of the Trading algorithms course: why speed pays. Principle: when news arrives the
 * first to react trades at the old price and the slow quote is the old price, so speed is about
 * not being stale and about your place in the queue. Rules: a stale quote gets picked off, arrival
 * time decides queue position, cancelling in time, who needs speed, the race has no finish, and
 * deliberate delays. Cases: ACME quoted on two venues, IEX's speed bump, and the argument of
 * Budish, Cramton and Shim. No engineering: only why time matters. Every fact is in
 * `trading-algos/sources-07-09.md`.
 */

const SOURCE_IEX = `<span class="small">IEX, in an SEC notice, Federal Register, 30 Dec 2019</span>`;
const SOURCE_BCS = `<span class="small">Budish, Cramton and Shim, Quarterly Journal of Economics, 2015, abstract</span>`;

const deck: DeckSource = {
  id: "trading-algos-09-speed",
  version: 1,
  title: "Why speed pays",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 9 of 14. Speed is not about being fast in general. It is about not being stale, and about your place in the queue. Incident facts are from the sources named.",
      "Welcome to session nine of fourteen, on why speed pays. We ask when being fast is worth money, and when it is not. First the principle, then six rules, then three cases. This session is the bridge to the Java course: no engineering here, only why time matters. Five questions close the session.",
    ),

    principle(
      "The slow quote is the old price",
      `<p>News arrives, and fair value changes. For a moment, some quotes still show the old price.</p>` +
        `<p>The first trader to react trades against them at the old price. A quote that has not moved is exactly that: <b>stale</b>.</p>` +
        `<p>So speed is not about being fast in general. It is about not being stale.</p>`,
      "Why does speed pay? Start with the simplest picture. News arrives, and fair value changes. For a moment, some quotes in the market still show the old price. Whoever reacts first can trade against them at the old price. A quote that has not moved yet is exactly that: the old price, left standing, and traders call it stale. So speed is not about being fast in general. A patient buyer working a big order gains little from shaving a thousandth of a second. What matters is not being stale.",
    ),
    principle(
      "Not stale, and first in line",
      `<p>Speed buys two things.</p>` +
        steps([
          "Not being stale: your quote moves before someone trades against the old price.",
          "Your place: on most markets, at one price, the order that arrives first fills first.",
        ]) +
        `<p>${hl("Speed is worth what a stale quote, or a late place in the queue, would cost you.")}</p>`,
      "So speed buys two things. First, not being stale: your quote moves before someone trades against the old price. Second, your place in line: on most markets, at one price, the order that arrives first is filled first, as session two showed. Everything else about speed follows from these two. That gives us the principle for this session. Speed is worth what a stale quote, or a late place in the queue, would cost you. If neither costs much, speed is worth little. If they cost a lot, it pays to be first.",
    ),

    rule(
      "A stale quote gets picked off",
      steps([
        "Fair value moves. Your quote does not.",
        "A faster trader sees the new price first.",
        "The trader takes your quote at the old price. You pay the gap.",
      ]) +
        `<p>So a market maker (session 8) must re-price or pull the moment news arrives.</p>`,
      "First rule: a stale quote gets picked off. Fair value moves, and your quote does not. A faster trader sees the new price before you do, and takes your quote at the old price. You pay the gap between the two. Every moment a quote stays stale is a moment it can be picked off. That is why a market maker, from session eight, has to re-price or pull its quotes the moment news arrives. The cost of being slow is not a small delay. It is a trade at the wrong price.",
    ),
    rule(
      "Arrival time decides queue position",
      `<p>On most markets, at one price, orders fill in the order they arrive.</p>` +
        `<p>Suppose 2,000 shares are bid at 49.99 when your 1,000 arrive behind them. A seller sells 2,500 shares.</p>` +
        `<p>The 2,000 ahead fill first. You get 500. Arrive first, and you get all 1,000.</p>`,
      "Second rule: arrival time decides your place in the queue. On most markets, at one price, orders fill in the order they arrive. Suppose two thousand shares are already bid at 49.99 when your thousand shares arrive behind them. A seller then sells twenty five hundred shares at that price. The two thousand ahead of you fill first, and you get five hundred. Had you arrived first, you would have filled all thousand, and the other order would have waited. Being late by a moment can cost you half your fill.",
    ),
    rule(
      "Cancelling in time matters",
      `<p>A cancel is an order too. It races to the venue, against the trade that wants to hit your quote.</p>` +
        `<p>Whichever arrives first wins. If the buy arrives first, the cancel finds nothing to cancel.</p>` +
        `<p>A rule of thumb of ours: time both, how long you take to quote and how long you take to cancel.</p>`,
      "Third rule: cancelling in time matters as much as sending. A cancel is an order too. It races to the venue, against the trade that wants to hit your quote. Whichever arrives first wins. If the buy arrives first, your cancel finds nothing to cancel, and you have sold at the old price. So a maker that is quick to send quotes but slow to cancel them stays stale. A rule of thumb of ours: time both, how long you take to quote, and how long you take to cancel.",
    ),
    rule(
      "Who needs speed",
      table(
        1,
        "How much speed matters.",
        ["Trader", "Speed matters"],
        [
          ["Market maker", "very much"],
          ["Arbitrageur", "very much"],
          ["Parent order, over a day", "little, beyond its child orders"],
        ],
      ) +
        `<p>A rule of thumb of ours: the shorter a price stays good, the more speed matters.</p>`,
      "Fourth rule: know who needs speed. A market maker re-pricing its quotes needs it badly, because every stale quote is a gift. An arbitrageur closing a gap needs it too, because the gap closes for whoever is first. Our parent order, four hundred thousand ACME over a day, needs little. Its child orders still need a place in the queue and legs that arrive together, as session seven showed, but a thousandth of a second hardly moves the cost of the whole order. A rule of thumb of ours: the shorter a price stays good, the more speed matters.",
    ),
    rule(
      "The race has no finish line",
      `<p>A speed edge is relative: it is worth the gap between you and the next fastest trader.</p>` +
        `<p>When you get faster, so do the others. The window shrinks for everyone.</p>` +
        `<p>Our reading: the prize in each race stays about the same, and the cost of staying in goes up.</p>`,
      "Fifth rule: the race has no finish line. A speed edge is relative. It is worth the gap between you and the next fastest trader. When you get faster, the others do too, and the window shrinks for everyone. The prize in each race stays about the same, and the cost of staying in goes up. That is our reading. The third case gives an academic argument that the race is built into how markets match orders. For now, remember that speed is a cost of doing business for the few who need it, not a prize for everyone.",
    ),
    rule(
      "Some venues delay orders on purpose",
      `<p>A <b>speed bump</b> delays incoming messages by a tiny, fixed time.</p>` +
        `<p><b>Symmetric</b>, as at IEX: every message waits, cancels too. The venue gets time to re-price the pegged orders it holds.</p>` +
        `<p><b>Asymmetric</b>, proposed by some venues: only orders that take wait, so resting quotes can update first.</p>` +
        `<p>On most markets there is none.</p>`,
      "Sixth rule: some venues delay orders on purpose. A speed bump delays incoming messages by a tiny, fixed time. In a symmetric bump, like IEX's, every message waits, your cancel as well as the trade that wants your quote, so it does not save a maker's own stale quote. What it protects is the pegged orders the venue holds, which it has time to re-price in line with other markets. An asymmetric bump, which some venues have proposed, delays only orders that take, so resting quotes can update first. On most markets there is no such delay.",
    ),

    example(
      "ACME on two venues",
      `<p>Suppose a maker offers 1,000 ACME at 50.01 on venue B. (1 ms: a thousandth of a second.)</p>` +
        steps([
          "0 ms: a big buy on venue A lifts fair value to 50.05.",
          "1 ms: the maker sends a cancel to B.",
          "2 ms: a fast trader's buy reaches B and takes 1,000 at 50.01.",
          "3 ms: the maker's cancel reaches B, too late.",
        ]) +
        `<p>Loss: 4 cents × 1,000 = $40, two quiet round trips.</p>`,
      "Now the cases. Suppose a maker offers a thousand ACME at 50.01 on venue B. At time zero, a big buy on venue A lifts fair value to 50.05. A millisecond later, the maker sends a cancel to B. But a fast trader's buy, sent as soon as it saw the trade on A, reaches B at two milliseconds, and takes the thousand shares at 50.01. The maker's cancel arrives at three milliseconds, too late. The loss is four cents on a thousand shares, forty dollars: two quiet round trips of earnings, gone.",
    ),
    example(
      "A deliberate delay: IEX",
      `<p>IEX, a US exchange, says its speed bump “delays all incoming orders by 350 microseconds”: a little over a third of a thousandth of a second.</p>` +
        `<p>The aim: to counter “speed advantages that can harm investors by exposing them to execution at stale prices”.</p>` +
        `<p>The delay gives the exchange time to re-price its resting pegged orders, which follow the market.</p>${SOURCE_IEX}`,
      "Next, a real speed bump. IEX is a US stock exchange. In a filing with the SEC, IEX says its speed bump delays all incoming orders by 350 microseconds, a little over a third of a thousandth of a second. It says the aim is to counter speed advantages that can harm investors by exposing them to execution at stale prices. The delay gives the exchange time to re-price its resting pegged orders when prices move elsewhere. Notice what it targets: the stale quote, which is the old price this session began with.",
    ),
    example(
      "Is the race built in?",
      `<p>“The high-frequency trading arms race is a symptom of flawed market design.”</p>` +
        `<p>Budish, Cramton and Shim: in continuous trading, “even symmetrically observed public information creates arbitrage rents”, that is, profits for whoever is first. Competition “has only raised the bar for how fast one has to be”.</p>` +
        `<p>Their remedy: batches, “for example, every tenth of a second”.</p>${SOURCE_BCS}`,
      "Last, an argument about why the race exists. In a 2015 paper in the Quarterly Journal of Economics, Eric Budish, Peter Cramton and John Shim wrote that the high-frequency trading arms race is a symptom of flawed market design. Their reason: when orders are handled one at a time, as they arrive, even public information that everyone sees at once creates arbitrage profits. They report that competition has only raised the bar for how fast one has to be. Their remedy is to trade in batches, for example every tenth of a second.",
    ),

    questionSlide({
      id: "ta9-old-price",
      heading: "The offer has not moved",
      stem: "News lifts ACME's fair value from 50.00 to 50.10. A maker's offer at 50.01 has not moved yet. Who is most likely to profit in the next instant?",
      options: [
        "The maker, paid the spread on the sale",
        "A patient buyer working a day-long order",
        "Whoever takes the stale offer first",
        "The seller who sold earlier at 50.00",
      ],
      answer: 2,
      why: "The offer shows the old price, 50.01, while fair value is 50.10. The first buyer to take it gains about 9 cents a share. The maker loses, and a patient buyer's later fills are at the new price.",
      say: "News lifts ACME's fair value from 50.00 to 50.10. A maker's offer at 50.01 has not moved yet. Who is most likely to profit in the next instant? Tap the answer you think is right.",
      teaches: heading("Principle", "The slow quote is the old price"),
    }),
    questionSlide({
      id: "ta9-queue",
      heading: "Behind 2,000",
      stem: "A venue fills by arrival time at one price. 2,000 shares are bid at 49.99 when your 1,000 arrive behind them. A seller sells 2,500 shares there. How many of yours fill?",
      options: ["0", "500", "1,000", "2,500"],
      answer: 1,
      why: "The 2,000 shares ahead of you fill first. That leaves 500 of the seller's 2,500 for you. The other 500 of yours wait. Had you arrived first, all 1,000 would have filled.",
      say: "A venue fills by arrival time at one price. Two thousand shares are bid at 49.99 when your thousand arrive behind them. A seller sells twenty five hundred shares there. How many of yours fill? Tap the answer you think is right.",
      teaches: heading("Rules", "Arrival time decides queue position"),
    }),
    questionSlide({
      id: "ta9-late-cancel",
      heading: "Cancel against buy",
      stem: "A maker sends a cancel for its stale offer. A trader sends a buy for it. The cancel was sent first but takes a longer path, so the buy reaches the venue first. What happens?",
      options: [
        "The offer is taken at the old price",
        "The cancel wins, as it was sent first",
        "The venue splits the fill",
        "The venue refuses the buy as unfair",
      ],
      answer: 0,
      why: "The venue goes by arrival, not by who sent first. The buy arrives first, so the offer is taken at the old price, and the cancel finds nothing to cancel.",
      say: "A maker sends a cancel for its stale offer. A trader sends a buy for it. The cancel was sent first but takes a longer path, so the buy reaches the venue first. What happens? Tap the answer you think is right.",
      teaches: heading("Rules", "Cancelling in time matters"),
    }),
    questionSlide({
      id: "ta9-who-needs",
      heading: "A thousandth of a second",
      stem: "Which of these gains least from shaving a thousandth of a second?",
      options: [
        "A maker re-pricing its quotes after news",
        "An arbitrageur closing a gap between venues",
        "A maker cancelling stale quotes",
        "A parent order worked over a day",
      ],
      answer: 3,
      why: "A parent order is worked over hours, and its cost comes from impact and drift. A price that stays good for a day does not reward a thousandth of a second. For makers and arbitrageurs, the price may be good for far less.",
      say: "Which of these gains least from shaving a thousandth of a second? Tap the answer you think is right.",
      teaches: heading("Rules", "Who needs speed"),
    }),
    questionSlide({
      id: "ta9-two-venues",
      heading: "Hit on the slow venue",
      stem: "A maker offers 2,000 ACME at 50.01 on venue B. Fair value becomes 50.04. A fast trader buys all 2,000 before the maker's cancel arrives. What does the maker lose?",
      options: ["6 dollars", "30 dollars", "60 dollars", "600 dollars"],
      answer: 2,
      why: "The maker sold at 50.01 what is worth 50.04: 3 cents a share. 2,000 shares times 3 cents is 60 dollars, three quiet round trips of 20 dollars.",
      say: "A maker offers two thousand ACME at 50.01 on venue B. Fair value becomes 50.04. A fast trader buys all two thousand before the maker's cancel arrives. What does the maker lose? Tap the answer you think is right.",
      teaches: heading("Cases", "ACME on two venues"),
    }),
  ],
};

export default deck;
