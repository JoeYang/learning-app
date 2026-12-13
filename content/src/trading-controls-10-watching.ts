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
 * Session 10 of the trading controls course: who watches, and who may act. Principle: a control
 * that nobody watches is a log line, so an alert must reach someone who can act and who is
 * allowed to. Rules: what to watch, few alerts with an owner, alerts that are read in seconds,
 * who may stop trading decided in advance, drills. Cases: the bad morning, who sees what and
 * when; Citigroup, 2 May 2022, the person and the pop-up; one slide on Knight's e-mails. Every
 * fact about a real event is in `trading-controls/sources-10-11.md`.
 */

/** The chain of an alert, and the test at each link. */
const CHAIN = `<svg viewBox="0 0 360 80" width="360" role="img" aria-label="A chain from an alert to a person to a stop, with a test under each link: does it reach them, can they read it in seconds, are they allowed to act.">
<rect class="part" x="2" y="6" width="96" height="34"/><text x="50" y="28" text-anchor="middle">Alert</text>
<line class="line" x1="98" y1="23" x2="132" y2="23"/>
<rect class="part on" x="132" y="6" width="96" height="34"/><text x="180" y="28" text-anchor="middle">Person</text>
<line class="line" x1="228" y1="23" x2="262" y2="23"/>
<rect class="part" x="262" y="6" width="96" height="34"/><text x="310" y="28" text-anchor="middle">Stop</text>
<text x="50" y="66" text-anchor="middle">1 reaches</text>
<text x="180" y="66" text-anchor="middle">2 is read</text>
<text x="310" y="66" text-anchor="middle">3 may act</text>
</svg>`;

