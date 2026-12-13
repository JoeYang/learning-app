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
 * Session 12 of the trading system controls course: the rule book. Principle: regulators turned
 * these lessons into duties, and the firm with market access answers for every order. Rules: the
 * US market access rule (SEC Rule 15c3-5) and the EU's rules for algorithmic trading (Delegated
 * Regulation 2017/589, "RTS 6"). Cases: the bad morning against the rule book, Knight's penalty,
 * and Wedbush. Every fact is in `trading-controls/sources-12-13.md`.
 */

const SRC_ADO = `<span class="small">SEC release adopting the rule, 2010</span>`;
const SRC_MAR = `<span class="small">17 CFR 240.15c3-5</span>`;

const deck: DeckSource = {
  id: "trading-controls-12-rule-book",
  version: 1,
  title: "The rule book",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 12 of 13. Regulators turned these lessons into duties: the US market access rule, the EU's rules for algorithmic trading, and two firms that were penalised. Incident facts are from the sources named.",
      "Welcome to session twelve of thirteen, on the rule book. The earlier sessions built controls. Now we ask who is required to have them. We read the United States market access rule and the European rules for algorithmic trading in their own words, then look at two firms that were penalised. Five questions close the session.",
    ),

    principle(
      "Why the duty is written down",
      env(
        "note",
        `The rule is designed so that brokers “appropriately control the risks associated with market access, so as not to jeopardize their own financial condition, that of other market participants, the integrity of trading on the securities markets, and the stability of the financial system.”<br>${SRC_ADO}`,
      ),
      "The earlier sessions built controls. Why would the law step in? Because a runaway order does not stay with its sender. The other side of every bad trade is somebody else, and a fast error can reach a whole market. When the SEC adopted its market access rule in 2010, it gave this reason. Brokers must appropriately control the risks of market access, so as not to jeopardize their own financial condition, that of other market participants, the integrity of trading, and the stability of the financial system. When others pay for a missing control, the control becomes a duty.",
    ),
    principle(
      "Whoever wrote the algo",
      env(
        "note",
        `“…the broker-dealer with market access is legally responsible for all trading activity that occurs under its MPID.” <span class="small">MPID: the firm's code on its orders. SEC release, 2010</span>`,
      ) +
        `<p>The EU's RTS 6, Article 4, says the same of bought-in software: the firm “shall remain fully responsible for its obligations”.</p>` +
        `<p>${hl("The firm with market access answers for every order, whoever wrote the algo.")}</p>`,
      "Here is the principle, and it has a consequence for engineers. The firm with market access answers for every order sent under its name, whoever wrote the algorithm. The SEC's release says the broker is legally responsible for all trading activity under its identifier. The European rule called R T S six says the same about software the firm buys or outsources. In its Article four, the firm remains fully responsible for its obligations. So the author of the code is not the one the regulator asks. It asks the firm whose name is on the order.",
    ),

    rule(
      "The US market access rule",
      `<p>Rule 15c3-5: a broker with market access needs “risk management controls and supervisory procedures”.</p>` +
        table(
          1,
          "Its financial controls, close to our names.",
          ["The rule says", "We call it"],
          [
            ["“in the aggregate”", "sum limits"],
            ["“price or size parameters”", "order checks"],
            ["“over a short period of time”", "speed: size in a window"],
            ["“duplicative orders”", "speed: repeats"],
          ],
        ),
      "Start with the United States. Rule fifteen c three dash five is the market access rule. It requires a broker with market access to keep a system of risk management controls and supervisory procedures, reasonably designed to manage the financial, regulatory, and other risks. Its financial part meets our sessions again. Thresholds in the aggregate are limits on the sum. Price or size parameters are checks on each order. Size over a short period of time, and duplicative orders, are close to our limits on speed: the rule counts size and repeats, not orders a second. It names no numbers: the firm chooses them.",
    ),
    rule(
      "Direct and exclusive control",
      `<p><b>15c3-5(d)</b>: the controls “shall be under the direct and exclusive control of the broker or dealer”.</p>` +
        `<p>Why: a customer holding them “would be policing itself”.</p>` +
        `<p>Exception: specific regulatory controls, never the financial ones, may go by written contract, after due diligence, to a registered broker-dealer customer closer to the end customer.</p>` +
        `<p>Our test: can the customer's release edit a limit? Then the broker lacks control.</p>`,
      "This is the clause that matters most for how you build. The controls must be under the direct and exclusive control of the broker. The SEC explained why: a customer holding them would, in effect, be policing itself. One exception: specific regulatory controls may go, by written contract and after due diligence, to a registered broker or dealer closer to the end customer. The financial controls never can, and the broker is still not relieved of any obligation. Our test: if the customer's release can edit a limit, the broker does not hold it.",
    ),
    rule(
      "Review it, certify it",
      steps([
        "Write it down: “a written description of its risk management controls”, kept as a record.",
        "Review them regularly, and at least “no less frequently than annually”, in writing.",
        "The chief executive certifies it “on an annual basis”.",
      ]) +
        `<p>A rule of thumb of ours: the limit file, the tests, and their results are your evidence.</p>${SRC_MAR}`,
      "The rule does not stop at building the controls. Three duties keep them alive. First, write down a description of the risk management controls and keep it as a record. Second, review the controls regularly and fix what you find promptly. At least once a year, review the business activity, under written procedures, and document the review. Third, the chief executive, or an equivalent officer, certifies each year that the controls comply with the rule. A rule of thumb of ours: treat the limit file, the tests, and their results as the evidence that the certificate rests on.",
    ),
    rule(
      "RTS 6: before it goes live",
      `<p>Regulation (EU) 2017/589, called RTS 6, sets rules for firms in algorithmic trading.</p>` +
        steps([
          "Article 5: test that the algo “does not behave in an unintended manner”",
          "Article 7: test “separated from its production environment”",
          "Article 8: before deployment, “predefined limits” on instruments, orders, positions, venues",
        ]),
      "Now the European side. The Commission's Delegated Regulation twenty seventeen, number five eight nine, is known as R T S six. It sets organisational requirements for investment firms that trade algorithmically. It starts before the code goes live. Article five: test that the algorithm does not behave in an unintended manner. Article seven: do that testing in an environment separated from production. Article eight: before deployment, set predefined limits on the instruments, the orders, the strategy positions, and the venues. That is session nine's start small, written as a duty.",
    ),
    rule(
      "RTS 6: kill and throttle",
      `<p><b>Article 12</b>: “…cancel immediately, as an emergency measure, any or all of its unexecuted orders submitted to any or all trading venues…”</p>` +
        `<p>It must also know “which trading algorithm and which trader, trading desk or, where applicable, which client” is behind each order.</p>` +
        `<p>Article 15(3), a throttle: after “a pre-determined number of repeated executions”, the system is “automatically disabled”.</p>`,
      "Article twelve is the kill function. The firm must be able to cancel immediately, as an emergency measure, any or all of its unexecuted orders, at any or all of the venues it is connected to. Note the reach: not just its own gateway. It must also be able to say which algorithm, and which trader, desk or client, is behind each order. Article fifteen adds a throttle. After a pre-determined number of repeated executions, the system is automatically disabled until a designated staff member switches it on again. Stopping is a duty, and so is knowing who to stop.",
    ),
    rule(
      "RTS 6: the yearly check",
      `<p>Every year: a “self-assessment and validation process”, then a validation report (Article 9).</p>` +
        `<p>Inside it, a stress test (Article 10), kept off production:</p>` +
        steps([
          "<b>Messages</b>: the highest number sent and received in the previous six months, “multiplied by two”",
          "<b>Trading</b>: the highest volume in the previous six months, “multiplied by two”",
        ]),
      "The last duty is a yearly check. Each year the firm must perform a self-assessment and validation process, and on that basis issue a validation report. Inside it sits a stress test. The firm tests that its systems and controls can withstand more flow, using the highest number of messages it sent and received in the previous six months, multiplied by two. A second test does the same with the highest trading volume. And the tests must be run so that they do not affect production.",
    ),

    example(
      "The bad morning, by duty",
      `<p>Suppose the desk trades through a broker, which answers for all 40 orders a second.</p>` +
        table(
          2,
          "Each duty, on the bad morning. M: million dollars.",
          ["The rule says", "Result"],
          [
            ["“duplicative orders”", "the same buy, 40 a second"],
            ["“in the aggregate”", "$2.5M: 100 orders, 2.5&nbsp;s"],
            [
              "“cancel immediately” (EU firm's duty)",
              "kill cancels open orders",
            ],
          ],
        ),
      "Now the bad morning, read against the rule book. Suppose the desk trades through a broker's market access, so the broker answers for all forty orders a second. A check for duplicative orders sees the same buy forty times in the first second. A capital threshold in the aggregate, two and a half million dollars, trips at one hundred orders, two and a half seconds. If the desk were an EU firm, its own kill must cancel what is still open. On a normal morning, none of this refuses anything.",
    ),
    example(
      "Knight: the first case",
      `<p>Knight Capital, 1 August 2012. The SEC's press release: “This is the SEC’s first enforcement action under the market access rule”. <span class="small">Press release 2013-222</span></p>` +
        `<p>The SEC's order says Knight had no controls reasonably designed to stop orders “that exceeded pre-set capital thresholds for the firm, in the aggregate”.</p>` +
        `<p>Settled without admitting or denying the findings. Penalty: $12 million.</p>`,
      "Back to Knight, the case from session one. The SEC's press release called it its first enforcement action under the market access rule. The SEC's order says Knight did not have controls reasonably designed to stop orders that exceeded pre-set capital thresholds for the firm, in the aggregate, a gap you will remember from session four. Knight settled without admitting or denying the findings, and the order set a civil money penalty of twelve million dollars. Session nine tells how that release went wrong.",
    ),
    example(
      "Wedbush: whose settings?",
      `<p>Wedbush Securities, order of 20 November 2014. Wedbush admitted the facts in the order's Annex A.</p>` +
        `<p>Its customers traded from platforms they owned or leased. Wedbush “did not have exclusive control over some of the regulatory risk settings” because “customers had access to set and revise the risk settings”.</p>` +
        `<p>The duty: “direct and exclusive control” (15c3-5(d)). Penalty: $2,447,043.38.</p>`,
      "Our last case is a broker, Wedbush Securities, in an SEC order of November twenty fourteen. Wedbush admitted the facts in the order's annex. Its customers sent orders from trading platforms they owned or leased. The admitted facts say Wedbush did not have exclusive control over some of the regulatory risk settings, because customers had access to set and revise them. That is the direct and exclusive control clause, tested in practice. The order set a civil money penalty of about two point four million dollars.",
    ),

    questionSlide({
      id: "tc12-whoever-wrote-it",
      heading: "The vendor's bug",
      stem: "An EU investment firm buys a trading algo from a vendor. The vendor's code sends bad orders. Under RTS 6, Article 4, whose duties are they?",
      options: [
        "The vendor's, since it wrote the code",
        "The firm's: it stays responsible",
        "The venue's, since it took the orders",
        "Nobody's until a court decides",
      ],
      answer: 1,
      why: "Article 4 says the firm “shall remain fully responsible for its obligations” when it buys or outsources software. The firm answers for every order, whoever wrote the algo.",
      say: "An EU investment firm buys a trading algo from a vendor. The vendor's code sends bad orders. Under R T S six, Article four, whose duties are they? Tap the answer you think is right.",
      teaches: heading("Principle", "Whoever wrote the algo"),
    }),
    questionSlide({
      id: "tc12-own-the-limits",
      heading: "Whose limits?",
      stem: "A US broker gives a trading firm, not a broker-dealer, market access. The firm's credit limits sit in its own platform, and the firm can edit them. May they stay there under Rule 15c3-5?",
      options: [
        "No: the broker must hold them",
        "Yes: the firm knows its own trading best",
        "Yes, if a written contract allows it",
        "No: only the exchange may hold them",
      ],
      answer: 0,
      why: "The controls must be under the broker's “direct and exclusive control”. The contract exception covers only some regulatory controls, and only for a customer that is a registered broker or dealer.",
      say: "A US broker gives a trading firm, not a broker-dealer, market access. The firm's credit limits sit in its own platform, and the firm can edit them. May they stay there under Rule fifteen c three dash five? Tap the answer you think is right.",
      teaches: heading("Rules", "Direct and exclusive control"),
    }),
    questionSlide({
      id: "tc12-kill-reach",
      heading: "How far the kill reaches",
      stem: "A firm's kill button blocks new orders at its own gateway, but cannot cancel orders already resting at the exchange. Does it meet RTS 6, Article 12?",
      options: [
        "Yes: blocking new orders is enough here",
        "No: it must also close the position out",
        "No: it must reach every venue it uses",
        "Yes: the exchange cancels them itself",
      ],
      answer: 2,
      why: "Article 12 asks for the ability to cancel “any or all of its unexecuted orders submitted to any or all trading venues”. Orders already resting at the exchange are unexecuted orders submitted to a venue. Closing the position is a separate decision.",
      say: "A firm's kill button blocks new orders at its own gateway, but cannot cancel orders already resting at the exchange. Does it meet R T S six, Article twelve? Tap the answer you think is right.",
      teaches: heading("Rules", "RTS 6: kill and throttle"),
    }),
    questionSlide({
      id: "tc12-stress-test",
      heading: "Twice the peak",
      stem: "Suppose a firm's highest message rate in the last six months, sent and received, was 6 a second. Under RTS 6, Article 10, how fast must the yearly stress test send?",
      options: [
        "3 messages a second",
        "6 messages a second",
        "8 messages a second",
        "12 messages a second",
      ],
      answer: 3,
      why: "Article 10 sets the test at the highest number of messages in the previous six months, “multiplied by two”: twice 6 is 12 a second, not 6 plus 2, and not half.",
      say: "Suppose a firm's highest message rate in the last six months, sent and received, was six a second. Under R T S six, Article ten, how fast must the yearly stress test send? Tap the answer you think is right.",
      teaches: heading("Rules", "RTS 6: the yearly check"),
    }),
    questionSlide({
      id: "tc12-wedbush-settings",
      heading: "Whose settings?",
      stem: "A US broker's sponsored customer leases a platform that holds the regulatory risk settings. The customer can revise them; the broker can only view them. As in Wedbush, which duty does that break?",
      options: [
        "The yearly chief executive certificate",
        "The written description of controls",
        "Direct and exclusive control",
        "The EU kill function",
      ],
      answer: 2,
      why: "Wedbush admitted it “did not have exclusive control over some of the regulatory risk settings” because “customers had access to set and revise the risk settings”. That breaks the duty of direct and exclusive control, rule 15c3-5(d).",
      say: "A US broker's sponsored customer leases a platform that holds the regulatory risk settings. The customer can revise them; the broker can only view them. As in Wedbush, which duty does that break? Tap the answer you think is right.",
      teaches: heading("Cases", "Wedbush: whose settings?"),
    }),
  ],
};

export default deck;
