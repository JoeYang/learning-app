import {
  env,
  figure,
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
} from "./trading-controls/common";

/**
 * Session 3 of the Trading system controls course: checks on each order. Principle: every order
 * passes hard limits before it leaves, and nothing may go around them. Rules: price collars, caps
 * on size and value, permissions, hard blocks and soft warnings, and a stale reference price.
 * Cases: the bad morning, where every order passes, and the control design of Citigroup on 2 May
 * 2022 (session 10 owns what the trader saw and did). Every fact is in
 * `trading-controls/sources-01-03.md`.
 */

const SOURCE_CI = `<span class="small">FCA final notice on Citigroup, 17 May 2024</span>`;

/** A collar of 5 percent around a reference of $50.00: the band that is accepted, and the rest. */
const COLLAR = `<svg viewBox="0 0 360 104" width="360" role="img" aria-label="A price line. The reference price is 50 dollars. The band from 47.50 to 52.50 dollars is accepted. Prices outside the band are rejected.">
<line class="line" x1="10" y1="56" x2="350" y2="56"/>
<rect class="part on" x="100" y="40" width="160" height="32"/>
<line class="heavy" x1="100" y1="34" x2="100" y2="78"/>
<line class="heavy" x1="260" y1="34" x2="260" y2="78"/>
<line class="line" x1="180" y1="34" x2="180" y2="78"/>
<text x="55" y="48" text-anchor="middle">rejected</text>
<text x="140" y="61" text-anchor="middle">accepted</text>
<text x="305" y="48" text-anchor="middle">rejected</text>
<text x="180" y="28" text-anchor="middle">reference</text>
<text x="100" y="98" text-anchor="middle">$47.50</text>
<text x="180" y="98" text-anchor="middle">$50.00</text>
<text x="260" y="98" text-anchor="middle">$52.50</text>
</svg>`;

