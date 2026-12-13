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
} from "./trading-controls/common";

/**
 * Session 4 of the trading controls course: limits on the sum. Principle: each order can be fine
 * and the total fatal, so count what you hold plus everything still open. Rules: net and gross
 * positions, open-order exposure, a loss limit for the day, a limit at every level, and a check
 * that counts everything on every order. Cases: the bad morning, where the 50,000-share limit
 * trips after 100 orders, and Goldman Sachs, 20 August 2013. Every fact is in
 * `trading-controls/sources-04-06.md`.
 */

const SOURCE_GS = `<span class="small">SEC order on Goldman Sachs, 2015</span>`;
const SOURCE_GS2 = `<span class="small">SEC order and press release, 2015</span>`;

const deck: DeckSource = {
  id: "trading-controls-04-sum-limits",
  version: 1,
  title: "Limits on the sum",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 4 of 13. Every order can be fine and the total fatal: limits on positions, open orders and losses, and the Goldman Sachs options orders of 2013. Incident facts are from the sources named.",
      "Welcome to session four of thirteen, on limits on the sum. Session three checked each order one at a time. This session asks what happens when every order is fine and the total is not. First the principle, then the rules for counting, then two cases: the bad morning, and Goldman Sachs in 2013. Five questions close the session.",
    ),

    principle(
      "Fine one by one",
      `<p>A check on one order sees one order. It cannot see the orders before it.</p>` +
        env(
          "example",
          "Suppose ACME, a made-up stock at about 50 dollars. At 9:30:00 a fault sends a buy for 500 shares, 40 times a second. The per-order limit is 5,000 shares, so every order passes.",
          { number: 1 },
        ) +
        `<p>Forty orders a second is 20,000 shares, about 1 million dollars, every second.</p>`,
      "Here is the problem this session solves. Every control so far looks at one order at a time. Suppose a fault on the bad morning sends the same buy order, 500 shares of ACME, forty times a second. ACME is a made-up stock, about fifty dollars a share. Each order is a tenth of the 5,000 share limit, so each one passes. But forty orders a second is 20,000 shares a second, about a million dollars a second. After one minute the desk has bought 1,200,000 shares, about sixty million dollars.",
    ),
    principle(
      "Count the total",
      `<p>The fault broke no rule about one order. It broke a rule nobody had written: how much is too much, all together.</p>` +
        `<p>${hl("Count what you hold, plus everything still open, and limit that total.")}</p>` +
        `<p class="small">The total is what the firm can lose. The single order is only how it got there.</p>`,
      "So here is the principle. Each order can be fine, and the total fatal. The fault broke no rule about a single order. It broke a rule that nobody had written down, about how much is too much, all together. So the control must keep a running total: what you hold, plus everything still open, and refuse the order that would push the total over a limit. The total is what the firm can lose. The single order is only how the firm got there.",
    ),

    rule(
      "Net and gross",
      table(
        1,
        "Two ways to count a book.",
        ["Count", "How it is made"],
        [
          ["Net", "long minus short"],
          ["Gross", "long plus short"],
        ],
      ) +
        `<p>Suppose the desk is long 2 million dollars of stocks and short 2 million. Net is zero. Gross is 4 million.</p>` +
        `<p>A zero net can hide a large book. Limit both.</p>`,
      "The first rule is the position limit, and it comes in two counts. The net position is what you hold long, minus what you hold short. The gross position is long plus short, the full size of the book. Suppose the desk is long two million dollars of stocks and short two million dollars of others. The net is zero, which looks safe. The gross is four million. If the two sides stop moving together, both can lose at once. So net shows the one-way bet, gross shows the size, and you limit both.",
    ),
    rule(
      "Open orders count too",
      `<p>An open order is a position that has not happened yet. Count the worst case: every open buy fills.</p>` +
        env(
          "example",
          "Suppose the limit is 50,000. The desk holds 30,000, with 18,000 of buys open. A new buy of 5,000: 30,000 + 18,000 + 5,000 = 53,000. Reject.",
          { number: 2 },
        ) +
        `<p>Our rule: open sells give no credit. They may never fill.</p>`,
      "The second rule: count the orders that are still open. An open order is a position that has not happened yet, and fills come back after the orders that caused them, so a limit that counts only fills is looking at the past. Count the worst case, as if every open buy fills. Suppose the limit is 50,000 shares. The desk holds 30,000 and has 18,000 of buys working. A new buy for 5,000 would make 53,000 in the worst case, so it is rejected. Our rule: open sells give no credit, because they may never fill.",
    ),
    rule(
      "A loss limit for the day",
      `<p>A size limit cannot see a loss on a position inside it. A loss limit can: at a set loss for the day, stop taking new risk.</p>` +
        env(
          "example",
          "Suppose the limit is 100,000 dollars. The desk holds 40,000 ACME shares and the price falls 3 dollars: a loss of 120,000. Stop.",
          { number: 3 },
        ) +
        `<p>Count what is held at today's price, not only what is sold.</p>`,
      "The third rule is a loss limit for the day. A size limit says how much you may hold. It says nothing about a price that moves against a position inside the limit. A loss limit does. When the day's loss reaches a set amount, the desk stops taking new risk. Suppose the limit is a hundred thousand dollars. The desk holds 40,000 ACME shares and the price falls three dollars. The loss is 120,000 dollars, so the limit is passed. Count what you still hold at today's price, not only what you have sold.",
    ),
    rule(
      "A limit at every level",
      table(
        2,
        "Each level stops a different pile-up.",
        ["Level", "What it stops"],
        [
          ["Symbol", "one stock piling up"],
          ["Trader or program", "one person's or one strategy's total"],
          ["Desk", "one team's total"],
          ["Firm", "all desks added up"],
        ],
      ) +
        `<p>Each inner limit is smaller, but together they add up to more than the outer one. So every desk can be inside its limit while the firm is not.</p>`,
      "The fourth rule: put a limit at every level. A limit per symbol stops one stock piling up. A limit per trader or per program stops one person, or one strategy, from running away. A desk limit caps a team. And a firm limit adds up all the desks. Each inner limit is smaller than the outer one, but together they add up to more. So every desk can be inside its own limit while the firm as a whole is not, and only the firm count sees the sum.",
    ),
    rule(
      "Count everything, on every order",
      `<p>Our guidance: a limit protects only if it:</p>` +
        steps([
          "counts all the flow: every desk, every system, every open order",
          "updates on each order, not on a timer",
          "blocks the order itself, with no one to call",
        ]) +
        `<p>A count refreshed on a timer is a report, not a limit.</p>`,
      "The last rule is about how the limit is built, because a limit can exist and still not work. It has to count all the flow: every desk, every system, every open order. An order from a system that is not counted is one the limit cannot see. It has to update on each order, because a count refreshed on a timer is a report, not a limit. And it has to block the order by itself, because no person is fast enough. The cost is a small check on every order, so keep the counts in memory.",
    ),

    example(
      "The bad morning: the limit trips",
      table(
        3,
        "The fault, counted.",
        ["After", "Shares", "Dollars"],
        [
          ["1 second", "20,000", "1 million"],
          ["2.5 seconds", "<b>50,000</b>", "<b>2.5 million</b>"],
          ["1 minute", "1,200,000", "60 million"],
        ],
      ) +
        `<p>The limit is 50,000 shares, 100 orders of 500. Order 101 is rejected at 2.5 seconds: 2.5 million dollars at risk, not 60 million.</p>` +
        `<p>Cost on a normal day: a check on each order, and no rejects while the desk stays under 50,000 shares, 1.25 percent of ACME's 4,000,000-share day.</p>`,
      "Now the bad morning, with the limit in place. The desk's limit is 50,000 shares. The fault sends 500 shares at a time, so 100 orders reach 50,000 shares, and order 101 is rejected. At forty orders a second, that is two and a half seconds in. The desk holds about two and a half million dollars, not sixty million: twenty four times less. On a normal day the limit costs a check on each order, and no rejects while the desk stays under 50,000 shares, which is 1.25 percent of the 4,000,000 shares ACME trades in a day.",
    ),
    example(
      "Goldman Sachs, 2013: the orders",
      `<p><b>How</b>: on 20 August 2013 a router configuration error coded the firm’s contingent orders (“axes”), with a placeholder price of $1, as live orders. So “thousands of $1.00 limit orders” reached the exchanges before the open.</p>` +
        `<p><b>What failed</b>: a pre-market price check that passed $1, and rate breakers that staff lifted (sessions 3 and 5).</p>` +
        `<p><b>The result</b>: about 1.5 million options contracts executed. Potential loss $500 million; actual loss about $38 million.</p>${SOURCE_GS}`,
      "Our first precedent is Goldman Sachs, on the twentieth of August, 2013. The SEC's order says a configuration error in an options order router coded the firm's contingent orders, called axes, as live orders. They carried a placeholder price of one dollar, and were meant to stay in the matching engine. Thousands of them went to the exchanges before the open. What failed: a pre-market price check that let a dollar through, and rate breakers that staff lifted. About 1.5 million contracts executed. The potential loss was 500 million dollars; the actual loss about 38 million.",
    ),
    example(
      "Goldman Sachs: the total-exposure control",
      `<p>The press release calls it “a separate failure that did not relate to the trading incident”. Goldman’s check on its capital threshold:</p>` +
        steps([
          "counted orders and executions only every 30 minutes",
          "had no automated step to stop new orders",
          "left out some business units’ flow and some open orders",
        ]) +
        `<p>The order says the threshold would not have been crossed that day. One $7 million penalty settled all charges.</p>${SOURCE_GS2}`,
      "The SEC found a second problem, which its press release calls a separate failure, not related to the trading incident. It concerns the firm's capital threshold, a limit on its total exposure. The firm counted its orders and executions only every 30 minutes, had no automated process to stop new orders, and left out some business units and some open orders. A footnote says the threshold would not have been crossed that day even so. Goldman consented to one seven million dollar penalty for all the findings, without admitting or denying. Compare each flaw with our last rule.",
    ),

    questionSlide({
      id: "tc4-open-orders",
      heading: "A buy arrives",
      stem: "The limit is 50,000 shares; the per-order limit is 5,000. A desk holds 20,000 and has 28,000 of buys open. A buy of 4,000 arrives. By our rule, what happens?",
      options: [
        "It passes: only the 20,000 held count",
        "It passes: 4,000 is under the order limit",
        "It is rejected: the worst case is 52,000",
        "It is rejected: 4,000 is over the order limit",
      ],
      answer: 2,
      why: "Count open buys as filled: 20,000 + 28,000 + 4,000 = 52,000, over the 50,000 limit. The order itself is inside the 5,000-share order limit, which is why the per-order check cannot catch it.",
      say: "The limit is 50,000 shares, and the per-order limit is 5,000. A desk holds 20,000 shares and has 28,000 of buys open. A buy of 4,000 arrives. By our rule, what happens? Tap the answer you think is right.",
      teaches: heading("Rules", "Open orders count too"),
    }),
    questionSlide({
      id: "tc4-loss-limit",
      heading: "The price falls",
      stem: "A desk holds 30,000 shares, with a size limit of 50,000 and a loss limit of 100,000 dollars. ACME falls 4 dollars. What stops new risk?",
      options: [
        "Nothing: the size is inside its limit",
        "The position limit: the price moved",
        "The loss limit: it has been passed",
        "The per-order limit: the price fell",
      ],
      answer: 2,
      why: "The loss is 30,000 shares times 4 dollars: 120,000 dollars, over the 100,000 loss limit. The size is still inside its limit, which is why a loss limit is a separate control.",
      say: "A desk holds 30,000 shares, with a size limit of 50,000 and a loss limit of 100,000 dollars. ACME falls 4 dollars. What stops new risk? Tap the answer you think is right.",
      teaches: heading("Rules", "A loss limit for the day"),
    }),
    questionSlide({
      id: "tc4-firm-limit",
      heading: "Three desks",
      stem: "Three desks are long 18, 17 and 12 million dollars. Each desk may hold 20 million; the firm may hold 50 million. Desk 3 sends a buy for 4 million. Which limit rejects it?",
      options: [
        "The firm limit",
        "Desk 3's own limit",
        "The symbol limit",
        "None of them",
      ],
      answer: 0,
      why: "Desk 3 would hold 16 million, inside its 20 million. But the firm would hold 18 + 17 + 12 + 4 = 51 million, over 50. Only the firm count sees the sum of the desks.",
      say: "Three desks are long 18, 17 and 12 million dollars. Each desk may hold 20 million, and the firm may hold 50 million. Desk 3 sends a buy for 4 million. Which limit rejects it? Tap the answer you think is right.",
      teaches: heading("Rules", "A limit at every level"),
    }),
    questionSlide({
      id: "tc4-bad-morning",
      heading: "A wider limit",
      stem: "Same fault: 500 shares, 40 orders a second. This time the desk's position limit is 100,000 shares. When does it first reject an order?",
      options: [
        "At 2.5 seconds",
        "At 10 seconds",
        "At 1 minute",
        "At 5 seconds",
      ],
      answer: 3,
      why: "The fault buys 20,000 shares a second. 100,000 shares are reached after 5 seconds (200 orders), and order 201 is rejected. A limit twice as wide costs twice as much before it fires: 5 million dollars, not 2.5.",
      say: "Same fault: 500 shares, forty orders a second. This time the desk's position limit is 100,000 shares. When does it first reject an order? Tap the answer you think is right.",
      teaches: heading("Cases", "The bad morning: the limit trips"),
    }),
    questionSlide({
      id: "tc4-goldman-capital",
      heading: "The threshold",
      stem: "In the SEC's order on Goldman, what is said about the capital threshold on 20 August 2013?",
      options: [
        "Crossed that morning, as the options orders filled",
        "Not crossed, but the control was found deficient",
        "Checked on every order, so no failure was found",
        "Not crossed, so no failure was found",
      ],
      answer: 1,
      why: "A footnote says the firm would not have exceeded the threshold that day, even with the missing flows counted. The order still found the control deficient: a 30-minute count, no automated stop, and gaps in what was counted.",
      say: "In the SEC's order on Goldman, what is said about the capital threshold on the twentieth of August, 2013? Tap the answer you think is right.",
      teaches: heading("Cases", "Goldman Sachs: the total-exposure control"),
    }),
  ],
};

export default deck;
