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
 * Session 8 of the Trading algorithms course: market making. Principle: quote both sides and be
 * paid for being there, and the spread pays for two risks, the inventory you pile up and the
 * better-informed trader who picks you off. Rules: quote around a fair value, lean against
 * inventory, widen when volatile, hedge, and pull the quotes when you cannot see. Cases: a trending
 * day, the same day with the rules, and a news release with the quotes left in. Every fact is in
 * `trading-algos/sources-07-09.md`: all of it is common practice or the course's own numbers.
 */

const deck: DeckSource = {
  id: "trading-algos-08-market-making",
  version: 1,
  title: "Market making: earn the spread",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 8 of 14. How a market maker quotes both sides to earn the spread, and the two risks that pay for it: the inventory it piles up, and the better-informed trader who picks it off. Incident facts are from the sources named.",
      "Welcome to session eight of fourteen, on market making. A market maker quotes both sides, and is paid for being there. We ask what it is really paid for: two risks, the inventory it piles up, and the trader who knows more. First the principle, then five rules, then three cases. Five questions close the session.",
    ),

    principle(
      "Be paid for being there",
      `<p>A <b>market maker</b> posts a bid and an offer at the same time, and trades either way.</p>` +
        `<p>Suppose a maker in ACME, a made-up stock, bids 49.99 and offers 50.01, 1,000 shares each side. A seller hits the bid. A buyer lifts the offer.</p>` +
        `<p>The gap, the <b>spread</b>, is 2 cents. On 1,000 shares: $20.</p>`,
      "A market maker is paid for being there. It posts a bid and an offer at the same time, and stands ready to trade either way. Suppose a maker in ACME, a made-up stock, bids 49.99 and offers 50.01, a thousand shares on each side. A seller hits the bid, and a buyer lifts the offer. The maker bought at 49.99 and sold at 50.01. The gap between the two, the spread, is two cents a share, so twenty dollars on a thousand shares. The maker did not have to guess where the price was going. It was paid for making the market.",
    ),
    principle(
      "The spread pays for two risks",
      `<p>The $20 is not free.</p>` +
        `<p><b>Inventory</b>: fills on one side leave you holding shares you did not plan to hold, while the price moves.</p>` +
        `<p><b>The better-informed trader</b>: someone who knows the price is about to move trades with you first. You are <b>picked off</b>.</p>` +
        `<p>${hl("Quote only where the spread pays for the inventory you carry and the traders who know more.")}</p>`,
      "That twenty dollars has to pay for two risks. The first is inventory. If sellers keep hitting your bid, you end up holding shares you did not plan to hold, while the price moves. The second is the better-informed trader. Someone who knows the price is about to rise buys from your offer, and you sold too cheaply. Makers say they were picked off. So the spread is wages for carrying these two risks. The principle: quote only where the spread pays for the inventory you carry, and for the traders who know more than you.",
    ),

    rule(
      "Quote around a fair value",
      `<p><b>Fair value</b> is your best estimate of what ACME is worth right now: the midpoint, adjusted for other markets and news.</p>` +
        steps([
          "Fair value: 50.00",
          "Bid half the spread below: 49.99",
          "Offer half the spread above: 50.01",
        ]) +
        `<p>When fair value moves, both quotes move with it.</p>`,
      "Rule one: quote around a fair value. Fair value is your best estimate of what the stock is worth right now. It starts from the midpoint of the market, and is adjusted for what you see in related markets and in the news. Say fair value for ACME is fifty dollars. With a spread of two cents, you bid one cent below, at 49.99, and offer one cent above, at 50.01. When fair value moves, both quotes must move with it. A maker who quotes around a stale fair value is quoting the wrong price on both sides.",
    ),
    rule(
      "Lean against your inventory",
      `<p>Suppose the maker is long 3,000 ACME: it holds them, and wants to sell.</p>` +
        table(
          1,
          "Lean: both quotes down by a cent.",
          ["Maker", "Bid", "Offer"],
          [
            ["Flat", "49.99", "50.01"],
            ["Long 3,000", "49.98", "50.00"],
          ],
        ) +
        `<p>A rule of thumb of ours: a cent per 3,000 shares held. If short, lean up. The spread stays 2 cents.</p>`,
      "Rule two: lean against your inventory. Inventory is the shares you hold: long if you own some, short if you owe some. Suppose the maker has bought three thousand ACME and is now long. It wants to sell, and has no wish to buy more. So it lowers both quotes by a cent, to 49.98 and 50.00. The offer is cheaper, so buyers are more likely to take it, and the bid is lower, so sellers are less likely to hit it. The spread stays two cents. One cent per three thousand shares is a rule of thumb of ours.",
    ),
    rule(
      "Widen when volatile",
      `<p>When the price jumps about, a fill is more likely to be followed by a move against you.</p>` +
        table(
          2,
          "Suppose the maker's spread.",
          ["Market", "Spread", "Earns on 1,000"],
          [
            ["Quiet", "2 cents", "$20"],
            ["Jumpy", "6 cents", "$60"],
          ],
        ) +
        `<p>Fewer fills, but each pays for a bigger risk.</p>`,
      "Rule three: widen when volatile. Volatile means the price moves a lot in a short time. Then a fill is more likely to be followed by a move against you, so the maker asks for more. Suppose ACME is quiet and the maker quotes a two cent spread, which pays twenty dollars on a thousand shares. In a jumpy hour it quotes six cents, which pays sixty. It will trade less often. But each trade has to pay for a bigger risk. If it kept the two cent spread, it would be selling insurance at the old price.",
    ),
    rule(
      "Hedge what you hold",
      `<p>The maker is long 3,000 ACME. It can sell something that moves with it, such as a futures contract on an index that includes ACME.</p>` +
        `<p>If the market falls, the loss on the shares is offset by the gain on the future.</p>` +
        `<p>A hedge covers the part of the risk that moves with the market, not news about ACME alone. It is a trade too, and pays its own spread.</p>`,
      "Rule four: hedge. The maker is long three thousand ACME, and would rather not wait for buyers. It can sell something that moves with ACME, such as a futures contract on a market index that includes it. If the whole market falls, the loss on the shares is offset by a gain on the future. A hedge covers only the part of the risk that moves with the market. News about ACME alone is still the maker's problem. And the hedge is a trade, so it pays its own spread.",
    ),
    rule(
      "Pull the quotes when you cannot see",
      `<p>A quote you cannot update is an offer to everyone who knows more than you.</p>` +
        steps([
          "Price feed late or stopped",
          "Scheduled news about to come out",
        ]) +
        `<p>Pulling costs the spread. Staying in can cost many times that.</p>` +
        `<p>A rule of thumb of ours: if you cannot say what your quotes should be, pull them.</p>` +
        `<p>A maker with a duty to quote, as registered makers on many exchanges have, widens as far as its venue allows instead.</p>`,
      "Rule five: pull your quotes when you cannot see. If your price feed is late or has stopped, you do not know fair value, and your standing quotes are an offer to everyone who does. The same goes just before scheduled news, when fair value is about to jump. Staying in can cost many times the spread you would have earned, as the last case shows. A registered market maker with a duty to quote cannot simply leave: it widens as far as its venue allows. Our rule of thumb for the rest: if you cannot say what your quotes should be, pull them.",
    ),

    example(
      "A trending day",
      `<p>Suppose ACME slides from 50.00 to 49.80 over the day. The maker quotes 1,000 each side, with no lean.</p>` +
        `<p>Sellers keep hitting the bid. By the close it has bought 4,000 shares at an average of 49.95, and sold none.</p>` +
        `<p>At 49.80 each is worth 15 cents less: $600 lost. A quiet round trip earns $20, so one day wipes out 30.</p>`,
      "Now the cases. Suppose ACME slides from fifty dollars to 49.80 over the day, and the maker quotes a thousand shares each side, with no lean. Sellers keep hitting the bid, and few buyers lift the offer. By the close, the maker has bought four thousand shares at an average of 49.95, and sold none. At 49.80, each share is worth fifteen cents less than it paid. That is six hundred dollars lost. A quiet round trip earns twenty dollars, so this one day wipes out thirty of them.",
    ),
    example(
      "The same day, with the rules",
      `<p>Now the maker leans, and widens as the day turns jumpy. Suppose it buys only 2,000 shares, at the same average, 49.95.</p>` +
        table(
          3,
          "The same day, at 49.80.",
          ["Day", "Bought", "Lost"],
          [
            ["No lean", "4,000", "$600"],
            ["Lean, widen", "2,000", "$300"],
          ],
        ) +
        `<p>It still loses. The rules limit the loss; they do not remove it.</p>`,
      "Now run the same day with the rules. The maker leans against its inventory, and widens as the day turns jumpy. Suppose that cuts its buying to two thousand shares, at the same average of 49.95. At 49.80 it has lost three hundred dollars, half as much. It still loses. A steady trend is a hard day for a maker, because the fills pile up on one side. The rules limit the loss. They do not remove it, and that is why the spread has to be wide enough to pay for such days.",
    ),
    example(
      "News with the quotes left in",
      `<p>Suppose ACME reports at 10:00, and fair value jumps from 50.00 to 51.00. The maker's offer, 1,000 shares at 50.01, is still in the book.</p>` +
        `<p>Buyers take it. Loss: 1,000 shares × 99 cents = $990, nearly 50 quiet round trips.</p>` +
        `<p>A maker that pulled its quotes at 9:59 earned nothing, and lost nothing.</p>`,
      "Last case. Suppose ACME announces results at ten o'clock, and fair value jumps from 50.00 to 51.00. The maker's offer, a thousand shares at 50.01, is still in the book. Buyers take it. The maker sold at 50.01 what is now worth 51.00, a loss of ninety nine cents a share, nine hundred and ninety dollars. At twenty dollars a round trip, that wipes out nearly fifty of them. A maker that pulled its quotes a minute earlier earned nothing, and lost nothing. Who gets to cancel first is the subject of session nine.",
    ),

    questionSlide({
      id: "ta8-one-sided",
      heading: "Sellers all morning",
      stem: "Through a quiet morning, ordinary investors happen to sell to a maker's bid three times as often as they buy from its offer. None of them knows anything the maker does not. Which risk is building?",
      options: [
        "Inventory",
        "Being picked off",
        "Hedge cost",
        "None: the spread covers it",
      ],
      answer: 0,
      why: "The fills are one-sided, so the maker holds more shares than it planned, while the price can move. Nobody here is better informed, so this is inventory, not being picked off.",
      say: "Through a quiet morning, ordinary investors happen to sell to a maker's bid three times as often as they buy from its offer. None of them knows anything the maker does not. Which risk is building? Tap the answer you think is right.",
      teaches: heading("Principle", "The spread pays for two risks"),
    }),
    questionSlide({
      id: "ta8-lean",
      heading: "Long 3,000",
      stem: "A maker is long 3,000 ACME and quotes 49.99 and 50.01. Using our rule of thumb, a cent lower per 3,000 held, where should it quote?",
      options: [
        "50.00 and 50.02",
        "49.98 and 50.02",
        "49.98 and 50.00",
        "49.99 and 50.01",
      ],
      answer: 2,
      why: "Leaning against a long position means lowering both quotes: bid 49.98, offer 50.00. The offer becomes likelier to sell, and the spread stays 2 cents. Raising them would make it buy more.",
      say: "A maker is long three thousand ACME and quotes 49.99 and 50.01. Using our rule of thumb, a cent lower per three thousand held, where should it quote? Tap the answer you think is right.",
      teaches: heading("Rules", "Lean against your inventory"),
    }),
    questionSlide({
      id: "ta8-widen",
      heading: "A jumpy hour",
      stem: "In a jumpy hour the maker widens its spread from 2 cents to 6. Other things equal, what does it get?",
      options: [
        "More fills, less per round trip",
        "Fewer fills, less per round trip",
        "More fills, more per round trip",
        "Fewer fills, more per round trip",
      ],
      answer: 3,
      why: "A wider spread is less attractive, so fewer traders take it. Each round trip that does happen pays 6 cents instead of 2, which is what covers the bigger risk of a jump.",
      say: "In a jumpy hour the maker widens its spread from 2 cents to 6. Other things equal, what does it get? Tap the answer you think is right.",
      teaches: heading("Rules", "Widen when volatile"),
    }),
    questionSlide({
      id: "ta8-frozen-feed",
      heading: "The feed freezes",
      stem: "A maker with no duty to quote sees its price feed freeze at 10:14, a minute before ACME's results are due. Its quotes are 49.99 and 50.01. What does the rule say?",
      options: [
        "Leave them in, as the spread is fair",
        "Cancel them until it can see again",
        "Lean them up a cent and keep quoting",
        "Double their size to earn more spread",
      ],
      answer: 1,
      why: "Without the feed it cannot say what fair value is, and the news may move it far. A standing quote is then an offer to anyone who knows more. Pulling costs a little spread; staying in can cost much more.",
      say: "A maker with no duty to quote sees its price feed freeze at fourteen minutes past ten, a minute before ACME's results are due. Its quotes are 49.99 and 50.01. What does the rule say? Tap the answer you think is right.",
      teaches: heading("Rules", "Pull the quotes when you cannot see"),
    }),
    questionSlide({
      id: "ta8-news-loss",
      heading: "The offer is hit",
      stem: "A maker offers 1,000 ACME at 50.01. News lifts fair value to 50.51 before it cancels, and the offer is hit. What is the loss, before fees?",
      options: ["10 dollars", "50 dollars", "500 dollars", "5,000 dollars"],
      answer: 2,
      why: "The maker sold at 50.01 what is now worth 50.51: 50 cents a share, so 1,000 times 50 cents is 500 dollars. At 20 dollars a quiet round trip, that is 25 of them.",
      say: "A maker offers a thousand ACME at 50.01. News lifts fair value to 50.51 before it cancels, and the offer is hit. What is the loss, before fees? Tap the answer you think is right.",
      teaches: heading("Cases", "News with the quotes left in"),
    }),
  ],
};

export default deck;
