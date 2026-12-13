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
} from "./trading-controls/common";

/**
 * Session 13 of the trading system controls course: the design review. Principle: no single
 * control is enough, and each one costs something, so design the set. Rules: walk an order
 * through every layer, name a first catch and one behind it for each failure shape, keep the
 * layers from failing together, set limits from normal behaviour, then test the set. Cases: the
 * bad morning replayed, one control at a time, then with the gateway's limits gone, then the
 * price of the set on a normal morning. No new incident: the numbers are the course's own and
 * come from sessions 1 and 3 to 11. Every fact is in `trading-controls/sources-12-13.md`.
 */

/** An order's path outward through the five layers, and the sessions that built each one. */
const LAYERS = `<svg viewBox="0 0 360 214" width="360" role="img" aria-label="Five layers an order passes, from the algo to what happens after the trade, with the controls of each: the algo has input checks and the release; the gateway has order checks, sum limits, speed limits and the kill switch; the broker keeps its own copy of the checks; the exchange has price bands and pauses; after the trade come your own state and alerts.">
<rect class="part" x="2" y="2" width="356" height="32"/><text x="10" y="23">Algo</text><text x="132" y="23">inputs 8, release 9</text>
<line class="line" x1="180" y1="34" x2="180" y2="46"/>
<rect class="part" x="2" y="46" width="356" height="32"/><text x="10" y="67">Gateway</text><text x="132" y="67">order 3, sum 4, speed 5, kill 6</text>
<line class="line" x1="180" y1="78" x2="180" y2="90"/>
<rect class="part" x="2" y="90" width="356" height="32"/><text x="10" y="111">Broker</text><text x="132" y="111">its own copy of the checks</text>
<line class="line" x1="180" y1="122" x2="180" y2="134"/>
<rect class="part" x="2" y="134" width="356" height="32"/><text x="10" y="155">Exchange</text><text x="132" y="155">price bands, pauses 11</text>
<line class="line" x1="180" y1="166" x2="180" y2="178"/>
<rect class="part on" x="2" y="178" width="356" height="32"/><text x="10" y="199">After the trade</text><text x="132" y="199">own state 7, alerts 10</text>
</svg>`;

