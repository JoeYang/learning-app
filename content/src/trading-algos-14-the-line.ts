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
 * Session 14 of the trading algorithms course: the line an algo may not cross. Principle: an
 * order must be one you are willing to have filled, and orders placed to mislead are market
 * abuse, whoever or whatever placed them. Rules: spoofing and layering, wash trades, quote
 * stuffing, pushing the close, intent read from the pattern, and the firm answering for its
 * algo. Cases: United States v. Coscia (a conviction), Navinder Sarao (a charge), and a made-up
 * design that looks like layering by accident. Every real person, date and legal outcome is in
 * `trading-algos/sources-12-14.md`, in the words of its source.
 */

const SOURCE_CEA = `<span class="small">7 U.S.C. § 6c(a)(5)(C)</span>`;
const SOURCE_CEA_B = `<span class="small">7 U.S.C. § 6c(a)(5)(B)</span>`;
const SOURCE_7TH = `<span class="small">United States v. Coscia, Seventh Circuit, 2017</span>`;

const deck: DeckSource = {
  id: "trading-algos-14-the-line",
  version: 1,
  title: "The line: what an algo may not do",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 14 of 14. An order must be one you are willing to have filled: spoofing, wash trades and pushing the close; two US cases, and a design that only looks like layering. Incident facts are from the sources named.",
      "Welcome to session fourteen of fourteen, the last. We have asked what an order should do. This session asks what an algo may not do. We meet the rules on spoofing and other abuse, two real cases told in the words of their sources, and a made up design that only looks like layering. Five questions close the session.",
    ),

    principle(
      "An order is a message",
      `<p>An order you show is a message: someone will trade at this price and size.</p>` +
        `<p>Other traders, and their algos, act on it.</p>` +
        `<p>An order placed with no wish to trade is a false message. It moves others for your gain.</p>`,
      "This session is about where the line is. Every order you show is a message to the market: someone is ready to trade at this price and this size. Other traders, and their algos, act on that message. They move their own prices and their own orders in response. Session seven made the same point: every order you show is information. Now suppose the message is false, because you have no wish to trade. Then you are using other people's reactions to move the price for your own gain. That is what the rules forbid.",
    ),
    principle(
      "An order you would fill",
      `<p>${hl("An order must be one you are willing to have filled.")}</p>` +
        `<p>Cancelling later is normal, if the market moves. Placing an order you never meant to trade is not.</p>` +
        `<p>Our view: whoever or whatever places it, a program is no defence.</p>` +
        env(
          "note",
          `“orders placed in a spoofing scheme are never intended to be filled at all”<br>${SOURCE_7TH}`,
        ),
      "So here is the principle. An order must be one you are willing to have filled. You may cancel it later, if the market moves or the news changes. That is normal. What you may not do is place an order you never meant to trade. The Seventh Circuit, in the Coscia case you will meet, drew the line this way: legal trades are cancelled only after some later condition, while orders placed in a spoofing scheme are never intended to be filled at all. And our view is that it makes no difference whether a person or a program placed the order.",
    ),

    rule(
      "Spoofing and layering",
      `<p>The US futures statute on ${hl("spoofing")}:</p>` +
        env(
          "definition",
          `“is, is of the character of, or is commonly known to the trade as, ‘spoofing’ (bidding or offering with the intent to cancel the bid or offer before execution)”<br>${SOURCE_CEA}`,
        ) +
        `<p>${hl("Layering")} is the same at several price levels: a stack of large orders on one side, none meant to trade, usually to help a real order on the other side fill.</p>`,
      "The first rule is spoofing and layering. The US statute on futures makes it unlawful to engage in trading that is, is of the character of, or is commonly known to the trade as, spoofing, and it defines the word in brackets: bidding or offering with the intent to cancel the bid or offer before execution. A bid is an order to buy, and an offer is an order to sell. Layering is the same idea at several price levels: a stack of large orders on one side, usually to help a real order on the other side fill. What matters is the intent at the moment of placing.",
    ),
    rule(
      "Wash trades",
      `<p>${hl("A wash trade")}: you trade with yourself. You are on both sides, so nothing really changes hands.</p>` +
        `<p>It prints volume that nobody truly traded, and others read volume as interest.</p>` +
        `<p>The US futures statute makes the “wash sale” unlawful (7 U.S.C. § 6c(a)(1) and (2)).</p>`,
      "The second rule: wash trades. A wash trade is a trade with yourself. You are on both sides, so nothing really changes hands. It prints volume that nobody truly traded, and traders and algos read volume as a sign of interest. The US futures statute makes the wash sale unlawful, and on most markets some form of the same ban exists. Two of a firm's algos can also trade with each other by accident, a self-match. Venues watch for it, and whether it is a wash trade turns on intent. Preventing it is a job for risk controls, a different course.",
    ),
    rule(
      "Quote stuffing",
      `<p>${hl("Quote stuffing")}: bursts of orders and cancels, sent to clog others' data feeds or to hide what you are doing.</p>` +
        `<p>Cancelling is normal: market makers cancel and re-quote all day.</p>` +
        `<p>Our reading: for abuse, the test is what the burst is for. Many venues also cap message rates, whatever the purpose.</p>`,
      "The third rule: quote stuffing. It means sending bursts of orders and cancels, not to trade, but to clog other people's data feeds, or to hide what you are really doing. Cancelling in itself is normal. Market makers, from session eight, cancel and re-quote all day. Our reading: for abuse, the test is what the burst is for, and a burst with no trading purpose, whose only effect is to slow or confuse others, is on the wrong side of the line. Many venues also cap message rates, whatever the purpose. As with spoofing, purpose is judged from the pattern.",
    ),
    rule(
      "Pushing the close",
      `<p>Funds, benchmarks and many products are priced off the close, so someone may try to push it.</p>` +
        `<p>The US futures statute makes unlawful trading that “demonstrates intentional or reckless disregard for the orderly execution of transactions during the closing period”.</p>` +
        `<p>${SOURCE_CEA_B}. Under this US futures provision, reckless is enough.</p>`,
      "The fourth rule: pushing the close. The closing price is the reference for many things: fund valuations, benchmarks, and many products. So anyone who can nudge it has a reason to try. The US futures statute makes unlawful trading that demonstrates intentional or reckless disregard for the orderly execution of transactions during the closing period. Under this provision, reckless is enough. Our guidance: a plan that sends a big order into the last minute with no care for what it does to the price is not safe just because nobody meant harm.",
    ),
    rule(
      "Intent from the pattern",
      `<p>No one can read a mind, and one cancelled order proves nothing. So intent is read from the pattern:</p>` +
        steps([
          "How big the orders are, against those that trade",
          "How fast they are cancelled, and why",
          "What the program was built to do",
        ]),
      "The fifth rule: intent is read from the pattern. Nobody can read a mind, and one cancelled order proves nothing, since honest orders are cancelled too. So investigators and courts look at the pattern. How big are the orders you show, against the ones that actually trade? How soon are they cancelled, and what triggers the cancel? What was the program built to do, and what do the design and the code say? A design that cancels when an order is about to be filled reads very differently from one that cancels when the market moves.",
    ),
    rule(
      "The firm answers",
      `<p>An algo is not a person. The US futures statute makes an agent's act the firm's:</p>` +
        env(
          "definition",
          `An agent's act “within the scope of his employment or office shall be deemed the act, omission, or failure of such individual, association, partnership, corporation, or trust”<br><span class="small">7 U.S.C. § 2(a)(1)(B)</span>`,
        ) +
        `<p>Our reading: an algo's orders are its firm's orders. Keep the reason for every cancel rule on record.</p>`,
      "The sixth rule: the firm answers for its algo. An algo is not a person, so it cannot be the one who answers. Under the US futures statute, the act of an agent acting within the scope of his employment or office is deemed the act of the corporation too. Our reading is that an algo's orders are the orders of the firm that runs it, and the people who knowingly built or ran it for that purpose answer too. So keep design reviews, and a record of why each cancel rule exists. They are your evidence.",
    ),

    example(
      "United States v. Coscia",
      `<p>Michael Coscia: convicted by a federal jury in 2015 on all 12 charges, six of spoofing. The FBI: “the first-ever federal prosecution for spoofing under the 2010 law”.</p>` +
        table(
          1,
          "ICE alone, per its compliance director, August to October 2011.",
          ["Orders", "Placed", "Traded"],
          [
            ["Large", "24,814", "0.5%"],
            ["Small", "6,782", "about 52%"],
          ],
        ) +
        env(
          "note",
          `His program cancelled large orders after a set time or a fill: “these parameters clearly indicate an intent to cancel”<br>${SOURCE_7TH}`,
        ),
      "Now the cases. In November 2015 a federal jury convicted Michael Coscia on all twelve charges, six of spoofing and six of commodities fraud. The FBI calls it the first ever federal prosecution for spoofing under the 2010 law. A compliance director testified about one exchange alone: from August to October 2011 Coscia placed about twenty five thousand large orders and traded on half of one percent, while about half his small orders filled. His program cancelled large orders after a set time, or when his small orders or a large one filled. The Seventh Circuit upheld the conviction in 2017: those rules, with his trading record, showed an intent to cancel.",
    ),
    example(
      "Navinder Sarao",
      `<p>21 April 2015: the CFTC announced a civil action charging Navinder Singh Sarao and his company with price manipulation and spoofing in E-mini S&amp;P 500 futures. A criminal complaint (11 February 2015) charged him with manipulation, attempted manipulation, spoofing and wire fraud.</p>` +
        `<p>The CFTC alleges layering on over 400 trading days, including 6 May 2010.</p>` +
        `<p>November 2016: he pleaded guilty to one count of spoofing and one of wire fraud, and admitted the CFTC's allegations in a consent order.</p>`,
      "Our second case ends with a plea. On the twenty first of April 2015 the CFTC announced a civil action charging Navinder Singh Sarao and his company with price manipulation and spoofing in E mini S and P five hundred futures. A criminal complaint of the eleventh of February 2015 charged him with manipulation, attempted manipulation, spoofing and wire fraud. The CFTC alleges layering of large sell orders, mostly cancelled, on over four hundred trading days, including the sixth of May 2010. Charges are allegations. In November 2016 Sarao pleaded guilty to one count of spoofing and one of wire fraud, and admitted the CFTC's allegations in a consent order.",
    ),
    example(
      "A lookalike, by accident",
      env(
        "example",
        "Suppose ACME's buy algo rests bids of 5,000 at 49.99, 49.98 and 49.97. As the price ticks up, it cancels all three in 30 milliseconds and re-posts higher. Another algo of the same firm, on another order, sells 1,000 at the offer.",
        { number: 1 },
      ) +
        `<p>It looks like layering. The difference is intent: each bid was meant to trade, and a price move set off the cancel.</p>` +
        `<p>Our guidance: log why each cancel rule exists.</p>`,
      "A last case, made up. Suppose ACME's buy algo rests bids of five thousand shares at three price levels. As the price ticks up, it cancels all three within thirty milliseconds and re-posts higher. Meanwhile another algo of the same firm, working a different order, sells a thousand shares at the offer. On a chart, that is a stack of bids, cancelled in a blink, with a sale on the other side. It looks like layering. The difference is intent: each bid was meant to trade, and a price move set off the cancel. Our guidance: record why each cancel rule exists.",
    ),

    questionSlide({
      id: "ta14-over-the-line",
      heading: "Which cancel is over the line?",
      stem: "An ACME algo places a large buy order and then cancels it. In which case is it over the line?",
      options: [
        "News broke, so it cancelled",
        "The price moved away, so it cancelled",
        "It sat unfilled all day, then expired",
        "It was never meant to trade",
      ],
      answer: 3,
      why: "An order must be one you are willing to have filled. Cancelling because the market moved is normal. An order placed with no wish to trade is a false message, and that is the line.",
      say: "An ACME algo places a large buy order and then cancels it. In which case is it over the line? Tap the answer you think is right.",
      teaches: heading("Principle", "An order you would fill"),
    }),
    questionSlide({
      id: "ta14-pattern",
      heading: "Reading the pattern",
      stem: "An algo's large orders almost never trade, while its small orders on the other side often do. What does the rule say about intent?",
      options: [
        "Only a confession can show intent",
        "The pattern can show intent",
        "The firm's size shows intent",
        "Intent matters only for a person",
      ],
      answer: 1,
      why: "No one can read a mind, so intent is read from the pattern: how big the orders are against those that trade, how fast they are cancelled, and what the program was built to do.",
      say: "An algo's large orders almost never trade, while its small orders on the other side often do. What does the rule say about intent? Tap the answer you think is right.",
      teaches: heading("Rules", "Intent from the pattern"),
    }),
    questionSlide({
      id: "ta14-who-answers",
      heading: "Who answers for the algo?",
      stem: "A firm's algo sends spoofing-pattern orders in a futures contract. A coder says the algo did it alone. Who answers, on our reading of US futures law?",
      options: [
        "The firm, and those who ran it",
        "Only the algo itself",
        "Nobody, as no person placed them",
        "The exchange that matched them",
      ],
      answer: 0,
      why: "The statute deems an agent's act, within the scope of employment, to be the firm's act too. On our reading, an algo's orders are its firm's orders, and people who ran it with that intent answer as well.",
      say: "A firm's algo sends spoofing pattern orders in a futures contract. A coder says the algo did it alone. Who answers, on our reading of US futures law? Tap the answer you think is right.",
      teaches: heading("Rules", "The firm answers"),
    }),
    questionSlide({
      id: "ta14-coscia-intent",
      heading: "Proving the intent to cancel",
      stem: "Suppose a program cancels its large orders after a set time, when its small orders fill, or when a large order fills. On the Coscia court's reasoning, what do these rules show?",
      options: [
        "Normal cancels after a price move",
        "A wish to be filled",
        "An intent to cancel",
        "Nothing: only words show intent",
      ],
      answer: 2,
      why: "The court read Coscia's cancel rules, together, as clearly indicating an intent to cancel, and said his actual trading record further supported it. Rules built to cancel before a fill show it; they do not need a confession.",
      say: "Suppose a program cancels its large orders after a set time, when its small orders fill, or when a large order fills. On the Coscia court's reasoning, what do these rules show? Tap the answer you think is right.",
      teaches: heading("Cases", "United States v. Coscia"),
    }),
    questionSlide({
      id: "ta14-lookalike",
      heading: "Layering, or only a lookalike?",
      stem: "ACME's buy algo stacks three bids and cancels them in 30 milliseconds as the price ticks up. What separates it from layering?",
      options: [
        "Its orders are smaller than Coscia's",
        "An algo placed them, not a person",
        "Each bid was meant to trade",
      ],
      answer: 2,
      why: "The line is intent: an order you are willing to have filled. The algo wanted each bid to trade, and a price move set off the cancel. Who or what placed the orders does not change that.",
      say: "ACME's buy algo stacks three bids and cancels them in thirty milliseconds as the price ticks up. What separates it from layering? Tap the answer you think is right.",
      teaches: heading("Cases", "A lookalike, by accident"),
    }),
  ],
};

export default deck;
