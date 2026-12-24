import {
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
} from "./workflow-agents/common";

/**
 * Session 8 of the workflow agents course: the supervisor. Principle: a live agent has an owner
 * who reads samples, sorts failures, fixes causes and moves the dial. Rules: the roles, the
 * three kinds of failure, when to step in, Bainbridge's irony, real oversight, keeping in
 * practice. Cases: Priya's made-up Monday. Every fact is in `workflow-agents/sources.md`.
 */

const MADE_UP = `<p class="small">A made-up case</p>`;

const deck: DeckSource = {
  id: "workflow-agents-08-the-supervisor",
  version: 1,
  title: "The supervisor: running it on Monday morning",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session eight of eighteen. The agent is live. Who owns it, and what do they do on Monday morning? Facts as of December 2026.",
      "Welcome to session eight of eighteen. This one is about the supervisor, the person who owns a live agent. We look at the job, the three kinds of failure and when to step in. Then a trap that comes with automation, and what oversight needs. Then one Monday at a tea shop. Five questions close the session.",
    ),

    principle(
      "A live agent has an owner",
      `<p>${hl("Once the agent is live, someone owns it.")}</p>` +
        `<p>That person:</p>` +
        `<ul><li>reads samples</li><li>sorts each failure: content, behaviour or system</li>` +
        `<li>fixes the cause</li><li>decides when the dial moves</li></ul>` +
        `<p class="small">The dial, how much the agent may do alone: session 4.</p>`,
      "Here is the principle. Once the agent is live, someone owns it. That person reads samples. They sort each failure into content, behaviour or system. They fix the cause. And they decide when the dial moves. The dial is how much the agent may do alone, from session four.",
    ),

    rule(
      "Four roles, or four hats",
      `<p>Fin, a support agent company, sets out four jobs that surround a live agent:</p>` +
        `<ul><li>AI operations lead</li><li>knowledge manager</li><li>conversation designer</li><li>support automation specialist</li></ul>` +
        `<p>In a small firm, a single person does all four.</p>` +
        `<p class="small">A vendor's description. The research turned up no published figure for how many agents a single person can watch over.</p>`,
      "First rule. The job has familiar parts. Fin, a support agent company that used to be called Intercom and is now part of Salesforce, sets out four jobs that surround a live agent. They are an AI operations lead, a knowledge manager, a conversation designer and a support automation specialist. In a small firm, a single person does all four. Remember that this is a vendor's description. And the research turned up no published figure for how many agents a single person can watch over.",
    ),
    rule(
      "Three kinds of failure",
      table(
        1,
        "Sort each failure, then fix it there.",
        ["Kind, at the tea shop", "Fix"],
        [
          [
            `<b>Content</b><br><span class="small">policy says 14 days, FAQ says 30</span>`,
            "correct the source",
          ],
          [
            `<b>Behaviour</b><br><span class="small">reply correct but cold</span>`,
            "change the instructions",
          ],
          [
            `<b>System</b><br><span class="small">order lookup timed out, agent guessed</span>`,
            "fix the tool; make the failure explicit",
          ],
        ],
      ),
      "Second rule. Every failure is one of three kinds, and each kind has its own fix. Content: at the tea shop, the policy page says fourteen days and the FAQ says thirty. There you repair the source. Behaviour: an answer that was right, yet cold. There you rewrite the instructions. System: the agent guessed after looking up an order took too long. There you repair the tool, so that a failure shows as a failure.",
    ),
    rule(
      "Step in while it runs",
      `<p>GitHub, for people watching coding agents, lists five signs:</p>` +
        `<ul><li>failing tests</li><li>unexpected files</li><li>scope creep</li><li>a misread of your intent</li><li>circular behaviour</li></ul>` +
        `<p class="small">“Don't wait until the agent finishes to provide feedback”</p>` +
        `<p>Matching signs on a support desk (not GitHub's list): tools that keep erroring, handovers going up, one question coming in twice.</p>`,
      "Third rule. Do not only review afterwards. GitHub gives advice to people who watch coding agents. It names five warnings that call for action: failing tests, unexpected files, scope creep, a misread of your intent and circular behaviour. Its instruction is: Don't wait until the agent finishes to provide feedback. A support desk has its own equivalents. Tools that keep erroring, handovers that go up, and one question that comes in twice.",
    ),
    rule(
      "Bainbridge's irony",
      `<p>Lisanne Bainbridge, <b>Ironies of Automation</b>, 1983:</p>` +
        `<p>“the more advanced a control system is, so the more crucial may be the contribution of the human operator”</p>` +
        `<p>${hl("As automation takes on more, whoever has to step in when it breaks gets less practice.")}</p>`,
      "Fourth rule. Know the supervisor's trap. In nineteen eighty three, Lisanne Bainbridge wrote a paper called Ironies of Automation. In its words, the more advanced a control system is, so the more crucial may be the contribution of the human operator. In short, as automation takes on more, whoever has to step in when it breaks gets less practice.",
    ),
    rule(
      "What real oversight needs",
      `<p>Data and Society, <b>The Oversight Fallacy</b>, 2026. A person needs:</p>` +
        `<ol><li>knowledge</li><li>observation</li><li>control</li><li>the means to intervene</li></ol>` +
        `<p>“A pause button does not help unless the user can tell what the agent has done and when it must be paused.”</p>`,
      "Fifth rule. A twenty twenty six report from Data and Society, called The Oversight Fallacy, says real oversight asks four things of the person. Knowledge, observation, control and the means to intervene. In its words: A pause button does not help unless the user can tell what the agent has done and when it must be paused.",
    ),
    rule(
      "Keep in practice",
      `<p>${hl("So keep the supervisor practised.")}</p>` +
        `<ul><li>Give them some cases to work by hand.</li><li>Practise switching the agent off.</li></ul>`,
      "Sixth rule. So keep the supervisor practised. Give them some of the cases to work by hand. And practise switching the agent off.",
    ),

    example(
      "Monday, 9:00",
      MADE_UP +
        `<p>Priya owns the desk. Last week:</p>` +
        table(
          2,
          "The week in figures.",
          ["Measure", "Last week"],
          [
            ["tickets", "212"],
            ["answered without a person", "71% of them"],
            ["refunds paid automatically", "9"],
            ["approval cards", "31 (4 rejected)"],
          ],
        ) +
        `<p>Nothing has moved much.</p>`,
      "Now a case, a made-up one. Priya owns the desk at the tea shop. On Monday at nine, Priya opens last week's numbers. Two hundred and twelve tickets, and seventy one percent of those tickets answered without a person. Nine refunds paid automatically. Thirty one approval cards, four of them rejected. Nothing has moved much.",
    ),
    example(
      "A promised date",
      MADE_UP +
        `<p><b>9:10.</b> Priya goes through a sample of 20 conversations, plus the 4 cards that were rejected.</p>` +
        `<p>One reply promised a delivery date that the order data did not support.</p>` +
        `<p><b>9:30.</b> The carrier lookup returned nothing and the agent filled the gap: a <b>system</b> failure.</p>` +
        `<p>Priya files it and adds the case to the test set.</p>`,
      "At ten past nine, Priya goes through a sample of twenty conversations, plus the four cards that were rejected. One reply promised a delivery date that the order data did not support. By half past nine the cause is clear. The carrier lookup returned nothing, and the agent filled the gap. So this is a system failure. Priya files it, and adds the case to the test set.",
    ),
    example(
      "Gift orders",
      MADE_UP +
        `<p><b>9:45.</b> Gift orders got two cards rejected, and the policy says nothing about them.</p>` +
        `<p>Priya writes the rule with the owner: a <b>content</b> fix.</p>` +
        `<p><b>Friday.</b> The tests pass against the new policy.</p>` +
        `<p>Priya leaves the dial alone for one more week.</p>`,
      "At a quarter to ten, Priya sees that gift orders got two cards rejected, and that the policy says nothing about them. Priya writes the rule with the owner. So this one is fixed in the content. By Friday, the tests pass against the new policy. Priya leaves the dial alone for one more week.",
    ),
    example(
      "In ops terms",
      `<p>Think of the supervisor as a service owner:</p>` +
        `<ul><li>a review each week</li><li>triage of errors</li><li>managing problems</li><li>power to roll back</li></ul>` +
        `<p>Bainbridge's irony is the autopilot problem of any heavily automated platform. The answer:</p>` +
        `<ul><li>game days</li><li>drills done by hand</li><li>an owner who keeps doing part of the work</li></ul>`,
      "In ops terms, think of the supervisor as owning a service. They run a review each week, triage the errors, manage the problems and can roll a change back. And Bainbridge's irony is the autopilot problem of any heavily automated platform. The answer is: game days, drills done by hand, and an owner who keeps doing part of the work.",
    ),

    questionSlide({
      id: "wa08-three-kinds",
      heading: "Sorting failures",
      stem: "Into which three kinds does the supervisor sort each failure?",
      options: [
        "Input, model and output",
        "Read, write and send",
        "Content, behaviour and system",
        "Bug, outage and misuse",
      ],
      answer: 2,
      why: "Content is a wrong or conflicting source, behaviour is how the agent acted, and system is a tool that failed. Each has its own fix.",
      teaches: heading("Rules", "Three kinds of failure"),
    }),
    questionSlide({
      id: "wa08-irony",
      heading: "The trap",
      stem: "What is Bainbridge's irony?",
      options: [
        "Better automation makes the human operator matter less",
        "The more automation does, the less practised its backup",
        "A practised operator trusts the automation less each week",
        "The more people watch, the less the automation gets done",
      ],
      answer: 1,
      why: "The person who must take over when the automation fails gets less practice the more it does.",
      teaches: heading("Rules", "Bainbridge's irony"),
    }),
    questionSlide({
      id: "wa08-oversight",
      heading: "Real oversight",
      stem: "By Data and Society's report The Oversight Fallacy, which four things does real oversight need?",
      options: [
        "Action, reasoning, impact and history",
        "Logs, alerts, dashboards and a pause button",
        "Training, approval, audit and rollback",
        "Knowledge, observation, control, means to intervene",
      ],
      answer: 3,
      why: "A pause button alone does not help: the person must be able to tell what the agent has done and when to pause it.",
      teaches: heading("Rules", "What real oversight needs"),
    }),
    questionSlide({
      id: "wa08-delivery-price",
      heading: "Two prices",
      stem: "A made-up case. The current price list says delivery costs 6 dollars. An old help page says 4, and the agent quotes 4. What is the fix?",
      options: [
        "Content: correct the old help page",
        "Behaviour: tell the agent to distrust help pages",
        "System: fix the lookup tool that read the page",
        "The dial: send every delivery question to a person",
      ],
      answer: 0,
      why: "The sources disagree, so it is a content failure, and the fix is to correct the source.",
      teaches: heading("Rules", "Three kinds of failure"),
    }),
    questionSlide({
      id: "wa08-handovers",
      heading: "A busy morning",
      stem: "A made-up case. By 10 on a Wednesday the desk has handed over 30 of 60 tickets, far above its usual share. What should the owner do?",
      options: [
        "Wait for Monday's review of the samples",
        "Nothing, since handing over is the safe path",
        "Step in now and find out what is failing",
        "Move the dial up so fewer tickets are handed over",
      ],
      answer: 2,
      why: "A rising handover rate is a sign to step in while the agent runs, without waiting for the review.",
      teaches: heading("Rules", "Step in while it runs"),
    }),
  ],
};

export default deck;