const deck: DeckSource = {
  id: "trading-controls-13-design-review",
  version: 1,
  title: "Design review: the bad morning, replayed",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 13 of 13. No single control is enough, and each one costs something. We replay the bad morning through every layer and design the set. Its cases are the course's own.",
      "Welcome to session thirteen of thirteen, the last one: a design review. We take the bad morning, the story we have followed all course, and replay it through every layer we built. We ask which control fires first, which one stands behind it, and what each costs on a normal day. Five questions close the course.",
    ),

    principle(
      "One control sees one thing",
      `<p>A control watches one thing: an order, a rate, a total, a loss, a person.</p>` +
        `<p>A fault is a shape. If no control watches that shape, it passes every check.</p>` +
        env(
          "example",
          "The bad morning: 2,400 orders in a minute, each 500 shares. The per-order cap, 5,000, refuses none.",
          { number: 1 },
        ),
      "We have built a lot of controls. Why so many? Each control watches one thing: an order, a rate, a total, a loss, or a person. A fault is a shape, and if no control watches that shape, it passes every check. On the bad morning, the per-order cap watches the size of each order. The fault sends five hundred shares, far under the five thousand limit, so the cap refuses none of the twenty four hundred orders sent in a minute. A control that never fires on a fault is not broken. It is just not enough.",
    ),
    principle(
      "Every control has a price",
      `<p>Each control charges a price on a normal day:</p>` +
        steps([
          "<b>Time</b> on every order",
          "<b>False alarms</b>: it fires on good trading",
          "<b>Trades refused</b>: a good order is blocked",
        ]) +
        `<p>${hl("No single control is enough, and each one costs something: design the set.")}</p>`,
      "Every control also has a price, paid on a normal day. The first price is time: each check runs on every order before it leaves. The second is false alarms: a limit set too tight fires on good trading, and people learn to ignore it, or switch it off. The third is trades refused: a good order is blocked because it looked like a bad one. So you cannot just add controls without end. Here is the principle. No single control is enough, and each one costs something. Design the set.",
    ),

    rule(
      "Walk the order through",
      figure(
        LAYERS,
        1,
        "Our map of the layers, with the session of each control.",
      ) +
        `<p>At each layer ask: what would it do with the bad morning's order?</p>`,
      "Rule one: walk the order through every layer, in the order it travels. Our map has five. The algo, where sessions eight and nine live: its inputs and its release. The gateway, where the order checks, the sum limits, the speed limits and the kill switch sit. The broker, which keeps its own copy of the checks. The exchange, with its price bands and pauses. And after the trade: your own state, and the alerts. At each layer, ask one question: what would you do with the bad morning's order?",
    ),
    rule(
      "Two controls for each shape",
      table(
        1,
        "First catch, then behind it. Numbers: sessions.",
        ["Shape", "First", "Behind"],
        [
          ["Wrong order", "order checks 3", "broker's copy"],
          ["Runaway loop", "rate limit 5", "position limit 4"],
          ["Duplicate", "one id 7", "repeat check 5"],
          ["Stale data", "input checks 8", "position limit 4"],
          ["Bad release", "staged start 9", "kill switch 6"],
        ],
      ),
      "Rule two: for each shape of failure, name the control that catches it first, and the one behind it. Session two gave us the shapes. A wrong order: the order checks first, and the broker's copy behind. A runaway loop: the rate limit first, the position limit behind. A duplicate: one id per order first, the repeat check behind. Stale or wrong data: the input checks first, the position limit behind, since a collar on the same feed is fooled too. A bad release: a staged start first, the kill switch behind. This is our own map, and you should draw yours.",
    ),
    rule(
      "Do the layers fail together?",
      `<p>Our guidance: for each control, ask what else must be true for it to work.</p>` +
        steps([
          "Same config file as the algo? One bad release changes both.",
          "Same price feed? One stale price fools both.",
          "Same server version? One missed deploy leaves both off.",
        ]) +
        `<p>A layer is a second chance only if it shares no cause with the first.</p>`,
      "Rule three: check that your layers do not fail together. A layer is only a second chance if it does not share a cause with the first. Ask of each control: what else must be true for it to work? If the limit lives in the same config file as the algo, one bad release changes both. If both read the same price feed, one stale price fools both. If both need the servers to match, one missed deployment leaves both off. This is the idea from session one: a control must be independent of the thing it guards.",
    ),
    rule(
      "Set limits from normal",
      steps([
        "Measure a normal day: the desk sends about 2 orders a second in ACME, our made-up stock.",
        "Set the limit above normal and well below harm. Ours: five times normal, so 10.",
        "Count what it refuses on good days. Too many: widen it, or limit each strategy.",
      ]) + `<p>A rule of thumb of ours, from session 5.</p>`,
      "Rule four: set limits from normal behaviour. Measure first. The desk's engine sends about two orders a second in ACME, our made-up stock, on a normal morning. Then set each limit above normal and well below harm. Our rule of thumb from session five is about five times normal, so ten a second. Then count what the limit refuses on good days. If it refuses good trading, widen it, or give each strategy its own limit. A limit set from a guess is either too tight, and gets switched off, or too loose, and never fires.",
    ),
    rule(
      "Then test the set",
      steps([
        "Replay the bad morning in a test, with the real limits.",
        "Check that each control fires where the table says.",
        "Remove one layer. Does the one behind it hold?",
        "Repeat after every release and every change to a limit.",
      ]),
      "Rule five: test the set, not each control alone. Replay the bad morning in a test environment, with the real limits, and check that each control fires where the table says. Then remove one layer, and see whether the one behind it holds. Time every step, including the human ones. And do it again after every release and every change to a limit, because the set you tested is not the set you are running once something has changed. A control that was never tested is a guess.",
    ),

    example(
      "One control at a time",
      table(
        2,
        "Each control alone. M: million dollars held.",
        ["Control", "What happens"],
        [
          ["None", "1 min: $60M"],
          ["Repeat check", "order 6, 0.125&nbsp;s"],
          ["Rate limit, stops", "3&nbsp;s over: 30 orders, $750,000"],
          ["Rate limit, rejects", "then position limit, 10&nbsp;s: $2.5M"],
          ["Position limit", "order 101, 2.5&nbsp;s: $2.5M"],
        ],
      ),
      "Now the bad morning, replayed one control at a time. With no controls, after one minute: twenty four hundred orders, sixty million dollars. A repeat check of five identical orders a second fires first, at order six, an eighth of a second in, with five orders passed. A rate limit of ten a second fires at order eleven. If its answer is to stop after three seconds over, thirty orders pass: seven hundred fifty thousand dollars. If it only rejects, the position limit trips at about ten seconds. Alone, it trips at two and a half seconds.",
    ),
    example(
      "Gateway limits gone",
      `<p>Suppose the release also reset the rate and position limits.</p>` +
        table(
          3,
          "What is left, each alone. M: million dollars held.",
          ["Control", "What happens"],
          [
            ["Exchange pause", "25&nbsp;s: about $26M"],
            ["Person, may stop it", "30&nbsp;s: $30M"],
            ["Person, must ask first", "1&nbsp;min: $60M"],
            ["Loss limit", "quiet: buying lifts the price"],
          ],
        ) +
        `<p class="small">The person's alert is kept apart from the gateway's limits, so the release did not reset it.</p>`,
      "Now suppose the same release also reset the gateway's limits, a shared cause. What is left, each alone? The exchange's price band, in session eleven's numbers: a pause at twenty five seconds, with about twenty six million dollars bought. The pause stops trading for five minutes, not the engine. A person who may stop trading, acting in thirty seconds, as in session ten: thirty million. That needs an alert kept apart from the gateway's limits, or the release resets it too. A person who must ask first takes a minute: sixty million. And the loss limit of one hundred thousand dollars counts losses. The buying lifts the price, so the shares held gain, and it stays quiet.",
    ),
    example(
      "The price of the set",
      table(
        4,
        "What each control costs on a normal morning.",
        ["Control", "Its price"],
        [
          ["Order caps", "time per order"],
          ["Rate limit", "orders past 10 refused"],
          ["Position limit", "trades refused"],
          ["Loss limit", "early stops"],
          ["Kill switch", "false alarms"],
        ],
      ),
      "Last, the price of the set, on a normal morning. The order caps cost time on every order. The rate limit refuses the orders over ten in a real burst: of eleven, one. The position limit refuses a bigger trade: fifty thousand shares is one and a quarter percent of ACME's four million share day. The loss limit stops the desk on a bad day. The kill switch and the person cost a false alarm that halts the desk. None fires on a quiet morning, and each is worth its price: the bad morning buys sixty million dollars of stock nobody wanted.",
    ),

    questionSlide({
      id: "tc13-shared-cause",
      heading: "One release, two controls",
      stem: "A desk keeps its position limit in the same config file as its algo, and ships both in one release. The release breaks the algo's settings. What does the design review say about the limit?",
      options: [
        "It is safe: a limit is a separate control",
        "It is safe, if the algo logs every order",
        "It may fail too: one shared cause",
        "It only matters when the exchange pauses",
      ],
      answer: 2,
      why: "A layer is a second chance only if it shares no cause with the first. One file, one release: the same fault can break the algo and the limit together.",
      say: "A desk keeps its position limit in the same config file as its algo, and ships both in one release. The release breaks the algo's settings. What does the design review say about the limit? Tap the answer you think is right.",
      teaches: heading("Rules", "Do the layers fail together?"),
    }),
    questionSlide({
      id: "tc13-first-catch",
      heading: "The feed that stopped",
      stem: "A quoting engine keeps quoting from a price feed that stopped an hour ago. It still sends about 2 orders a second. By our map, which control catches it first?",
      options: [
        "Checks on the price's age",
        "A rate limit, 10 a second",
        "A position limit, 50,000",
        "The daily loss limit, $100,000",
      ],
      answer: 0,
      why: "Stale data has input checks first, and the position limit behind. The engine's rate is normal, so the rate limit stays quiet, and the loss limit comes late.",
      say: "A quoting engine keeps quoting from a price feed that stopped an hour ago. It still sends about two orders a second. By our map, which control catches it first? Tap the answer you think is right.",
      teaches: heading("Rules", "Two controls for each shape"),
    }),
    questionSlide({
      id: "tc13-burst-refused",
      heading: "A real burst",
      stem: "A rate limit rejects orders above 10 in a second. A real news burst sends 12 in one second. What does the limit do?",
      options: [
        "Refuses all 12 orders",
        "Nothing: it counts a whole minute",
        "Kills the engine at once",
        "Refuses two good orders",
      ],
      answer: 3,
      why: "Orders 11 and 12 are over the limit, so two good orders are refused. That is a price of the control: a trade refused.",
      say: "A rate limit rejects orders above ten in a second. A real news burst sends twelve in one second. What does the limit do? Tap the answer you think is right.",
      teaches: heading("Cases", "The price of the set"),
    }),
    questionSlide({
      id: "tc13-reject-only",
      heading: "Reject, not stop",
      stem: "The rate limit only rejects above 10 a second, and the faulty engine keeps sending 40. The position limit is 50,000 shares, at 500 an order. When does the position limit trip?",
      options: [
        "At 0.25 seconds",
        "At 2.5 seconds",
        "At about 10 seconds",
        "At 50 seconds",
      ],
      answer: 2,
      why: "Ten orders a second pass, 500 shares each. The 100 orders that make 50,000 shares take 10 seconds. At 2.5 seconds the position limit would trip on its own, and 0.25 seconds is the rate limit.",
      say: "The rate limit only rejects above ten a second, and the faulty engine keeps sending forty. The position limit is fifty thousand shares, at five hundred an order. When does the position limit trip? Tap the answer you think is right.",
      teaches: heading("Cases", "One control at a time"),
    }),
    questionSlide({
      id: "tc13-loss-limit",
      heading: "A loss limit on the way up",
      stem: "The gateway's limits are gone, and the buying lifts ACME's price. What does a $100,000 loss limit, counted at the market price, do meanwhile?",
      options: [
        "Fires after 50 seconds",
        "Stays quiet: the shares held gain",
        "Fires on every order",
        "Fires when the exchange pause starts",
      ],
      answer: 1,
      why: "A loss limit counts losses. While the buying lifts the price, the shares already held are worth more, so it shows a gain and stays quiet. It would fire only if the price fell back.",
      say: "The gateway's limits are gone, and the buying lifts ACME's price. What does a one hundred thousand dollar loss limit, counted at the market price, do meanwhile? Tap the answer you think is right.",
      teaches: heading("Cases", "Gateway limits gone"),
    }),
  ],
};

export default deck;