const deck: DeckSource = {
  id: "trading-controls-03-order-checks",
  version: 1,
  title: "Checks on each order",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 3 of 13. The checks each order meets before it leaves: price collars, caps on size and value, permissions, hard blocks and soft warnings, and a stale reference price. One precedent: Citigroup, 2022. Incident facts are from the sources named.",
      "Welcome to session three of thirteen, on checks on each order. The principle: every order passes hard limits before it leaves, and nothing may go around them. Then five rules: price collars, caps on size and value, permissions, hard blocks against soft warnings, and the stale reference price. Then the bad morning, and one real case, Citigroup in 2022, where we look at how the controls were designed. Five questions close the session.",
    ),

    principle(
      "The order is the last gate",
      `<p>An order is where a mistake leaves the building. A check on one order is cheap: a few numbers, a yes or no.</p>` +
        env(
          "note",
          `The UK regulator, the FCA, wants “suitable and robust pre trade controls”, applied “before orders are created in algorithmic trading systems”.<br>${SOURCE_CI}`,
        ),
      "Why check each order? Because the order is where a mistake leaves the building. Before it leaves, a check costs very little: a few numbers, and a yes or no. After it leaves, you are into cancelling, and into losses. The UK regulator, the FCA, wrote in its final notice on Citigroup that trading systems need suitable and robust pre trade controls, to reduce potential trading risks before orders are created. Pre trade means before the order goes. That is the cheapest place to stop a mistake, so we start there.",
    ),
    principle(
      "No way around the checks",
      env(
        "theorem",
        "Every order passes hard limits before it leaves, and nothing may go around them.",
        { label: "Principle" },
      ) +
        `<p>The manual ticket, the batch file, the test tool, the new desk: a route that skips the checks is a hole in them.</p>` +
        `<p class="small">The principle of this course.</p>`,
      "Here is the principle. Every order passes hard limits before it leaves, and nothing may go around them. A hard limit is one that cannot be overridden. And think of every route into the market: the algo, the manual ticket, the file of orders uploaded at the start of the day, the test tool, the new desk set up last month. A check that covers some of the routes is a check that the others avoid. So the checks belong at the place every order must pass, and the question to ask of any route is: does it pass them?",
    ),

    rule(
      "Price collars",
      figure(COLLAR, 1, "A 5 percent collar around a $50.00 reference.") +
        `<p>A collar rejects an order priced too far from a reference price, such as the last trade. Suppose ACME, a made-up stock, has a 5 percent collar on both sides.</p>`,
      "First check, the price collar. A collar compares an order's price with a reference price, such as the last trade, and rejects an order that is too far away. Suppose the collar on ACME, a made-up stock, is five percent around fifty dollars, on both sides. A price above fifty-two fifty is rejected, and so is a price below forty-seven fifty. Some venues check only the side that would trade through. The slipped decimal from session two, five dollars in place of fifty, never leaves. A collar is only as good as the price it measures against, and we come back to that.",
    ),
    rule(
      "Caps on size and value",
      `<p><b>Size cap</b>: most shares in one order. ACME: 5,000.</p>` +
        `<p><b>Value cap</b>: most dollars in one order. ACME: $250,000.</p>` +
        env(
          "example",
          "Suppose 4,000 ACME at $50.00 is $200,000: both caps pass it. Typed at $500.00 it is $2,000,000: only the value cap stops it.",
        ) +
        `<p class="small">Our guidance: set caps near normal use, not near the biggest number the system can hold.</p>`,
      "The second check is the cap, in two kinds. A size cap limits the shares in one order: for ACME, five thousand. A value cap limits the dollars in one order: for ACME, two hundred fifty thousand, which is five thousand shares at fifty dollars. They are different checks, because they catch different mistakes. Suppose four thousand ACME at fifty dollars is two hundred thousand dollars: both caps pass it. Typed at five hundred dollars it is two million dollars, and only the value cap stops it. Our guidance: set caps near normal use, not near the biggest number the system can hold.",
    ),
    rule(
      "Permissions",
      `<p>Is this trader, or this algo, allowed this symbol? Each has a list: symbols, often sides and markets too. Anything else is rejected.</p>` +
        env(
          "example",
          "Suppose a trader approved for ACME sends an order in ACMF, a different stock one letter away. It is not on the list. Rejected.",
        ) +
        `<p class="small">A list can also hold stocks the firm must not trade at all.</p>`,
      "The third check is permission: is this trader, or this algo, allowed this symbol? Each one has a list, of symbols, and often of sides and markets too. Anything not on the list is rejected. Suppose a trader approved for ACME sends an order in ACMF, a different stock one letter away. ACMF is not on the list, so the order is rejected. This is among the cheapest checks there is, and it catches the wrong symbol from session two. A list can also hold the stocks the firm must not trade at all.",
    ),
    rule(
      "Hard block, soft warning",
      `<p><b>Hard block</b>: “operational trading limits that cannot be overridden by individual traders”.</p>` +
        `<p><b>Soft block</b>, a warning: soft blocks “by their design could be overridden”.</p>` +
        `<p>Our guidance: hard for what no order should ever pass. Soft for a prompt that asks if you are sure. A warning that can be clicked away is a prompt, not a barrier.</p>` +
        SOURCE_CI,
      "The fourth rule: a hard block and a soft warning are different controls. The FCA's final notice defines hard blocks as operational trading limits that cannot be overridden by individual traders. Of soft blocks it says that, by their design, they could be overridden. Our guidance: make a limit hard when no order should ever pass it. Use a soft one for an are you sure prompt. A warning that can be clicked away is a prompt, not a barrier. So do not count a soft warning as a limit when you add up what protects you.",
    ),
    rule(
      "A stale reference price",
      `<p>A collar needs a reference price. If it is old, the check is wrong both ways.</p>` +
        env(
          "example",
          "Suppose the reference froze at $50.00 and ACME now trades at $44.00. The collar still allows $47.50 to $52.50. A buy at $52.00 passes: about 18 percent over the market. A fair sell at $44.50 is rejected.",
        ) +
        `<p class="small">Our guidance: fail closed if the reference is too old.</p>`,
      "The fifth rule: a stale reference price makes the check wrong. A collar is only as good as its reference. Suppose the reference froze at fifty dollars, and ACME now trades at forty-four. The collar still allows forty-seven fifty to fifty-two fifty. A buy at fifty-two dollars passes, though that is about eighteen percent over the market. And a fair sell at forty-four fifty is rejected. So the check is wrong in both directions. Our guidance, as in session one: if the reference is older than a set age, fail closed.",
    ),

    example(
      "The bad morning: every order passes",
      table(
        1,
        "Each order of the bad morning meets the checks.",
        ["Check", "Each order"],
        [
          ["Size cap: 5,000 shares", "500: passes"],
          ["Value cap: $250,000", "$25,000: passes"],
          ["Collar: $47.50 to $52.50", "market order: suppose it passes"],
          ["Allowed symbol", "ACME: passes"],
        ],
      ) +
        `<p>All 2,400 orders of the first minute pass: 1,200,000 shares, about $60 million. Each check reads one order. None sees the total.</p>` +
        `<p class="small">Suppose the gateway measures against the last trade, which rises with the buying.</p>`,
      "Now the cases. In the bad morning, every order meets the checks of this session. Five hundred shares is under the five thousand share cap. Twenty-five thousand dollars is under the two hundred fifty thousand dollar cap. The orders are market orders; suppose the gateway measures them against the last trade, which rises with the buying, so the collar moves with them. And ACME is on the list. So all two thousand four hundred orders of the first minute pass: one million two hundred thousand shares, about sixty million dollars. Each check reads one order. None of them can see the total, which is why session four exists.",
    ),
    example(
      "Citigroup, 2022: meant and entered",
      `<p><b>2 May 2022</b>. <b>Meant</b>: sell a basket of equities worth US$58 million.</p>` +
        `<p><b>Entered</b>: a basket worth US$444 billion, 349 stocks. The value went into the unit quantity field, not the notional value field.</p>` +
        `<p>US$1.4 billion of sell orders were executed. Loss to the firm: US$48 million.</p>` +
        `<p class="small">FCA final notice, 17 May 2024: a financial penalty of £27,766,200.</p>`,
      "Now the real precedent: Citigroup, 2 May 2022. The FCA's final notice says a trader at Citigroup Global Markets Limited meant to sell a basket of equities worth fifty-eight million dollars. The value went into the unit quantity field, not the notional value field. The basket loaded was worth four hundred forty-four billion dollars, in 349 stocks. That is more than seven thousand times what was meant. In the end, one point four billion dollars of sell orders were executed, and the firm lost forty-eight million. Session ten tells what the trader saw and did.",
    ),
    example(
      "Citigroup, 2022: hard and soft",
      `<p><b>Hard</b>: an item over US$2bn, or 200 million shares. These stopped US$248bn of the US$444bn.</p>` +
        `<p><b>Soft</b>, among others: a basket over US$100m, an item over US$50m. Soft blocks “by their design could be overridden”.</p>` +
        `<p><b>Missing</b>: two hard blocks. The main one: a limit on the basket's total. The FCA: with it, “the trading incident would not have occurred”. New York had one since May 2013. The other: a cap against average daily volume.</p>`,
      "In the FCA's account, hard blocks cancelled any order item over two billion dollars or two hundred million shares, and stopped two hundred forty-eight billion dollars of the basket. Soft blocks, among them a basket over one hundred million dollars, by their design could be overridden. And two hard blocks were missing. The main one was a limit on the basket's total value, which the New York desk had had since May 2013; the FCA said that with it, the incident would not have occurred. The other was a cap against the stock's average daily volume. The two billion limit was also set too high to be effective.",
    ),

    questionSlide({
      id: "tc3-collar-reject",
      heading: "Which order is rejected?",
      stem: "A collar of 5 percent around a reference price of $50.00 rejects any price outside its band. Which of these orders does it reject?",
      options: [
        "Sell at $48.00",
        "Buy at $53.00",
        "Buy at $52.00",
        "Sell at $50.50",
      ],
      answer: 1,
      why: "The band is $47.50 to $52.50. A buy at $53.00 is above it, so it is rejected. A sell at $48.00, a buy at $52.00 and a sell at $50.50 are all inside the band.",
      say: "A collar of five percent around a reference price of fifty dollars rejects any price outside its band. Which of these orders does it reject? Tap the answer you think is right.",
      teaches: heading("Rules", "Price collars"),
    }),
    questionSlide({
      id: "tc3-price-typo",
      heading: "A slipped price",
      stem: "Caps: 5,000 shares and $250,000 an order. A trader means 4,000 ACME at $50.00 but types $500.00. Which cap stops the order?",
      options: [
        "The size cap alone",
        "Both caps together",
        "Neither cap",
        "The value cap",
      ],
      answer: 3,
      why: "4,000 shares is under the 5,000 size cap. But 4,000 shares at $500.00 is $2,000,000, over the $250,000 value cap. Only the value cap stops it.",
      say: "Caps: five thousand shares and two hundred fifty thousand dollars an order. A trader means four thousand ACME at fifty dollars but types five hundred dollars. Which cap stops the order? Tap the answer you think is right.",
      teaches: heading("Rules", "Caps on size and value"),
    }),
    questionSlide({
      id: "tc3-frozen-reference",
      heading: "The frozen reference",
      stem: "A 5 percent collar uses a reference price that froze at $50.00. ACME now trades at $44.00. A buy at $52.00 arrives. What does the check do?",
      options: [
        "Accepts it: inside the stale collar",
        "Rejects it: far above the market",
        "Rejects it: the collar follows the market",
        "Accepts it: $52.00 is a fair price",
      ],
      answer: 0,
      why: "The collar still runs from $47.50 to $52.50, so $52.00 passes, though it is about 18 percent over the market. The stale reference made the check wrong.",
      say: "A five percent collar uses a reference price that froze at fifty dollars. ACME now trades at forty-four dollars. A buy at fifty-two dollars arrives. What does the check do? Tap the answer you think is right.",
      teaches: heading("Rules", "A stale reference price"),
    }),
    questionSlide({
      id: "tc3-one-order-at-a-time",
      heading: "All pass",
      stem: "In the bad morning, every order meets all the checks of this session. Why can none of them stop it?",
      options: [
        "The orders are priced outside the collar",
        "ACME is missing from the trader's list",
        "They read one order, not the total",
        "The size cap is set at only 50 shares",
      ],
      answer: 2,
      why: "Each order is 500 shares and $25,000, a market order in an allowed symbol. Suppose the collar moves with the last trade. Every check passes it. A check that reads one order cannot see the sum of 2,400 of them.",
      say: "In the bad morning, every order meets all the checks of this session. Why can none of them stop it? Tap the answer you think is right.",
      teaches: heading("Cases", "The bad morning: every order passes"),
    }),
    questionSlide({
      id: "tc3-missing-block",
      heading: "The missing block",
      stem: "The FCA's final notice names the main missing control, one that would have cancelled the whole basket. Which one?",
      options: [
        "A soft warning on every order item",
        "A price collar on every order item",
        "A hard block on the basket total",
        "A cap on orders each second",
      ],
      answer: 2,
      why: "The notice says: “The main absence was a notional basket-level limit in the form of a hard block”. It would have cancelled all the orders. The New York desk had one; the desk in this case did not.",
      say: "The FCA's final notice names the main missing control, one that would have cancelled the whole basket. Which one? Tap the answer you think is right.",
      teaches: heading("Cases", "Citigroup, 2022: hard and soft"),
    }),
  ],
};

export default deck;
