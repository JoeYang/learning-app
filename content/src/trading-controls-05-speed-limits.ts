import {
  env,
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
} from "./trading-controls/common";

/**
 * Session 5 of the trading controls course: limits on speed. Principle: a healthy system has a
 * tempo, and a sudden change in rate is the earliest sign that something is wrong. Rules: orders
 * per second, the same order again and again, orders sent against orders filled, slow down or
 * reject or stop, and the exchange's own limits. Cases: the bad morning, caught in the first
 * second and then ended, and CME Globex's published messaging controls. Every fact is in
 * `trading-controls/sources-04-06.md`.
 */

const SOURCE_CME = `<span class="small">CME Group, Messaging Controls, read December 2026</span>`;

const deck: DeckSource = {
  id: "trading-controls-05-speed-limits",
  version: 1,
  title: "Limits on speed",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 5 of 13. A healthy system has a tempo, and a sudden change in rate is the earliest sign of trouble: rate limits, repeated orders, and the messaging controls of CME Globex. Incident facts are from the sources named.",
      "Welcome to session five of thirteen, on limits on speed. Session four limited the total. This session limits the rate, because a change in rate is often the first sign of trouble. First the principle, then the rules, then two cases: the bad morning, and the controls that CME publishes for its own market. Five questions close the session.",
    ),

    principle(
      "A system has a tempo",
      `<p>A healthy system has a tempo: its normal rate of orders.</p>` +
        env(
          "example",
          "Suppose a normal morning sends about 2 ACME orders a second. ACME is a made-up stock. At 9:30:00 the fault sends 40 a second: 20 times the tempo.",
          { number: 1 },
        ) +
        `<p>You can see it in the first second. A position limit needs shares to pile up. A loss limit needs the price to move.</p>`,
      "Every healthy system has a tempo. On a normal morning the desk sends about two ACME orders a second. ACME is a made-up stock, about fifty dollars a share. At 9:30 the fault sends forty a second. That is twenty times the normal tempo, and it is visible in the first second, before anyone knows why. A position limit needs shares to pile up. A loss limit needs the price to move. The rate changes at once, before much money has moved: a rate limit can fire after ten orders, a position limit only after a hundred.",
    ),
    principle(
      "The rate moves first",
      `<p>${hl("A sudden change in rate is the earliest sign that something is wrong.")}</p>` +
        `<p>It needs no theory of the cause, so it works on faults nobody predicted.</p>` +
        `<p class="small">The price: real bursts exist, so a rate limit has false alarms. Set it from normal behaviour.</p>`,
      "So here is the principle. A sudden change in rate is the earliest sign that something is wrong. It needs no theory of the cause, so it works even on faults that nobody predicted. A rate control does not ask why the orders are coming. It only asks whether the tempo has changed. The price you pay is false alarms. Real bursts exist, when the market moves fast and a healthy system sends more. So the limit is set from normal behaviour, and the rules that follow show how.",
    ),

    rule(
      "Orders per second",
      `<p>Count orders in a short window. Over the limit, act.</p>` +
        `<p>A rule of thumb of ours: set the limit near five times the normal rate. Normal is 2 a second, so the limit is 10.</p>` +
        env(
          "example",
          "The fault's order 11 comes 0.25 seconds in. Ten orders passed: 5,000 shares, about 250,000 dollars.",
          { number: 2 },
        ) +
        `<p>The cost: a real burst of 11 in a second is blocked too. Our guidance: set limits per strategy.</p>`,
      "The first rule is the simplest: count orders per second. Count orders in a short window, and act when the count is over a limit. Our rule of thumb is to set the limit at about five times the normal rate. Normal is two a second, so the limit is ten. On the bad morning the first ten orders pass, and the eleventh, a quarter of a second in, does not. Ten orders is 5,000 shares, about 250,000 dollars. The cost is that a real burst of eleven in a second is blocked too, so set limits per strategy.",
    ),
    rule(
      "The same order again",
      `<p>A loop repeats itself. Count identical orders, same stock, side and size, in a short window.</p>` +
        `<p>Suppose the limit is 5 identical orders in a second. The fault's order 6, 0.125 seconds in, is rejected.</p>` +
        `<p>A slicing algo also sends identical child orders. At 2 a second that is normal. At 40 a second it is not. Our guidance: judge repeats by their rate, never by one repeat.</p>`,
      "The second rule: watch for the same order again and again. A loop repeats itself. So count identical orders, same stock, same side, same size, inside a short window. Suppose the limit is five identical orders in a second. The sixth fault order, an eighth of a second in, is rejected. But a slicing algo also sends identical child orders. At two a second that is normal; at forty a second it is not. So judge repeats by their rate, never by a single repeat.",
    ),
    rule(
      "Sent against filled",
      `<p>Compare orders sent with orders filled.</p>` +
        env(
          "example",
          "Suppose a quoting engine normally sends 20 orders for each fill. Today: 4,000 orders and 2 fills. That is 2,000 orders a fill: 100 times normal.",
          { number: 3 },
        ) +
        `<p>The bad morning does not trip it. Market orders usually fill at once, so fills keep pace. Each control watches one thing.</p>`,
      "The third rule compares orders sent with orders filled. A healthy quoting engine might send twenty orders for each fill. Suppose today it sends 4,000 orders and gets two fills. That is 2,000 orders a fill, a hundred times normal. This control sees engines that talk and never trade. But notice what it misses. On the bad morning, market orders usually fill at once, so fills keep pace with orders, and the ratio never moves. Each control watches one thing, and none of them watches everything.",
    ),
    rule(
      "Slow down, reject or stop",
      table(
        1,
        "Three answers to a breach.",
        ["Answer", "What it does"],
        [
          ["Slow down", "queue the extra orders, send later"],
          ["Reject", "refuse each order over the limit"],
          ["Stop", "cut the strategy off until a person restarts it"],
        ],
      ) +
        `<p>Each has a cost. Queued orders go out late, into a market that has moved. Rejects leave the fault running. A stop halts good trading too.</p>` +
        `<p>Our guidance: reject at the limit; stop if it stays over.</p>`,
      "The fourth rule: slow down, reject and stop are three different answers. Slowing down queues the extra orders and sends them later. Reject refuses every order over the limit. Stop cuts the strategy off until a person restarts it. Each has a cost. Queued orders go out late, into a market that has moved. Rejects leave the fault running. A stop halts good trading as well. Our guidance: reject at the limit, and stop if the strategy stays over the limit.",
    ),
    rule(
      "The exchange has limits too",
      `<p>Exchanges cap message rates to protect the market. You meet their limit whether or not you set your own.</p>` +
        env(
          "note",
          `CME's messaging controls are designed for “preventing a malfunctioning trading system from impacting the markets”.<br>${SOURCE_CME}`,
        ) +
        `<p>Our guidance: set your limits below the exchange's. Yours fires first, and you choose the answer.</p>`,
      "The last rule: the exchange has its own limits. Exchanges cap message rates to protect the market, and you meet their limit whether or not you have set your own. CME says its messaging controls are designed for “preventing a malfunctioning trading system from impacting the markets”. Our guidance: set your limits below the exchange's, so that yours fires first and you choose the answer, rather than the exchange rejecting your messages or closing your connection.",
    ),

    example(
      "The bad morning: the first second",
      table(
        2,
        "What each control sees.",
        ["Control", "Fires at"],
        [
          ["Rate, 10 a second", "order 11, 0.25 s"],
          ["Repeats, 5 a second", "order 6, 0.125 s"],
          ["Sent against filled", "never: orders fill"],
        ],
      ) +
        `<p>Before the rate limit fires, 10 orders pass: 250,000 dollars. Session 4's position limit needed 2.5 seconds and 2.5 million.</p>` +
        `<p>On a normal day, 2 a second against 10: nothing fires.</p>`,
      "Now the bad morning, in the first second. A rate limit of ten a second fires at order eleven, a quarter of a second in, with ten orders through: 250,000 dollars. A duplicate check of five identical orders a second fires at order six, an eighth of a second in. The ratio of sent to filled never fires, because market orders fill. Compare the position limit from session four: two and a half seconds, two and a half million dollars. On a normal day, with two orders a second against a limit of ten, none of these fire.",
    ),
    example(
      "The bad morning: three answers",
      table(
        3,
        "One minute of the fault, by answer.",
        ["Answer", "Orders", "Dollars"],
        [
          ["No limit", "2,400", "60 million"],
          ["Slow to 10 a second", "600", "15 million"],
          ["Reject above 10", "600", "15 million"],
          ["Stop after 3 seconds", "30", "750,000"],
        ],
      ) +
        `<p>Slowing leaves 1,800 orders queued, to go out late. Rejecting caps the rate, but the engine keeps sending. Only a stop ends it.</p>`,
      "But catching the fault is not ending it. Look at one minute of the fault under each answer. With no limit, 2,400 orders and 60 million dollars. Slow down to ten a second: 600 orders go out, 15 million dollars, and 1,800 more wait in a queue to go out late, into a market that has moved. Reject above ten a second: the same 600 orders, because the faulty engine keeps sending. Only stop ends it. After three seconds over the limit, 30 orders have passed, 750,000 dollars.",
    ),
    example(
      "CME Globex: the exchange's limits",
      `<p>CME counts messages on each order-entry session over a three-second window. Production limits:</p>` +
        `<p><b>Reject</b>: over 1,500 messages of new orders, modifies and some other types (500 a second); later ones in the window are rejected.</p>` +
        `<p><b>Terminate</b>: over 2,250 (750 a second): the session is closed.</p>` +
        `<p>Suppose our fault went to such a market: 120 orders in 3 seconds, 12.5 times under the reject line. The limit protects the market, not your own book.</p>${SOURCE_CME}`,
      "Our precedent is an exchange's own published limits. CME Group's documentation for its Globex order entry says messages on each session are counted over a three second window. New orders, modifies and some other message types count together. Once a session passes 1,500 in the window, its later messages are rejected until the window ends, and past 2,250 the session is terminated. Suppose our fault went to a market with these limits: 120 orders in three seconds, twelve and a half times under the reject line. Such a limit protects the market, not your own book.",
    ),

    questionSlide({
      id: "tc5-other-strategy",
      heading: "Another strategy",
      stem: "Another strategy normally sends 6 orders a second. By our rule of thumb, what rate limit do you set?",
      options: ["6 a second", "30 a second", "12 a second", "300 a second"],
      answer: 1,
      why: "Our rule of thumb is about five times the normal rate: 5 times 6 is 30. The same as normal would block every small burst, and 300 would let a fault run 50 times faster than usual.",
      say: "Another strategy normally sends 6 orders a second. By our rule of thumb, what rate limit do you set? Tap the answer you think is right.",
      teaches: heading("Rules", "Orders per second"),
    }),
    questionSlide({
      id: "tc5-slicer-or-fault",
      heading: "Repeats",
      stem: "A slicing algo sends the same 500-share buy twice a second all morning. A fault sends it 40 times a second. How should a duplicate check treat them?",
      options: [
        "Block both, because both repeat",
        "Allow both, because each order is valid",
        "Flag only the fault, because of its rate",
        "Flag only the slicer, because it ran longer",
      ],
      answer: 2,
      why: "Repeats are judged by rate, never by one repeat. Two a second is a normal slicer; forty a second is a loop. Blocking both would stop good trading; allowing both would see nothing.",
      say: "A slicing algo sends the same 500 share buy twice a second all morning. A fault sends it 40 times a second. How should a duplicate check treat them? Tap the answer you think is right.",
      teaches: heading("Rules", "The same order again"),
    }),
    questionSlide({
      id: "tc5-no-fills",
      heading: "No fills",
      stem: "A quoting engine always sends about 40 orders a second, so its rate looks normal. Each order is cancelled before the next is sent, and the prices differ. This morning it gets no fills at all. Which control sees it?",
      options: [
        "The rate limit",
        "The duplicate-order check",
        "The position limit",
        "Sent against filled",
      ],
      answer: 3,
      why: "The rate is normal and the orders differ, so the first two stay quiet. With no fills and one order open at a time, the worst-case position does not grow, so the position limit stays quiet. Only the ratio of orders to fills has changed.",
      say: "A quoting engine always sends about 40 orders a second, so its rate looks normal. Each order is cancelled before the next is sent, and the prices differ. This morning it gets no fills at all. Which control sees it? Tap the answer you think is right.",
      teaches: heading("Rules", "Sent against filled"),
    }),
    questionSlide({
      id: "tc5-still-sending",
      heading: "Still sending",
      stem: "A strategy is over its rate limit and every order is rejected. The faulty engine keeps sending 40 a second. Which answer ends the fault?",
      options: [
        "Stop the strategy",
        "Reject more orders",
        "Slow down further",
        "Raise the limit",
      ],
      answer: 0,
      why: "Rejecting and slowing leave the engine running, and the faulty engine keeps sending. A stop cuts the strategy off until a person restarts it. Raising the limit would let more orders through.",
      say: "A strategy is over its rate limit and every order is rejected. The faulty engine keeps sending 40 a second. Which answer ends the fault? Tap the answer you think is right.",
      teaches: heading("Rules", "Slow down, reject or stop"),
    }),
    questionSlide({
      id: "tc5-cme-line",
      heading: "The exchange's line",
      stem: "CME rejects a session's new orders above 1,500 messages in three seconds. Would that catch the bad morning's 40 orders a second?",
      options: [
        "Yes: after one second",
        "Yes: the exchange closes the session",
        "No: 120 messages is far under 1,500",
        "No: those limits apply to cancels only",
      ],
      answer: 2,
      why: "40 orders a second is 120 in three seconds, far under the 1,500 reject line. Such a limit protects the market, so a firm needs its own, lower limit.",
      say: "CME rejects a session's new orders above 1,500 messages in three seconds. Would that catch the bad morning's 40 orders a second? Tap the answer you think is right.",
      teaches: heading("Cases", "CME Globex: the exchange's limits"),
    }),
  ],
};

export default deck;
