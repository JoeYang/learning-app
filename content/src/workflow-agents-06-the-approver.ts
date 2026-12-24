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
 * Session 6 of the workflow agents course: the approver. Principle: an approval protects only
 * if it is rare, exact and reaches someone who can say no. Rules: what goes on the card, the
 * choices behind it, how well people review, the rule on the card, the approval rate. Cases:
 * Sam's made-up card. Every fact is in `workflow-agents/sources.md`.
 */

const MADE_UP = `<p class="small">A made-up case</p>`;

const deck: DeckSource = {
  id: "workflow-agents-06-the-approver",
  version: 1,
  title: "The approver: one card, ten seconds",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session six of eighteen. An agent stops and asks a person. What must that person see, and what happens if nobody answers? Facts as of December 2026.",
      "Welcome to session six of eighteen. This one is about the person who approves. We look at what goes on the card, and the choices behind it. Then how well people really review, and what the approval rate tells you. Then one card at a tea shop. Five questions close the session.",
    ),

    principle(
      "Rare, exact, informed",
      `<p>${hl("An approval protects you only on three conditions.")}</p>` +
        `<ul><li>It is <b>rare</b>.</li><li>It shows the exact action, and what follows from it.</li>` +
        `<li>It reaches someone who knows enough to say no.</li></ul>`,
      "Here is the principle. An approval only protects you on three conditions. It has to be rare. It has to show the exact action, and what follows from it. And it has to reach someone who knows enough to say no.",
    ),

    rule(
      "What goes on the card",
      `<p>AWS's guidance for agent systems: “Approval workflows need structure, not just a pause”.</p>` +
        `<p>The approver needs four things:</p>` +
        `<ol><li>the action</li><li>the reasoning</li><li>the impact</li><li>the history</li></ol>` +
        `<p class="small">Microsoft's example, for its operations agent: what is wrong, one line on the fix it proposes, what that would affect, and two buttons.</p>`,
      "First rule. AWS writes guidance for agent systems, and it says: Approval workflows need structure, not just a pause. The person deciding should see four things. The action itself. Why the agent wants it. What it would change. And what happened before. Microsoft's documentation for its operations agent gives an example. The card says what is wrong, gives the proposed fix in a single line, notes what it would affect, and offers two buttons.",
    ),
    rule(
      "The choices behind the card",
      table(
        1,
        "A sound default for each choice.",
        ["Choice", "Default"],
        [
          ["What can the reviewer do?", "approve or reject; edit for text"],
          ["On timeout", "hand off; never go ahead"],
          ["Who may approve?", "not the person who asked"],
          ["What is approved?", "one action, exact arguments"],
        ],
      ) +
        `<p class="small">These defaults are the guide's own list, not a survey of products.</p>`,
      "Second rule. Four choices sit behind every card. What can the reviewer do? A sound default is approve and reject, with edit for text. What happens when time runs out? The request is handed to someone else. It never goes ahead. Who may approve? Not the person who asked. And what is approved? One action, with its exact arguments, not a whole plan. These defaults are the guide's own list, not a survey of products.",
    ),
    rule(
      "Where two defaults come from",
      `<p><b>Timeout.</b> AWS: “Configure timeouts that escalate to secondary reviewers or fall back to safe defaults”.</p>` +
        `<p><b>Who.</b> At GitHub, whoever requested a change from its coding agent cannot be the one to approve it.</p>` +
        `<p class="small">Ramp's help page: its expense agent gives a recommendation with the policy text it used, and reviewers “always have final authority”.</p>`,
      "Two of those defaults have a source. On timeouts, AWS says: Configure timeouts that escalate to secondary reviewers or fall back to safe defaults. On who approves, at GitHub, whoever requested a change from its coding agent cannot be the one to approve it. One more example. Ramp has an expense agent. It gives its recommendation with the policy text it relied on. Ramp's help page says reviewers always have final authority.",
    ),
    rule(
      "People miss a lot",
      `<p>One study, 48 participants:</p>` +
        `<ul><li>designs where the agent showed its plan first cut the odds of a problematic action by <b>76%</b>, against the others</li>` +
        `<li>yet of 138 problematic actions that reached execution, people blocked <b>29</b> (21%)</li></ul>` +
        `<p>${hl("People do not review well unless the design helps.")}</p>`,
      "Third rule. Do not count on people to catch things, unless the design helps them. In a study with forty eight participants, strategies where the agent showed its plan first cut the odds of a problematic action by seventy six percent, compared with the others. And yet, of the hundred and thirty eight problematic actions that reached execution, people blocked only twenty nine. That is twenty one percent.",
    ),
    rule(
      "Put the rule on the card",
      `<p>An experiment with 2,784 participants. Reviewers caught:</p>` +
        table(
          2,
          "What was caught.",
          ["Kind of error", "Caught"],
          [
            ["simple slips, such as two swapped digits", "82%"],
            ["errors that needed the task's rules", "31%"],
          ],
        ) +
        `<p>The reviewer may not remember the rule. ${hl("So print it on the card.")}</p>` +
        `<p class="small">The AI suggestions in this study were written by the researchers.</p>`,
      "Fourth rule. A larger experiment had two thousand seven hundred and eighty four participants. Reviewers caught eighty two percent of simple slips, such as two swapped digits. Where an error could only be spotted by knowing the rules of the task, the figure fell to thirty one percent. The AI suggestions in that study were written by the researchers. A reviewer may well have forgotten a rule. So print it right there on the card.",
    ),
    rule(
      "Watch the approval rate",
      `<p>The override rate is how often the reviewer overrules the agent.</p>` +
        `<p>Singapore's framework for agentic AI: a low rate “may signal rubber-stamping behaviours”.</p>` +
        `<p>n8n, a workflow vendor: if almost all is approved, the step may run unattended, with spot checks.</p>` +
        `<p>${hl("At 99% approved, the gate is in the wrong place: move it or remove it.")}</p>`,
      "Fifth rule. Watch how often people say yes. The override rate is how often the reviewer overrules the agent. Singapore's framework for agentic AI warns that a low one may be a sign of rubber stamping. n8n, which sells workflow software, draws another lesson from a high yes rate. If reviewers approve almost everything, that step could run unattended, with spot checks. Both are right. At ninety nine percent approved, the gate is in the wrong place. Move it or remove it.",
    ),

    example(
      "Sam's card",
      MADE_UP +
        `<p>Sam signs off refunds for a tea shop. The staff channel shows:</p>` +
        `<p><b>Refund 180.00 to Ravi, order O‑1002</b></p>` +
        `<p>Why asked: Ravi changed their mind, day 23.</p>` +
        `<p>Policy 4.2: 14 days, unopened, money after the return.</p>` +
        `<p>Agent's advice: get the item back first. A reply is drafted.</p>` +
        `<p class="small">Buttons: approve · reject · open the ticket</p>`,
      "Now a made up case. At a tea shop, refunds need Sam's yes. One day the staff channel shows a new card. It asks for a hundred and eighty dollars back to Ravi, on one order. The reason: a change of mind, on day twenty three. The card shows the policy line. It allows fourteen days, for unopened goods, with the refund after the item comes back. The agent advises asking for the return first, and has drafted the reply. There are three buttons: approve, reject, and open the ticket.",
    ),
    example(
      "Ten seconds",
      MADE_UP +
        table(
          3,
          "What Sam can see.",
          ["On the card", "Here"],
          [
            ["amount", "180.00"],
            ["customer", "Ravi"],
            ["rule", "14 days; this is day 23"],
            ["what a button does", "shown for each"],
          ],
        ) +
        `<p>Sam rejects the refund and sends the draft that explains the return.</p>`,
      "Sam can see how much, for whom, which rule, and where each button leads. Day twenty three is past the fourteen. So Sam rejects the refund, and sends the draft that explains the return. It takes ten seconds.",
    ),
    example(
      "If Sam is away",
      MADE_UP +
        `<p>The card never approves itself.</p>` +
        `<ol><li>No answer for <b>4 hours</b>: it goes to a second person.</li>` +
        `<li>After that: the ticket goes to the normal queue.</li></ol>` +
        `<p>${hl("Silence is never a yes.")}</p>`,
      "Suppose nobody is at Sam's desk. The waiting never turns into a yes. Four hours on, someone else is asked. After that, the ticket goes to the normal queue. Silence is never a yes.",
    ),
    example(
      "In ops terms",
      `<p>Think of alerts. A page that people only ever acknowledge gets tuned or removed. Treat an always-yes approval the same way.</p>` +
        table(
          4,
          "Track approvals like alerts.",
          ["Track", "Meaning"],
          [
            ["volume", "cards per person"],
            ["time", "to decide"],
            ["overridden", "share of cards"],
          ],
        ) +
        `<p class="small">Think of the card as the note on an alert: the trigger, the cause, the next runbook step.</p>`,
      "In ops terms, approval fatigue is alert fatigue. If a page only ever gets acknowledged, you tune it or remove it. Treat an approval that always gets a yes the same way. So track approvals like alerts: how many each person gets, how long a decision takes, and what share is overridden. And think of the card as the note attached to an alert. It names the trigger, the cause, and the next step in the runbook.",
    ),

    questionSlide({
      id: "wa06-four-things",
      heading: "Four things",
      stem: "By the AWS guidance, what four things does the approver need?",
      options: [
        "The action, the reasoning, the impact, the history",
        "The model, the prompt, the cost, the latency",
        "The action, the confidence score, the cost, the time",
        "The request, the full chat, the tool list, the logs",
      ],
      answer: 0,
      why: "The list is the action, the reasoning, the impact and the history.",
      teaches: heading("Rules", "What goes on the card"),
    }),
    questionSlide({
      id: "wa06-timeout",
      heading: "No answer",
      stem: "An approval times out. What should happen under this session's default?",
      options: [
        "The action goes ahead, and is logged for review",
        "It waits for the first reviewer, however long",
        "It hands off to another person or queue",
        "The agent asks a second model and follows it",
      ],
      answer: 2,
      why: "Hand off, and never go ahead. Silence must not become a yes.",
      teaches: heading("Rules", "The choices behind the card"),
    }),
    questionSlide({
      id: "wa06-ninety-nine",
      heading: "Almost always yes",
      stem: "Reviewers approve 99% of one kind of card. By this session's reading, what does that tell you?",
      options: [
        "The reviewers are careful: keep the gate as it is",
        "The agent is good: drop the gate and all checks",
        "The card is too short, so add the whole ticket history to it",
        "The gate is misplaced: move it, or spot check instead",
      ],
      answer: 3,
      why: "Maybe nobody really looks, or maybe the step is safe. In both readings, a gate on every card is in the wrong place.",
      teaches: heading("Rules", "Watch the approval rate"),
    }),
    questionSlide({
      id: "wa06-late-parcel",
      heading: "A thin card",
      stem: "A made-up case. A card reads: refund 45.00, parcel late. A new reviewer does not know the rule for late parcels. What helps most?",
      options: [
        "A longer wait before the card moves on",
        "The policy rule for late parcels, on the card",
        "A note that the agent has usually been right about these",
        "A button that opens an empty reply",
      ],
      answer: 1,
      why: "Reviewers miss errors that need the task's rules, and may not remember them. Put the rule on the card.",
      teaches: heading("Rules", "Put the rule on the card"),
    }),
    questionSlide({
      id: "wa06-whole-plan",
      heading: "One big card",
      stem: "A made-up case. One card asks: approve my plan to close 12 tickets, with 3 refunds in it. What does the sound default change?",
      options: [
        "Add a second approver for the whole plan",
        "Let the person who asked for it approve the whole plan",
        "Ask about each refund, with its exact values",
        "Let the plan go ahead if nobody answers",
      ],
      answer: 2,
      why: "The default is to approve one action with its exact arguments, not a plan.",
      teaches: heading("Rules", "The choices behind the card"),
    }),
  ],
};

export default deck;