const deck: DeckSource = {
  id: "trading-controls-10-watching",
  version: 1,
  title: "Watching: alerts and people",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 10 of 13. A control that nobody watches is a log line: an alert has to reach someone who can act, and who is allowed to. Incident facts are from the sources named.",
      "Welcome to session ten of thirteen, on watching: alerts and people. Until now, most of the controls stopped an order by themselves. This session is about the controls that only tell a person, and why that person matters as much as the code. First the principle, then five rules, then three cases: the bad morning, Citigroup Global Markets in 2022, and a callback to Knight Capital. Five questions close the session.",
    ),

    principle(
      "Telling is not stopping",
      `<p>Some controls stop an order by themselves, like a hard block. Many only <b>tell someone</b>: a warning, an alert, a dashboard.</p>` +
        `<p>The telling kind works only if a person sees it, understands it and acts.</p>` +
        env("warning", "A control nobody watches is a log line."),
      "So far, most of the controls in this course stopped an order on their own. Some controls cannot. A warning on a screen, an alert on a pager, a dashboard on the wall: each one only tells someone. That someone has to see it, understand it and decide to act, at human speed, while the system runs at machine speed. If nobody does, the control did nothing. It is a log line, written down and never read. So the people, and the path an alert takes to reach them, are part of the system, and they need design as much as the code does.",
    ),
    principle(
      "Reach, read, allowed",
      figure(CHAIN, 1, "An alert is a chain of three tests.") +
        env(
          "theorem",
          "An alert must reach someone who can act, and who is allowed to.",
          { label: "Principle" },
        ),
      "An alert is a chain, and any link can break. First, it has to reach a person, now, and not an inbox that is read tomorrow. Second, the person has to read and understand it in seconds, because a machine is still working while they read. Third, the person has to be allowed to stop trading, without waiting for someone else to say yes. That is the principle of this session: an alert must reach someone who can act, and who is allowed to. Fail any one of the three, and the alert is a log line.",
    ),

    rule(
      "Four numbers to watch",
      `<p>Watch what the system <b>holds</b> and what it <b>does</b>.</p>` +
        table(
          1,
          "Four numbers, each against its normal.",
          ["Watch", "What it shows"],
          [
            ["Position", "what you hold now"],
            ["Profit and loss", "made or lost today"],
            ["Reject rate", "orders refused, of those sent"],
            ["Fill rate", "orders that trade, of those sent"],
          ],
        ) +
        `<p class="small">Compare each with a normal morning. The change is the signal.</p>`,
      "Four numbers cover most of what a desk needs to see. Position: what you hold right now. Profit and loss: what you have made or lost today. Reject rate: the share of orders that were refused, which jumps when a setting or an input is bad. Fill rate: the share of orders that trade, which can move sharply when prices are wrong. One number alone means little. Compare each with a normal morning at the same hour, and the change is the signal. Different failures show in different numbers, so watch all four.",
    ),
    rule(
      "Few alerts, each with an owner",
      `<p>An alert that fires all day is soon ignored. Give every alert three things:</p>` +
        steps([
          "A plain line: what is wrong, and how big",
          "One owner on shift. Not acknowledged in a set time? It goes to the cover.",
          "A first step to take",
        ]) +
        `<p class="small">Our guidance: an alert that never needs action becomes a report, or is deleted.</p>`,
      "Every alert costs attention, and attention is the thing that runs out. An alert that fires all day teaches people to ignore it, and then they ignore the one that matters. So give each alert three things. A plain line that says what is wrong and how big it is. One owner on shift, by role. If the owner does not acknowledge the alert in a set time, it goes to the cover. And a first step to take. Our guidance is simple: if an alert never needs action, make it a report, or delete it. Few alerts, each one owned.",
    ),
    rule(
      "Readable in seconds",
      `<p>Our guidance for the screen that carries an alert:</p>` +
        steps([
          "One alert for one problem",
          "The worst first, never buried in a list",
          "The size and the next step, in one line",
        ]) +
        `<p>For example: <i>ACME position 120,000, limit 50,000. Stop strategy A.</i></p>`,
      "The person reading an alert has seconds, not minutes. So design the screen for that person. One alert for one problem, so that nothing is hidden inside a bigger message. The worst first, never buried in the middle of a list. And the size of the problem and the next step in one line. For example: ACME position one hundred and twenty thousand, limit fifty thousand, stop strategy A. A long wall of text that mixes small things with large ones is a log line in a pop-up.",
    ),
    rule(
      "Decide who may stop, in advance",
      `<p>Our guidance: when an alert fires, nobody should ask who decides. Before the day starts, write down:</p>` +
        steps([
          "Who may stop each strategy, the desk and the firm",
          "That they may stop at once, and explain afterwards",
          "Who covers when they are away",
        ]) +
        `<p class="small">Session 6 built the switch. This is the decision to press it.</p>`,
      "Session six built the kill switch. This rule is about the hand on it. If the person who sees the alert must first find a manager and ask, every second of that search is paid for in the market. So decide before the day starts, and write it down. Who may stop each strategy, the desk and the firm. That they may stop at once, and explain afterwards. And who covers when they are away, including handovers, leave and holidays: when the duty to watch changes hands, the owner of the alert must change with it.",
    ),
    rule(
      "Run drills",
      `<p>Our guidance: test the alert path before the real day does.</p>` +
        steps([
          "Announce a window, then send a marked test alert",
          "Time it, from alert to the stop of a test strategy",
          "Note who was missing, and what failed",
          "Fix it, then run it again",
        ]) +
        `<p class="small">Drill the night, the handover and the holiday too.</p>`,
      "Nobody knows how an alert path works until it has been used. So practise. Announce a window, then send a marked test alert and watch what happens. Time it, from the alert to the moment a test strategy stops. Note who was missing, who did not know, and what failed. Fix it, and run it again. Our guidance is to drill the awkward times as well: the night shift, the handover between teams, and the holiday morning, because that is when the usual people are not there.",
    ),

    example(
      "Who sees what, and when",
      `<p>Suppose a position alert at the desk's 50,000-share limit fires 2.5 seconds in, and reaches the support person on call. Every order fills, so the reject rate stays at zero: the position is the signal.</p>` +
        table(
          2,
          "Suppose these times after the first order. No other layer acts. ACME is made up: 50 dollars, 1 million dollars a second.",
          ["The person", "ACME bought"],
          [
            ["may stop it, at 30 s", "600,000 shares, $30M"],
            ["must ask first, at 1 min", "1,200,000 shares, $60M"],
          ],
        ),
      "Back to the bad morning, with no other layer acting. ACME is made up: fifty dollars a share, one million dollars a second. Suppose a position alert, set at the desk's limit of fifty thousand shares, fires two and a half seconds in and reaches the person on call. Every order fills, so the reject rate stays at zero: the position is the signal. Suppose a person who may stop trading does so thirty seconds after the first order: six hundred thousand shares, thirty million dollars. If they must first ask the desk head, and it takes a minute: one point two million shares, sixty million dollars. The permission cost thirty million.",
    ),
    example(
      "Citi: 711 warnings",
      `<p>2 May 2022. The FCA's final notice on Citigroup Global Markets, “Citigroup’s international broker-dealer”, says a trader's pop-up listed <b>711 warnings</b>, hard and soft together. Only <b>18 lines</b> showed without scrolling.</p>` +
        `<p>The trader overrode the soft warnings without scrolling, then clicked OK. US$1.4bn of sell orders traded.</p>` +
        `<p>At 09:07 the trader saw an unexpected short position, and cancelled at 09:10.</p>` +
        `<p class="small">The desk on watch did not escalate 284 information alerts.</p>`,
      "On the second of May 2022, according to the FCA's final notice on Citigroup Global Markets, Citigroup's international broker-dealer, a trader meant to sell a basket worth fifty eight million dollars and put the figure in the wrong field. At 8:56 a pop-up listed seven hundred and eleven warnings, hard and soft together, and only eighteen lines were visible without scrolling. The trader overrode the soft warnings without scrolling. At 9:07, the trader looked at their own position, saw a short they did not expect, and cancelled at 9:10. Meanwhile, the desk on watch had not escalated two hundred and eighty four information alerts.",
    ),
    example(
      "Knight: 97 e-mails",
      `<p>1 August 2012, before the open. The SEC's order says an internal system sent <b>97 automated e-mails</b> to a group of Knight personnel, from about 8:01 a.m.</p>` +
        `<p>“Knight did not design these types of messages to be system alerts, and Knight personnel generally did not review them when they were received.”</p>` +
        `<p>They were “not acted upon before the market opened”.</p>`,
      "A callback to Knight Capital, whose story session nine told. On the morning of the first of August 2012, before the market opened, an internal system sent ninety seven automated e-mails to a group of Knight personnel, from about eight in the morning. They referenced the order router and named an error. The SEC's order says Knight did not design these messages to be system alerts, and personnel generally did not review them. They were not acted upon before the market opened. An e-mail to a group, with no owner and no next step, is a log line.",
    ),

    questionSlide({
      id: "tc10-not-allowed",
      heading: "Allowed to act",
      stem: "An alert reaches the support analyst within a second, and they understand it at once. But only the desk head may stop trading, and the head cannot be reached. Which test fails?",
      options: [
        "It never reaches anyone on shift",
        "It cannot be read in a few seconds",
        "The analyst may not act on it",
      ],
      answer: 2,
      why: "The alert reached a person, and they understood it, so two tests passed. The third failed: the person who saw it was not allowed to stop trading. Decide who may stop, in advance.",
      say: "An alert reaches the support analyst within a second, and they understand it at once. But only the desk head may stop trading, and the head cannot be reached. Which test fails? Tap the answer you think is right.",
      teaches: heading("Principle", "Reach, read, allowed"),
    }),
    questionSlide({
      id: "tc10-which-number",
      heading: "Which number shows it?",
      stem: "A buy-only algo keeps buying ACME at a flat 50 dollars. Every order fills, as on a normal morning. Which number shows the fault?",
      options: ["Position", "Profit and loss", "Reject rate", "Fill rate"],
      answer: 0,
      why: "A flat price leaves profit and loss flat. Fills and rejects look normal. Only the position grows.",
      say: "A buy-only algo keeps buying ACME at a flat fifty dollars. Every order fills, as on a normal morning. Which number shows the fault? Tap the answer you think is right.",
      teaches: heading("Rules", "Four numbers to watch"),
    }),
    questionSlide({
      id: "tc10-daily-alert",
      heading: "The alert nobody reads",
      stem: "An alert fires about forty times a day. It has never needed any action, and the team has stopped reading it. By our guidance, what should happen to it?",
      options: [
        "Send it to the whole trading desk",
        "Make it louder and more urgent",
        "Add a second alert beside it",
        "Make it a report, or delete it",
      ],
      answer: 3,
      why: "An alert that fires daily and needs no action teaches people to ignore alerts, including the one that matters. Keep few alerts, each with an owner and a next step. The rest become reports.",
      say: "An alert fires about forty times a day. It has never needed any action, and the team has stopped reading it. By our guidance, what should happen to it? Tap the answer you think is right.",
      teaches: heading("Rules", "Few alerts, each with an owner"),
    }),
    questionSlide({
      id: "tc10-cost-of-asking",
      heading: "The cost of asking",
      stem: "In the bad morning, ACME is bought at 1 million dollars a second. The alert reaches the person within seconds, but they must ask the desk head first, and press stop 40 seconds after the first order. How much has the desk bought?",
      options: [
        "4 million dollars",
        "40 million dollars",
        "80 million dollars",
        "400 million dollars",
      ],
      answer: 1,
      why: "The buying runs at 1 million dollars a second, 20,000 shares at 50 dollars. Forty seconds is 40 million dollars. Each second spent asking for permission is paid for in the market.",
      say: "In the bad morning, ACME is bought at one million dollars a second. The alert reaches the person within seconds, but they must ask the desk head first, and press stop forty seconds after the first order. How much has the desk bought? Tap the answer you think is right.",
      teaches: heading("Cases", "Who sees what, and when"),
    }),
    questionSlide({
      id: "tc10-the-popup",
      heading: "The pop-up",
      stem: "Citi's pop-up mixed 711 hard and soft warnings in one list, 18 lines visible at a time. Which rule of this session did that screen break?",
      options: [
        "Decide who may stop trading, in advance",
        "Run drills on the night and the holiday",
        "The worst first, not buried in a list",
        "Watch the fill rate against its normal",
      ],
      answer: 2,
      why: "The FCA's notice says the 711 messages were listed in a single alert where only the first 18 lines were immediately visible. A screen for a person with seconds puts the worst first, and does not bury it in a list.",
      say: "Citi's pop-up mixed seven hundred and eleven hard and soft warnings in one list, eighteen lines visible at a time. Which rule of this session did that screen break? Tap the answer you think is right.",
      teaches: heading("Rules", "Readable in seconds"),
    }),
  ],
};

export default deck;
