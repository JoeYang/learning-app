import {
  env,
  figure,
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
 * Session 9 of the Trading system controls course: change is the biggest risk. Principle: a
 * release is a trading risk event and gets the care of a large order. Rules: every server on one
 * version, no dead code and no reused flags, a second person reviews, start small, know the way
 * back. Cases: the bad morning's release, and Knight Capital of 1 August 2012 told in full from
 * the SEC's order, which this session owns. Every fact is in `trading-controls/sources-07-09.md`.
 */

/** Eight servers in a row: seven with the new code, the eighth, highlighted, without it. */
const SERVERS = `<svg viewBox="0 0 360 66" width="360" role="img" aria-label="Eight servers in a row. Servers one to seven have the new code. Server eight does not.">
<rect class="part" x="2" y="6" width="38" height="34"/><text x="21" y="28" text-anchor="middle">1</text>
<rect class="part" x="47" y="6" width="38" height="34"/><text x="66" y="28" text-anchor="middle">2</text>
<rect class="part" x="92" y="6" width="38" height="34"/><text x="111" y="28" text-anchor="middle">3</text>
<rect class="part" x="137" y="6" width="38" height="34"/><text x="156" y="28" text-anchor="middle">4</text>
<rect class="part" x="182" y="6" width="38" height="34"/><text x="201" y="28" text-anchor="middle">5</text>
<rect class="part" x="227" y="6" width="38" height="34"/><text x="246" y="28" text-anchor="middle">6</text>
<rect class="part" x="272" y="6" width="38" height="34"/><text x="291" y="28" text-anchor="middle">7</text>
<rect class="part on" x="317" y="6" width="38" height="34"/><text x="336" y="28" text-anchor="middle">8</text>
<text x="156" y="62" text-anchor="middle">new code</text>
<text x="336" y="62" text-anchor="middle">old</text>
</svg>`;

const deck: DeckSource = {
  id: "trading-controls-09-change",
  version: 1,
  title: "Change is the biggest risk",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 9 of 13. Change is the biggest risk: why a release is a trading risk event, the habits that make one safe, and Knight Capital's release told in full. Incident facts are from the sources named.",
      "Welcome to session nine of thirteen, on change. Session one gave you Knight Capital as a headline. Today you get the whole story, as the SEC's order tells it, because it is a story about a release. First the principle, then five rules, then three cases. Five questions close the session.",
    ),

    principle(
      "A change makes the system unknown",
      `<p>Our view: a system that has run unchanged has a known behaviour. A change makes it a different system, one nobody has watched in production.</p>` +
        `<p>At machine speed the price is steep: on the bad morning, one faulty release buys 1 million dollars of stock a second.</p>` +
        `<p>The SEC's order on Knight says speed can “turn an otherwise manageable error into an extreme event”.</p>`,
      "Why do we call change the biggest risk? A system that has run unchanged has a known behaviour. A change makes it a different system, one that nobody has watched in production. Our bad morning began with a release, and at forty orders a second that one fault buys a million dollars of stock every second. The SEC's order on Knight Capital makes the general point: in the absence of controls, the speed of automated trading can turn an otherwise manageable error into an extreme event. Our view is that the moment of change deserves the most care of all.",
    ),
    principle(
      "A release is a risk event",
      `<p>A large order gets four questions. A release gets the same four.</p>` +
        steps([
          "How big? <b>Start small.</b>",
          "Who approved it? <b>A second person.</b>",
          "How fast does it go in? <b>In stages.</b>",
          "How do I cancel it? <b>A way back.</b>",
        ]) +
        env(
          "definition",
          "A release is a trading risk event. Give it the care of a large order.",
          { title: "Our principle" },
        ),
      "So the principle, in our own words: a release is a trading risk event, and it gets the care of a large order. Think of what happens before a large order goes out. How big is it? Who approved it? How fast does it go in? And how do I cancel it? A release deserves the same four questions. Start small. Have a second person check it. Put it in by stages. And know the way back, and try it. The rules that follow answer those questions, and add two that belong to software alone.",
    ),

    rule(
      "Every server, one version",
      `<p>A fleet is as safe as its odd one out. After a release, every server reports its version, for example a fingerprint of its code.</p>` +
        `<p>A check compares them before the open. If one differs, that server does not trade, or nobody does.</p>` +
        `<p class="small">Our guidance: the check is automatic, and its answer is a plain yes or no, not a line in a log.</p>`,
      "Rule one: every server on the same version, and a check that says so. A fleet is only as safe as its odd one out. After each release, every server reports its version, for example a fingerprint of its code. A check compares them before the open. If one differs, that server does not trade, or perhaps nobody does. Our guidance: make the check automatic, and make its answer a plain yes or no, not a line in a log that nobody reads. A release that reached seven servers out of eight has not been released. It has been half done.",
    ),
    rule(
      "Dead code, and flags never reused",
      `<p>Code nothing should run is still code something can run. <b>Delete it</b> in the release, not just in case.</p>` +
        `<p>A <b>flag</b> is a switch in an order message or a setting. Give a new meaning a <b>new</b> flag.</p>` +
        `<p>Reuse an old flag, and every old copy of the code reads it with its old meaning.</p>`,
      "Rule two: remove dead code, and never reuse a flag. Code that nothing should run is still code that something can run. So delete it in the release, not just in case. A flag is a switch, in an order message or a setting. Give a new meaning a new flag. If you reuse an old one, then every old copy of the code, on any server that missed the release, reads it with its old meaning. That is the nasty part: the old meaning was written years ago, and nobody may remember what it does.",
    ),
    rule(
      "A second person reviews",
      `<p>Our view: the person who makes a change is the worst placed to see its flaws. So a second person checks: code, settings and limits alike.</p>` +
        `<p>Give them a short written list, and record who checked what.</p>` +
        env(
          "note",
          "The SEC's order on Knight says a written procedure requiring “a simple double-check of the deployment” could have “averted the events of August 1”.",
        ),
      "Rule three: a second person reviews. Our view is that the person who makes a change is the worst placed to see its flaws. So a second person checks it, and not only code: settings and limits too. Give them a short written list, and record who checked what. The SEC's order on Knight says that a written procedure requiring a simple double-check of the deployment could have identified that a server had been missed, and averted the events of the first of August. The cost of this rule is a few minutes on each release.",
    ),
    rule(
      "Start small",
      `<p>Put the release in by stages: one server, one symbol, or low limits. Watch. Then widen.</p>` +
        `<p>Our view: limits are the cheapest way to start small, if they sit outside the released code and count open orders. Lower them for the first day.</p>` +
        `<p class="small">Our guidance: a first day at a tenth of normal limits. A named person raises them when the day is clean.</p>`,
      "Rule four: start small. Put the release in by stages: one server, one symbol, or low limits. Watch it. Then widen. Limits are the cheapest way to start small. They cap the damage whatever the fault, as long as the limit sits outside the code being released and counts open orders. Lower them for the first day. Our guidance is a tenth of the normal limits, with a named person to raise them once the day is clean. The cost is real: the desk can do less on that first day. But the worst case is smaller, as the bad morning shows.",
    ),
    rule(
      "Know the way back",
      `<p>Write the way back before the release, and try it.</p>` +
        `<p>Going back is itself a change. Ask: what does the old version do with today's settings and flags?</p>` +
        `<p>Our guidance: stopping comes first. Take the system off the market (session 6's kill switch), then fix.</p>`,
      "Rule five: know the way back, and whether going back is safe. Write the way back down before the release, and try it. Going back is itself a change, and it can be the dangerous one. The old version has never run with today's settings and flags. So ask what the old version does with them. Our guidance adds one more: stopping comes first. Take the system off the market, with the kill switch from session six, and only then fix. A rollback tried on a live, misbehaving system is a second experiment, running at machine speed.",
    ),

    example(
      "The bad morning's release",
      env(
        "example",
        "Suppose the release has a fault: 500-share buys, 40 a second, each inside the per-order limit.",
        { number: 1 },
      ) +
        `<p><b>Normal position limit, 50,000 shares</b>: trips after 100 orders, 2.5 seconds, 2.5 million dollars held.</p>` +
        `<p><b>First day at a tenth, 5,000 shares</b>: trips after 10 orders, a quarter of a second, 250,000 dollars held.</p>` +
        `<p>Cost on a normal day: for one day the desk holds at most 5,000 shares, and misses some trades.</p>`,
      "Back to the bad morning, and its release. ACME is a made-up stock. The fault sends buys of five hundred shares, forty a second, each inside the per-order limit. The normal position limit, fifty thousand shares, trips after a hundred orders: two and a half seconds, with two and a half million dollars held. Now start small: for the first day, a tenth of that limit, five thousand shares. It trips after ten orders, a quarter of a second, with two hundred fifty thousand dollars held. The cost on a normal day: the desk may miss some trades.",
    ),
    example(
      "Knight: eight servers, one missed",
      figure(SERVERS, 1, "Servers 1 to 7 got the new code. Server 8 did not.") +
        `<p>The SEC's order says Knight put new code into its order router in stages from 27 July 2012. It was to replace old code called “Power Peg”, which stayed “present and callable”. The new code reused Power Peg's flag.</p>` +
        `<p>A technician missed one server of eight. No second technician reviewed it, and no written procedure required one.</p>`,
      "Now Knight Capital, in full, as the SEC's order tells it. Knight was preparing its order router for a new program at the New York Stock Exchange, starting on the first of August, 2012. The new code was to replace an old function, Power Peg, unused for years. But Power Peg was still on the servers, present and callable, and the new code reused its flag. From the twenty-seventh of July the code went on a few servers a day. A technician missed one of the eight. No second technician reviewed the work, and no written procedure required one.",
    ),
    example(
      "Knight: forty-five minutes",
      `<p>1 August 2012: the reused flag woke Power Peg, which ignored fills. One attempted fix “worsened the problem”: the other seven servers ran it too.</p>` +
        table(
          1,
          "The SEC's order counts.",
          ["Item", "Count"],
          [
            ["Orders in", "212 retail orders"],
            ["Executions", "over 4 million"],
            ["Shares", "more than 397 million"],
            ["Net long", "about $3.5 billion"],
            ["Net short", "about $3.15 billion"],
            ["Loss", "over $460 million"],
          ],
        ),
      "On the first of August, orders carrying the reused flag reached the eighth server and woke Power Peg. Its stop-when-filled check no longer worked, so it sent child orders without regard to the executions already received. One of Knight's attempted fixes made it worse. Knight uninstalled the new code from the seven good servers, and the order says this worsened the problem: those servers now ran Power Peg too. From two hundred twelve small retail orders, the router produced over four million executions in about forty-five minutes. Knight ended billions long and billions short, and lost over four hundred sixty million dollars.",
    ),

    questionSlide({
      id: "tc9-large-order",
      heading: "Release like an order",
      stem: "A desk will release new algo code before Monday's open. Which plan treats the release like a large order?",
      options: [
        "Every server at once, so they all match",
        "A lab test only, then the full limits live",
        "One server, low limits, a way back ready",
        "Friday night, with the review left to Monday",
      ],
      answer: 2,
      why: "A large order gets four questions: how big, who approved it, how fast does it go in, and how do I cancel it. A release gets the same four: start small, a second person, stages, and a way back.",
      say: "A desk will release new algo code before Monday's open. Which plan treats the release like a large order? Tap the answer you think is right.",
      teaches: heading("Principle", "A release is a risk event"),
    }),
    questionSlide({
      id: "tc9-reused-flag",
      heading: "The old switch",
      stem: "A new feature needs a switch. An old switch, peg, is unused, but its old code is still on the servers. What does the rule say?",
      options: [
        "Delete the old code and add a new flag",
        "Reuse peg, since the switch is already wired in",
        "Reuse peg, and add a comment about the change",
        "Keep the old code, in case it is needed again",
      ],
      answer: 0,
      why: "Dead code is still code something can run, so delete it. And a new meaning gets a new flag: reuse an old one, and any copy of the old code reads it with its old meaning.",
      say: "A new feature needs a switch. An old switch, peg, is unused, but its old code is still on the servers. What does the rule say? Tap the answer you think is right.",
      teaches: heading("Rules", "Dead code, and flags never reused"),
    }),
    questionSlide({
      id: "tc9-way-back",
      heading: "Before the rollback",
      stem: "A release misbehaved at 9:31, and trading is already stopped. Going back means old code on every server, while today's new flag stays switched on. What must be checked before the rollback?",
      options: [
        "Which server was the first to fail",
        "Whether going back is quicker than fixing it",
        "Whether the exchange is still open",
        "What the old code does with today's flag",
      ],
      answer: 3,
      why: "Going back is itself a change. The old version has never run with today's settings and flags, so check what it does with them before you put it on a live system.",
      say: "A release misbehaved at nine thirty-one, and trading is already stopped. Going back means old code on every server, while today's new flag stays switched on. What must be checked before the rollback? Tap the answer you think is right.",
      teaches: heading("Rules", "Know the way back"),
    }),
    questionSlide({
      id: "tc9-start-small",
      heading: "A tenth of the limit",
      stem: "The release's first day has a 5,000-share position limit, a tenth of normal. The fault sends 500-share buys, 40 a second. When does the limit trip?",
      options: [
        "After 100 orders, in two and a half seconds",
        "After 10 orders, in a quarter of a second",
        "After 10 orders, in two and a half seconds",
        "After 40 orders, in one full second",
      ],
      answer: 1,
      why: "5,000 shares at 500 a time is 10 orders. At 40 orders a second, 10 orders take a quarter of a second, with 250,000 dollars held. The normal 50,000-share limit would take 100 orders and 2.5 seconds.",
      say: "The release's first day has a five thousand share position limit, a tenth of normal. The fault sends buys of five hundred shares, forty a second. When does the limit trip? Tap the answer you think is right.",
      teaches: heading("Cases", "The bad morning's release"),
    }),
    questionSlide({
      id: "tc9-fix-worse",
      heading: "The attempted fix",
      stem: "In the SEC's order, one of Knight's attempts to fix the problem was to uninstall the new code from the seven servers that had it. What did that do?",
      options: [
        "It woke Power Peg on those servers too",
        "It stopped the orders within a minute",
        "It changed nothing, as the fault was on one server",
        "It moved the fault to the exchange's systems",
      ],
      answer: 0,
      why: "The order says the action worsened the problem: with the new code gone, more incoming parent orders activated the Power Peg code that was still present on those servers.",
      say: "In the SEC's order, one of Knight's attempts to fix the problem was to uninstall the new code from the seven servers that had it. What did that do? Tap the answer you think is right.",
      teaches: heading("Cases", "Knight: forty-five minutes"),
    }),
  ],
};

export default deck;
