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
 * Session 1 of the Trading system controls course: why controls exist. Principle: an automated
 * system makes its mistakes at machine speed, so the control must be automatic and independent of
 * the thing it guards. Rules: layers of defence, prevent, detect and respond, independence, failing
 * closed, and not leaning on the next layer. Cases: the bad morning with no controls, and the
 * headline of Knight Capital. Every fact is in `trading-controls/sources-01-03.md`.
 */

const SOURCE_KN = `<span class="small">SEC order on Knight Capital, 16 Oct 2013</span>`;

/** The five layers of defence, top to bottom, and what each can see. */
const LAYERS = `<svg viewBox="0 0 360 214" width="360" role="img" aria-label="Five layers, top to bottom: the algo, the gateway, the broker, the exchange, and the checks after the trade. Beside each, what it can see.">
<rect class="part" x="2" y="2" width="128" height="30"/><text x="12" y="22">The algo</text>
<text x="142" y="22">knows what it meant</text>
<line class="line" x1="66" y1="32" x2="66" y2="44"/>
<rect class="part" x="2" y="44" width="128" height="30"/><text x="12" y="64">The gateway</text>
<text x="142" y="64">sees the firm's orders</text>
<line class="line" x1="66" y1="74" x2="66" y2="86"/>
<rect class="part" x="2" y="86" width="128" height="30"/><text x="12" y="106">The broker</text>
<text x="142" y="106">sees all its clients</text>
<line class="line" x1="66" y1="116" x2="66" y2="128"/>
<rect class="part" x="2" y="128" width="128" height="30"/><text x="12" y="148">The exchange</text>
<text x="142" y="148">sees all firms</text>
<line class="line" x1="66" y1="158" x2="66" y2="170"/>
<rect class="part on" x="2" y="170" width="128" height="30"/><text x="12" y="190">After the trade</text>
<text x="142" y="190">sees positions, profit</text>
</svg>`;

