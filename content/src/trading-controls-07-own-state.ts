import {
  env,
  figure,
  questionSlide,
  steps,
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
 * Session 7 of the Trading system controls course: knowing your own state. Principle: you control
 * only what you know, so keep your view matched to the exchange's and assume the worse case where
 * it may not match. Rules: the life of an order, unknown after a timeout, one id per order, a drop
 * copy, reconciling. Cases: the bad morning with an engine blind to its fills, two made-up wire
 * lies, and the Facebook IPO of 18 May 2012. Every fact is in `trading-controls/sources-07-09.md`.
 */

const SOURCE_FIX = `<span class="small">FIX 4.4 dictionary, the ClOrdID field</span>`;

/** The life of an order: new, partly filled, filled; a cancel request leads to pending cancel, which ends cancelled or, if the order fills first, filled; rejected stands alone. */
const LIFE = `<svg viewBox="0 0 360 172" width="360" role="img" aria-label="The life of an order. New leads to partly filled, then filled. A cancel request, from new or from partly filled, leads to pending cancel. From pending cancel the order ends cancelled or, if it fills first, filled. An order the exchange refuses is rejected.">
<rect class="part" x="2" y="6" width="104" height="34"/><text x="54" y="28" text-anchor="middle">New</text>
<line class="line" x1="106" y1="23" x2="120" y2="23"/><polygon class="dot" points="128,23 120,19 120,27"/>
<rect class="part" x="128" y="6" width="104" height="34"/><text x="180" y="28" text-anchor="middle">Partly filled</text>
<line class="line" x1="232" y1="23" x2="246" y2="23"/><polygon class="dot" points="254,23 246,19 246,27"/>
<rect class="part" x="254" y="6" width="104" height="34"/><text x="306" y="28" text-anchor="middle">Filled</text>
<line class="line" x1="54" y1="40" x2="54" y2="87"/><line class="line" x1="54" y1="87" x2="120" y2="87"/><polygon class="dot" points="128,87 120,83 120,91"/>
<line class="line" x1="180" y1="40" x2="180" y2="62"/><polygon class="dot" points="180,70 176,62 184,62"/>
<rect class="part on" x="128" y="70" width="104" height="34"/><text x="180" y="92" text-anchor="middle">Pending cancel</text>
<line class="line" x1="232" y1="87" x2="306" y2="87"/><line class="line" x1="306" y1="87" x2="306" y2="48"/><polygon class="dot" points="306,40 302,48 310,48"/>
<line class="line" x1="180" y1="104" x2="180" y2="126"/><polygon class="dot" points="180,134 176,126 184,126"/>
<rect class="part" x="128" y="134" width="104" height="34"/><text x="180" y="156" text-anchor="middle">Cancelled</text>
<rect class="part" x="254" y="134" width="104" height="34"/><text x="306" y="156" text-anchor="middle">Rejected</text>
</svg>`;

const deck: DeckSource = {
  id: "trading-controls-07-own-state",
  version: 1,
  title: "Knowing your own state",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 7 of 13. You control only what you know: the life of an order, the unknown after a timeout, and a second copy of the fills. Incident facts are from the sources named.",
      "Welcome to session seven of thirteen, on knowing your own state. The earlier sessions asked what stops a bad order. This one asks what happens when the system is wrong about what it has already done. First the principle, then five rules, then three cases. Five questions close the session.",
    ),

    principle(
      "You control what you know",
      `<p>Every control reads a number: a position, an open order, a count of fills.</p>` +
        `<p>If the number is wrong, the control is wrong too, and it looks healthy while it fails.</p>` +
        `<p>Your view of your orders is a <b>copy</b>, kept current by messages on a wire. The exchange holds the original.</p>`,
      "Here is the idea behind this session. Every control we have met reads a number: a position, an open order, a count of fills. If that number is wrong, the control is wrong too, and it looks healthy while it fails. Your system's view of its orders is only a copy, kept up to date by messages on a wire. The exchange holds the original. Messages can be late, lost, or repeated. So ask of any control not what its limit is, but where its numbers come from.",
    ),
    principle(
      "Assume the worse case",
      `<p>The copy and the original can drift apart, and from the inside you may not see it.</p>` +
        `<p><b>An order you cannot see</b>: count it the way that hurts. Traded if it adds to your position; still open if it would reduce it.</p>` +
        `<p><b>Two positions that disagree</b>: use the larger one.</p>` +
        env(
          "definition",
          "You control only what you know. Keep your view matched to the exchange's, and where it may not match, assume the worse case.",
          { title: "Our principle" },
        ),
      "So here is the principle, in our own words. You control only what you know. Keep your view of orders and positions matched to the exchange's. And where the two may not match, assume the worse case. For an order whose fate you cannot see, the worse case depends on what it does. If it adds to your position, the worse case is that it traded. If it would reduce your position, the worse case is that it did not. For two positions that disagree, the worse case is the larger one.",
    ),

    rule(
      "The life of an order",
      figure(
        LIFE,
        1,
        "Each message from the exchange moves the order a step.",
      ) +
        `<p>FIX, the most widely used order protocol (many exchanges also have their own), also lists <b>Pending New</b> and <b>Pending Cancel</b>.</p>` +
        `<p>A cancel is a request, not a result: until the exchange says <b>cancelled</b>, the order can still fill.</p>`,
      "An order has a life, and your system must follow it step by step. It is new, then perhaps partly filled, then filled. Or it is cancelled, or rejected. FIX, the most widely used order messaging protocol, though many exchanges also have their own, also names the in-between states, such as Pending New and Pending Cancel. Those matter most. A cancel is only a request. Until the exchange reports the order as cancelled, it is still working, and it can still trade. So keep every state, and move an order on only when a message from the exchange says so.",
    ),
    rule(
      "After a timeout, unknown",
      `<p>You send an order. Nothing comes back.</p>` +
        `<p>It is not <b>rejected</b>. It is <b>unknown</b>: lost on the way, resting at the exchange, or filled with the report lost.</p>` +
        steps([
          "Mark it unknown.",
          "Our guidance, for limits: count it as traded if it adds to the position.",
          "Ask the exchange for its status.",
          "Settle it: filled, working, or never arrived.",
        ]),
      "Rule two is about silence. You send an order, and no answer comes back. The answer is not rejected. A timeout tells you only that you do not know. The order may never have arrived, it may be resting at the exchange, or it may have traded, with the report lost on the way back. So mark it unknown. Our guidance for your limits: if the order adds to your position, count it as traded. Then ask the exchange for its status. Treating a timeout as a rejection is the classic mistake: you send again, and may hold twice what you meant.",
    ),
    rule(
      "One id per order",
      `<p>Give each order request an id. A resend of that request carries the <b>same</b> id.</p>` +
        `<p>A fresh id on a resend makes a <b>second order</b>.</p>` +
        env(
          "note",
          `“Uniqueness must be guaranteed within a single trading day.” ${SOURCE_FIX}`,
        ) +
        `<p class="small">In FIX, a cancel is a new request: it gets a new id, and names the old one. Some venues ignore or refuse an id they have already seen today; others do not check. Do not rely on the venue.</p>`,
      "Rule three: one id per order request. Give each request an id, and if you must resend that request, send the same id, so it is seen as a repeat. The FIX dictionary says the client order id must be unique within a single trading day. A cancel is a new request, so in FIX it gets a new id, and names the old one. Some venues ignore or refuse an id they have already seen; others do not check, so do not rely on the venue. A resend with a fresh id looks like a brand new order.",
    ),
    rule(
      "A second copy of the fills",
      `<p>A <b>drop copy</b> is a second feed of your fills and order states, sent to a separate system by a separate path.</p>` +
        `<p>An independent risk monitor reads the drop copy, not the algo's own books.</p>` +
        env(
          "note",
          "A rule of thumb of ours: the system that checks must not take its numbers from the system it checks.",
        ),
      "Rule four: a second, independent copy of your fills. It is called a drop copy. The exchange, or your broker, sends a copy of every execution to a separate system, over a separate path. Why separate? Because the algo's own books are the very thing that may be wrong. A monitor that reads the algo's numbers will agree with whatever the algo believes. The drop copy can lag, so it sits beside the in-line checks, not in place of them. Our rule of thumb: the system that checks must not take its numbers from the system it checks.",
    ),
    rule(
      "Reconcile, early and often",
      `<p><b>Reconcile</b>: compare your records with the other side's, and chase every difference.</p>` +
        steps([
          "Before the open: positions and open orders against the clearing broker's records. An unexplained gap means no trading.",
          "During the day: compare again and again, with room for orders in flight.",
          "While a gap is open, limits use the larger figure. To settle it, the exchange's record of orders and fills, and the clearing broker's record of positions, count.",
        ]) +
        `<p class="small">Our guidance: set the interval from how fast a mistake can grow.</p>`,
      "Rule five: reconcile. That means compare your records with the other side's, and chase every difference. Do it before the open: your positions and open orders against the clearing broker's records. If there is a gap you cannot explain, you do not start. Do it during the day as well, with room for orders in flight. While a gap is open, the limits use the larger figure. To settle it, the exchange's record of orders and fills, and the clearing broker's record of positions, are the ones that count. Our guidance: choose the interval from how fast a mistake can grow.",
    ),

    example(
      "The bad morning: a blind engine",
      env(
        "example",
        "Suppose the fault is that the engine never records its fills. Its books say it holds 0 ACME shares. The exchange has filled 40 orders a second: 20,000 shares.",
        { number: 1 },
      ) +
        steps([
          "A limit reading those books sees 0, for ever.",
          "So compare with the drop copy every second.",
          "A gap over 5,000 shares, one full order, is an alarm.",
          "The first check sees up to 40 orders, about 1 million dollars.",
        ]) +
        `<p>Normal day: about 2 orders a second, a gap near zero.</p>`,
      "Back to the bad morning. ACME is a made-up stock. Suppose the fault is that the engine never records its fills: its books say zero shares, while the exchange has filled forty orders a second, twenty thousand shares. A position limit reading those books would see zero for ever. So read the drop copy, and compare it with the engine every second. A gap over five thousand shares, one full order in flight, is an alarm. Within one second that is at most forty orders, about a million dollars. On a normal day the gap stays near zero.",
    ),
    example(
      "Two ways a wire lies",
      `<p>Suppose two things go wrong.</p>` +
        `<p><b>The reconnect</b>: the link drops after a buy of 2,000 ACME shares. No reply, so the engine resends under a new id. The first had filled, and so does the resend: 4,000.</p>` +
        `<p><b>The cancel</b>: a sell of 1,000 is working. The engine sends a cancel, but the order fills first, and the cancel is rejected. An engine that marked the order cancelled still thinks it holds the shares.</p>` +
        `<p>Caught by: unknown after a timeout, one id, pending cancel.</p>`,
      "Two made-up cases. First, a reconnect. The link drops just after the engine sends a buy of two thousand shares. No reply comes, so it sends the order again under a new id. The first had filled, with only the report lost, and so does the resend. Now it holds four thousand shares, not two. Second, a cancel. A sell of a thousand shares is working. The engine sends a cancel, but the order fills first, and the exchange rejects the cancel. An engine that marked the order cancelled believes it still holds the shares. The same three rules catch both.",
    ),
    example(
      "Facebook: hours without confirmations",
      `<p>18 May 2012, the Facebook IPO on Nasdaq. The cross completed at 11:30:09 a.m. The SEC's order says members “were not able to determine whether their orders had been included in the cross and, therefore did not know what position they held”.</p>` +
        `<p>At 12:01 the chief executive of a large market making firm wrote: “we are all trading blind.” Confirmations arrived at 1:49:49 p.m.</p>` +
        `<p>Our reading: until you know, count an order that adds to your position as filled.</p>`,
      "The real precedent is the Facebook IPO, on the eighteenth of May, 2012. Nasdaq completed the IPO cross at eleven thirty and nine seconds. The SEC's order says the confirmations did not reach members, so they were not able to determine whether their orders had been included, and did not know what position they held. At one minute past noon, the chief executive of a large market making firm wrote that they were all trading blind. The confirmations arrived at one forty-nine in the afternoon. Our reading: until you know, count an order that adds to your position as filled.",
    ),

    questionSlide({
      id: "tc7-worse-case",
      heading: "Flat, or long?",
      stem: "The engine's books say it is flat in ACME. The drop copy says it is long 10,000 shares. Which does the risk limit use?",
      options: [
        "Flat, since the books are the engine's own",
        "Long 10,000, the worse case",
        "Long 5,000, the middle of the two",
        "Neither, since two views cannot be compared",
      ],
      answer: 1,
      why: "Where the views may differ, assume the worse case: the larger position is the one that can hurt. The drop copy is the independent view. A limit that trusted the engine's own books would see no risk at all.",
      say: "The engine's books say it is flat in ACME. The drop copy says it is long ten thousand shares. Which does the risk limit use? Tap the answer you think is right.",
      teaches: heading("Principle", "Assume the worse case"),
    }),
    questionSlide({
      id: "tc7-timeout",
      heading: "Thirty seconds of silence",
      stem: "The engine is flat in ACME and sends a buy of 1,000 shares. Thirty seconds pass with no reply of any kind. How does it hold the order?",
      options: [
        "Rejected, so it is safe to send again",
        "Cancelled, so it can leave the books",
        "Working, so it only needs to wait",
        "Unknown, so count it as traded",
      ],
      answer: 3,
      why: "A timeout means you do not know. The order may have filled, with the report lost. Hold it as unknown, count it as traded for the limits because a buy adds to the position, and ask the exchange for its status.",
      say: "The engine is flat in ACME and sends a buy of one thousand shares. Thirty seconds pass with no reply of any kind. How does it hold the order? Tap the answer you think is right.",
      teaches: heading("Rules", "After a timeout, unknown"),
    }),
    questionSlide({
      id: "tc7-same-id",
      heading: "The resend",
      stem: "The link dropped after the engine sent a buy of 2,000 ACME shares, and it must resend. The exchange refuses ids it has already seen today. Which resend avoids a second order?",
      options: [
        "The same id as the first send",
        "A fresh id, so the order looks clean",
        "A fresh id, with half the size",
        "A fresh id, after waiting a minute",
      ],
      answer: 0,
      why: "A resend with the same id is recognised as the same order, and refused if the first one arrived. A fresh id looks like a new order, and the exchange accepts it.",
      say: "The link dropped after the engine sent a buy of two thousand ACME shares, and it must resend. The exchange refuses ids it has already seen today. Which resend avoids a second order? Tap the answer you think is right.",
      teaches: heading("Rules", "One id per order"),
    }),
    questionSlide({
      id: "tc7-blind-books",
      heading: "Limit on the books",
      stem: "A position limit reads the engine's own books. A fault stops the engine recording its fills, and ACME buys keep filling. What does the limit see?",
      options: [
        "The true position, so it trips on time",
        "A conflict, so it halts the engine",
        "A flat position, so it never trips",
        "A growing position, so it trips late",
      ],
      answer: 2,
      why: "The limit counts what the books record, and the books record no fills, so it sees a flat position. Only a copy of the fills from outside the engine, the drop copy, shows the true position.",
      say: "A position limit reads the engine's own books. A fault stops the engine recording its fills, and ACME buys keep filling. What does the limit see? Tap the answer you think is right.",
      teaches: heading("Cases", "The bad morning: a blind engine"),
    }),
    questionSlide({
      id: "tc7-facebook",
      heading: "No confirmation",
      stem: "A firm, flat in Facebook, sent a marketable buy before the IPO cross and has no confirmation. For its limits, the order is...",
      options: [
        "Not traded, since nothing came back",
        "Traded, until it is told otherwise",
        "Cancelled, since the cross ran late",
        "Half filled, as a middle case",
      ],
      answer: 1,
      why: "Until you know, assume the worse case. A marketable buy that adds to the position may well have filled, so the limits should count it as traded until the exchange says what happened.",
      say: "A firm, flat in Facebook, sent a marketable buy before the IPO cross and has no confirmation. For its limits, the order is which of these? Tap the answer you think is right.",
      teaches: heading("Cases", "Facebook: hours without confirmations"),
    }),
  ],
};

export default deck;