const deck: DeckSource = {
  id: "trading-controls-01-why-controls",
  version: 1,
  title: "Why controls exist",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 1 of 13. Why trading systems need controls: layers of defence, prevent, detect and respond, independence, and failing closed. One precedent: Knight Capital, 2012. Incident facts are from the sources named.",
      "Welcome to session one of thirteen, on trading system controls. This course asks one question of a trading system: what stops it doing harm? Today we ask why controls exist at all. First the principle, then five rules: layers, prevent detect and respond, independence, failing closed, and not leaning on the next layer. Then a made-up bad morning, and the headline of one real case, Knight Capital. Five questions close the session.",
    ),

    principle(
      "Speed turns a slip into a disaster",
      `<p>A person's slip is one wrong order. A program's slip is that order again and again, faster than anyone can read.</p>` +
        env(
          "warning",
          `“In the absence of appropriate controls, the speed with which automated trading systems enter orders into the marketplace can turn an otherwise manageable error into an extreme event with potentially wide-spread impact.”<br>${SOURCE_KN}`,
        ),
      "Why do trading systems need controls at all? Because of speed. A person who makes a slip sends one wrong order, and usually sees it. A program that makes the same slip sends the wrong order again and again, faster than anyone can read. The SEC said as much in its order on Knight Capital: without appropriate controls, the speed of automated trading can turn an otherwise manageable error into an extreme event. The error is no bigger. It is only faster, and that changes what a defence has to look like.",
    ),
    principle(
      "Automatic, and independent",
      env(
        "theorem",
        "A control on a trading system must be <b>automatic</b>, and <b>independent</b> of the thing it guards.",
        { label: "Principle" },
      ) +
        `<p><b>Automatic</b>: it acts at machine speed, with no one deciding.</p>` +
        `<p><b>Independent</b>: the bug that breaks the algo cannot also break the control.</p>` +
        `<p class="small">The principle of this course.</p>`,
      "So here is the principle. A control must be automatic, and independent of the thing it guards. Automatic, because the mistake arrives at machine speed, and a control that waits for a person works at human speed. Independent, because a control that lives inside the algo shares its bugs: the same release, the same server, the same wrong number. If the algo breaks, that control breaks with it, and you have no control at all. The rest of this course applies the principle, layer by layer.",
    ),

    rule(
      "Layers of defence",
      figure(
        LAYERS,
        1,
        "Five layers of defence. Each sees what the others cannot.",
      ) + `<p>No one layer sees everything.</p>`,
      "The first rule: build layers. On most markets, an order meets five layers of defence. First, the algo's own checks. Second, the gateway, which every order from the firm passes through. Third, the broker, if you reach the market through one. Fourth, the exchange. And fifth, the checks after the trade, such as positions and profit and loss: they cannot undo a trade, but they can catch it and stop the next ones. Each layer sees something the others cannot. The algo knows what it meant. The exchange sees all the firms. No single layer sees everything.",
    ),
    rule(
      "Prevent, detect, respond",
      `<p><b>Prevent</b>: stop the order before it leaves. A limit rejects it.</p>` +
        `<p><b>Detect</b>: see that something is wrong. An alert fires.</p>` +
        `<p><b>Respond</b>: act on it. Cancel the open orders, stop the strategy.</p>` +
        `<p class="small">Our guidance: prevent what you can. Detect and respond cover the rest.</p>`,
      "The second rule: every control does one of three jobs. Prevent: stop the order before it leaves, such as a limit that rejects it. Detect: notice that something is wrong, such as an alert when a position grows too fast. Respond: act on what was detected, by cancelling open orders or stopping a strategy. Prevent is best, because nothing has traded yet. But some errors do not look wrong until orders are out, so detect and respond are not optional. A detect with no respond is only a message that someone must read in time.",
    ),
    rule(
      "Is it independent?",
      `<p>Our guidance: ask three questions of any control.</p>` +
        steps([
          "Who runs it? Not the algo's own process.",
          "What does it read? Its own copy of orders and positions.",
          "Who can change it? Not only the algo's team.",
        ]) +
        `<p class="small">Three honest answers: a control. Otherwise: a feature of the algo.</p>`,
      "The third rule makes independent concrete. Our guidance is to ask three questions of any control. Who runs it? If the algo runs its own check, in its own process, a crash or a bad release takes both. What does it read? If the check uses the algo's own count of fills, a bug in that count blinds the check too. And who can change it? If the people who build the algo can quietly raise its limits, the limit is only a suggestion. Honest answers tell you whether you have a control, or just a feature of the thing you wanted controlled.",
    ),
    rule(
      "Fail closed",
      env(
        "definition",
        `${hl("Fail closed")}: when a control cannot decide, it stops the order.`,
      ) +
        `<p>The price feed is down. The position is unknown. The check is slow. In all three: stop.</p>` +
        `<p class="small">Our guidance, for any order that adds risk. The cost: trading pauses when the check breaks.</p>`,
      "The fourth rule: when a control cannot decide, it stops the order. We call that failing closed. Suppose the price feed is down, so the gateway has no reference price. It cannot tell whether an order is sensible. Failing open would let the order through, on the hope that all is well. Failing closed rejects it. The cost is plain: when the check breaks, trading pauses, for orders that add risk at least. That is a cost you choose in advance, on a quiet day, rather than discover on a bad one.",
    ),
    rule(
      "Do not lean on the next layer",
      `<p>Each team is tempted to say: the next layer will catch it.</p>` +
        env(
          "example",
          "Suppose the algo skips its size check, because the gateway has one. Later the gateway check is removed. No layer is left.",
        ) +
        `<p class="small">Our guidance: build each layer as if the others were missing.</p>`,
      "The fifth rule is about people. Layers fail when each team leans on the next. The algo's author skips a size check, because the gateway has one. The gateway's author skips a check, because the exchange will catch it. Then one layer is changed, and the check that everyone leaned on is gone. Our guidance: build each layer as if the others were missing. Layers are there for the day one of them fails. They are not a reason to build any of them weakly.",
    ),

    example(
      "The bad morning",
      env(
        "example",
        "Suppose ACME, a made-up stock, trades at about $50, and about 4,000,000 shares in a normal day. The desk's algo engine sends about 2 orders a second.",
        { number: 1 },
      ) +
        `<p>A new release goes live before the open. At 9:30:00 a fault makes it buy 500 ACME shares at the market, 40 times a second. It does not stop when they fill.</p>` +
        `<p>Suppose no control watches it.</p>`,
      "Now the cases. Our running story is the bad morning. Suppose ACME, a made-up stock, trades at about fifty dollars, and about four million shares change hands in a normal day. The desk's algo engine normally sends about two orders a second. A new release goes live before the open. At nine thirty, a fault makes it buy five hundred shares at the market, forty times a second, and it does not stop when they fill. Each order is small. Suppose no control watches it. We will return to this morning in every session.",
    ),
    example(
      "One minute, no controls",
      table(
        1,
        "The bad morning, with no controls.",
        ["After", "Shares", "Value"],
        [
          ["1 second", "20,000", "$1 million"],
          ["10 seconds", "200,000", "$10 million"],
          ["1 minute", "1,200,000", "$60 million"],
        ],
      ) +
        `<p>That is 30 percent of ACME's normal day, in one minute. Suppose a person needs that minute to notice and stop it.</p>`,
      "Here is the cost, second by second. Forty orders a second, five hundred shares each, is twenty thousand shares a second, about a million dollars. After ten seconds, two hundred thousand shares, ten million dollars. After one minute, one million two hundred thousand shares, sixty million dollars. That is thirty percent of ACME's normal day, bought in sixty seconds. Suppose a person needs a minute to notice, find the right screen, and stop it. By then it is done. That is the gap a control must close: not a minute, but a second.",
    ),
    example(
      "Knight Capital: the headline",
      `<p><b>When</b>: 1 August 2012, over 45 minutes.</p>` +
        `<p><b>How</b>: from 212 small retail orders, Knight's router sent “millions of orders into the market”.</p>` +
        `<p><b>Result</b>: over 4 million executions in 154 stocks, “for more than 397 million shares”. Knight “lost over $460 million”.</p>` +
        `<p><b>Meanwhile</b>: Knight “remained connected to the markets and continued to send orders”.</p>` +
        `<p class="small">The SEC's order says so; Knight settled without admitting or denying. Our reading: people at human speed, a fault at machine speed.</p>`,
      "Now the real precedent: Knight Capital. Here is only the headline; session nine tells the whole story. On the first of August, 2012, says the SEC's order, Knight's automated order router, working through just two hundred and twelve small retail orders, sent millions of orders into the market in forty-five minutes. Over four million executions, in one hundred fifty-four stocks, for more than three hundred ninety-seven million shares. Knight lost over four hundred sixty million dollars. While its staff worked on the problem, Knight stayed connected to the markets and kept sending orders. Our reading: people working at human speed, against a fault at machine speed.",
    ),

    questionSlide({
      id: "tc1-human-speed",
      heading: "Watching is not enough",
      stem: "A desk's only safeguard against a runaway algo is a trader watching a screen. The algo sends 40 orders a second. What does the principle say?",
      options: [
        "Fine: a trained trader reacts in time",
        "The control must be automatic",
        "Add a second trader to watch the screen",
        "Slow the algo so a person can keep up",
      ],
      answer: 1,
      why: "Mistakes arrive at machine speed, so a control that waits for a person works at human speed. The principle: the control must be automatic, and independent of the thing it guards.",
      say: "A desk's only safeguard against a runaway algo is a trader watching a screen. The algo sends forty orders a second. What does the principle say? Tap the answer you think is right.",
      teaches: heading("Principle", "Automatic, and independent"),
    }),
    questionSlide({
      id: "tc1-shared-count",
      heading: "The blind check",
      stem: "An algo checks its position against its limit, using its own count of fills. A bug makes it miss every fill. What happens to the check?",
      options: [
        "It rejects every order",
        "It still works: the limit is in the code",
        "It never trips: it shares the count",
        "It works for new orders only",
      ],
      answer: 2,
      why: "The check reads the algo's own count, so a bug in the count blinds both. It is not independent: it fails with the thing it guards. An independent check would keep its own copy of the fills.",
      say: "An algo checks its position against its limit, using its own count of fills. A bug makes it miss every fill. What happens to the check? Tap the answer you think is right.",
      teaches: heading("Rules", "Is it independent?"),
    }),
    questionSlide({
      id: "tc1-no-price",
      heading: "No price, no order",
      stem: "A gateway check needs a reference price for ACME. The price feed is down. The check is built to fail closed. A new buy order arrives. What happens?",
      options: [
        "It is stopped: no price, no order",
        "It is sent: no price, no objection",
        "It is sent at the last known price",
        "It is sent after a one-second wait",
      ],
      answer: 0,
      why: "Failing closed means that when the control cannot decide, the order stops. Failing open would let an unchecked order through. The cost is that trading pauses until the price returns.",
      say: "A gateway check needs a reference price for ACME. The price feed is down. The check is built to fail closed. A new buy order arrives. What happens? Tap the answer you think is right.",
      teaches: heading("Rules", "Fail closed"),
    }),
    questionSlide({
      id: "tc1-ten-seconds",
      heading: "Ten seconds",
      stem: "In the bad morning, with no controls, how many ACME shares have been bought after 10 seconds?",
      options: ["20,000", "400", "1,200,000", "200,000"],
      answer: 3,
      why: "40 orders a second of 500 shares is 20,000 shares a second. In 10 seconds that is 200,000 shares, about 10 million dollars.",
      say: "In the bad morning, with no controls, how many ACME shares have been bought after ten seconds? Tap the answer you think is right.",
      teaches: heading("Cases", "One minute, no controls"),
    }),
    questionSlide({
      id: "tc1-knight-stop",
      heading: "Meanwhile, at Knight",
      stem: "While Knight's staff worked on the fault, the SEC's order says Knight “remained connected to the markets and continued to send orders”. By the principle, what was needed?",
      options: [
        "A quicker phone call to the technology staff",
        "A louder alert on every trader's screen",
        "An automatic control outside the router",
        "A second team to review the fault later",
      ],
      answer: 2,
      why: "People work at human speed and the fault ran at machine speed. The principle: the control must be automatic, and independent of the thing it guards. A louder alert or a quicker call still waits for a person.",
      say: "While Knight's staff worked on the fault, the SEC's order says Knight remained connected to the markets and continued to send orders. By the principle, what was needed? Tap the answer you think is right.",
      teaches: heading("Cases", "Knight Capital: the headline"),
    }),
  ],
};

export default deck;
