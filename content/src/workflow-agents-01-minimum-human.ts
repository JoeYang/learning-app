import {
  figure,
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
import { FOUR_PEOPLE } from "./workflow-agents/figures";

/**
 * Session 1 of the workflow agents course: what "minimum human intervention" really means.
 * Principle: people move from doing every case to exceptions, policy and numbers. Rules: short
 * and supervised, value still early, the shape that works, the people who stay, modelled or
 * measured, the readiness screen. Cases: Klarna, Salesforce. The course's one case follows the
 * principle. Every fact
 * is in `workflow-agents/sources.md`.
 */

const MADE_UP = `A made-up case.`;

const ACCOUNTS = `<svg viewBox="0 0 360 300" width="360" role="img" aria-label="Four accounts of the Klarna story, in order of time: the company in February 2024, a news report in May 2025, the company's letter to the US regulator in July 2025, and later in 2025 the company's claim beside its cost line.">
<rect class="part" x="2" y="2" width="356" height="62"/><text x="180" y="24" text-anchor="middle">Klarna, February 2024</text><text x="180" y="50" text-anchor="middle">the work of 700 support staff</text>
<rect class="part" x="2" y="72" width="356" height="62"/><text x="180" y="94" text-anchor="middle">Fortune, May 2025</text><text x="180" y="120" text-anchor="middle">reported: recruiting people again</text>
<rect class="part" x="2" y="142" width="356" height="62"/><text x="180" y="164" text-anchor="middle">Klarna to the regulator, July 2025</text><text x="180" y="190" text-anchor="middle">CEO's remark not about quality</text>
<rect class="part on" x="2" y="212" width="356" height="86"/><text x="180" y="234" text-anchor="middle">Later in 2025</text><text x="180" y="260" text-anchor="middle">claim: work of 853 staff, $60M saved</text><text x="180" y="286" text-anchor="middle">cost line: $42M to $50M</text>
</svg>`;

const deck: DeckSource = {
  id: "workflow-agents-01-minimum-human",
  version: 2,
  title: "What “minimum human intervention” really means",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session one of eighteen. What the evidence says about agents at work, where people still stand, and how to read the numbers. Facts as of December 2026.",
      "Welcome to session one of eighteen. Many teams say they want agents that run a job with the minimum of human intervention. This session asks what that means in real deployments today. We look at the studies, at what companies report, and at how to read their numbers. Then two cases, and five questions.",
    ),

    principle(
      "People move, they do not leave",
      `<p>${hl("The human job shifts: away from each single case, towards the odd ones, the rules and the figures.")}</p>` +
        `<p>Where numbers are published, not one workflow runs end to end without staff.</p>`,
      "Here is the principle. Where agents are working today, the staff are still there, with a different job. They once worked through each item themselves. Today they pick up what the agent cannot, they own the rules, and they keep an eye on the figures. Look at any rollout that has published results and you find humans somewhere in the loop. So a minimum of intervention is not zero. It is help at the points that need it.",
    ),
    principle(
      "One case, four people's views",
      figure(FOUR_PEOPLE, 1, "The supervisor sees a sample of all cases."),
      "One example runs through the whole course: an online shop, small and invented, with a desk that handles refunds and questions about orders. The customer sends a message and ends up with a reply, or with a human. The agent does the reading and the policy check, writes a draft, and may request money back. Most cases never reach the approver. The ones that do arrive on a single card. A supervisor spot checks the whole lot, repairs the rules and decides how much may run unattended. Before any of it, a builder wrote those rules and the controls. The test of success is human. Is the customer served? Is the card clear enough to judge in seconds? Does the supervisor know, after the weekend, how last week went?",
    ),

    rule(
      "Short, structured, supervised",
      `<p>A 2025 study by Berkeley, Stanford and others, <i>Measuring Agents in Production</i>:</p>` +
        `<ul><li><b>68%</b> of deployed systems: at most 10 steps before a person steps in</li>` +
        `<li><b>74%</b> of them: people check the outputs</li>` +
        `<li><b>80%</b> of 20 case studies use predefined structured workflows</li></ul>` +
        `<p class="small">306 practitioners, 86 with deployed systems. The first two shares come from the few dozen who answered each question.</p>`,
      "The first idea comes from a study from Berkeley, Stanford and others, from twenty twenty five, called Measuring Agents in Production. It surveyed three hundred and six practitioners, of whom eighty six had deployed systems. Among those who answered, sixty eight percent run at most ten steps before a person steps in. Seventy four percent rely on people to check the outputs. And eighty percent of its twenty case studies use predefined, structured workflows. The samples are small, a few dozen per question. The picture is still clear: production agents are short, structured and supervised. A design that assumes long runs with nobody watching is ahead of the evidence.",
    ),
    rule(
      "The value is still early",
      `<p>McKinsey's 2026 State of AI survey, 1,719 respondents:</p>` +
        `<ul><li>about <b>2 in 10</b> say their organisation reached the scaling phase with agents</li>` +
        `<li><b>37%</b> attribute any profit impact to AI</li></ul>` +
        `<p>Gartner's forecast: by the close of 2027, more than <b>40%</b> of agentic AI projects get scrapped.</p>` +
        `<p class="small">That is a prediction, not a measurement.</p>`,
      "Surveys of value say the same from the other side. McKinsey's State of AI survey for twenty twenty six had about seventeen hundred respondents. About two in ten say their organisation has reached the scaling phase with agents. Thirty seven percent attribute any profit impact to AI at all. Gartner, looking ahead, expects more than four in ten agentic AI projects to be scrapped before twenty twenty seven is out. Keep in mind that this is a prediction, not a measurement.",
    ),
    rule(
      "The shape that works",
      `<p>Public success stories look alike:</p>` +
        `<ul><li>high volume</li><li>written rules</li><li>text in and text out</li>` +
        `<li>an authoritative database underneath</li><li>an inexpensive test before a change lands</li></ul>`,
      "So where does it work? Public success stories have much in common. There is plenty of the same work. Someone has put the rules on paper. The agent reads words and writes words. Underneath sits a database that everyone trusts, for orders, accounts or code. And a mistake can be caught cheaply before it does anything. If your job has this shape, you are on known ground.",
    ),
    rule(
      "Who still does what",
      table(
        1,
        "Each company's own figure.",
        ["Company and figure", "What people still do"],
        [
          [
            "<b>Ramp</b>, expenses: reviewers see only 10 to 15% of transactions",
            "set the policy, decide auto approvals, review the rest",
          ],
          [
            "<b>Stripe</b>, code: over 1,300 agent pull requests merged a week",
            "review every one",
          ],
          [
            "<b>Salesforce</b>, support: “more than 84%” resolved, later 63%",
            "take handoffs, review talks, fix content",
          ],
        ],
      ),
      "Now look at what people still do. All these figures are the company's own. Ramp's agent reviews expenses against the customer's policy. Reviewers look only at the ten to fifteen percent of transactions that need judgement. People set the policy and decide what may be approved automatically. At Stripe, agents write code changes, and more than thirteen hundred of their pull requests are merged each week. People review every one. On Salesforce's help site, people take the handoffs, review conversations and fix the content.",
    ),
    rule(
      "Modelled or measured",
      table(
        2,
        "Ask which kind you are shown.",
        ["Kind of number", "Example"],
        [
          ["<b>Modelled</b>: worked out", "“agents replaced” (staff)"],
          ["<b>Measured</b>: counted", "the cost line in the accounts"],
        ],
      ) + `<p>Both can be true at once.</p>`,
      "Here is a second test for any number. Is it modelled or measured? Agents replaced is a modelled number. It comes out of a calculation, not a count. A cost line is a measured number. It is what was actually spent. Both can be true at once, because they answer different questions. So when you are shown a saving, ask which kind it is.",
    ),
    rule(
      "Five questions before you build",
      `<ol><li>Is there a trusted database, with an API whose access rules the agent takes on?</li>` +
        `<li>Can a mistake be undone, or a cheap automatic check first?</li>` +
        `<li>Are the rules on paper and up to date?</li><li>Is each exchange brief?</li>` +
        `<li>Is passing to staff a good result?</li></ol>` +
        `<p>Fail 1 or 2: not ready, however good the model.</p>` +
        `<p class="small">Our synthesis, not a published standard.</p>`,
      "The last rule is a set of five checks before you build. We put it together from the rollouts; no standards body issued it. One: the data. You want a trusted database with an API, where the agent is bound by the same access rules as anyone. Two: safety. A wrong move can be reversed, or a cheap automatic check stops it first. Three: the rules exist in writing and are current. Four: each exchange is brief. Five: passing the case to a colleague counts as a win, not a failure. Miss one of the first pair and you should not start, even with the best model.",
    ),

    example(
      "Klarna: four accounts of one story",
      figure(
        ACCOUNTS,
        2,
        "Company figures, a report, a letter and a cost line.",
      ) +
        `<p class="small">Cost line: customer service and operations, third quarter, a year apart, as trade press noted.</p>`,
      "Now a case about measurement: Klarna. Its own announcement, in February twenty twenty four: the assistant was taking two chats in every three, a load equal to seven hundred support staff. In May twenty twenty five, Fortune reported that the company was recruiting people again. In a July letter to the US regulator, Klarna said a remark by its chief executive was not about quality problems with the assistant. Later that year it claimed the work of eight hundred and fifty three staff and sixty million dollars saved. Trade press noted that customer service and operations cost fifty million dollars in the third quarter, up from forty two million a year earlier. Both things can be true. The head count is modelled. The cost line is measured.",
    ),
    example(
      "Salesforce: 84 and 63",
      table(
        3,
        "Salesforce's help site, its own figures.",
        ["Company article", "Resolved"],
        [
          ["April 2025", "“more than 84%”"],
          ["January 2026", "63%"],
        ],
      ) +
        `<p>What “resolved” counts, and why it fell, is not explained.</p>` +
        `<p>${hl("No definition, no comparison: not even between two dates at the same firm.")}</p>`,
      "The second case is one company measuring itself twice. In April twenty twenty five, Salesforce wrote that more than eighty four percent of questions on its help site were resolved. In January twenty twenty six, its figure was sixty three percent. The company does not explain, in either piece, what it counted or what changed. Did the agent get worse? Did the count get stricter? Did the questions change? We cannot tell. Without a definition there is no fair comparison, even when both numbers come from one firm.",
    ),
    example(
      "In ops terms",
      `<p>Less drudgery, not an empty on-call rota.</p>` +
        `<p>Aim at the <b>exception rate</b>: how often a case lands on a human.</p>` +
        `<p>Salesforce sends about 4% of help-site chats to a person. At Ramp, 10 to 15% of transactions reach a reviewer.</p>` +
        `<p class="small">Both are the companies' own figures.</p>` +
        `<p>Budget for it, like pages.</p>`,
      "For an operations team, this is about removing drudgery. Somebody still carries the pager. So set a goal you can be honest about: how often does a case still land on a human? That is the exception rate. At Salesforce the figure for its help site is around four in a hundred. At Ramp, reviewers look at somewhere between ten and fifteen in a hundred. Remember that each firm measured itself. Watch your own figure, and plan people's time around it, just as you do for alerts.",
    ),

    questionSlide({
      id: "wa01-ten-steps",
      heading: "Before a person steps in",
      stem: "The Berkeley and Stanford study: what share of deployed systems that answered run at most 10 steps before a person steps in?",
      options: [
        "74%, so agents are short and supervised",
        "68%, so most run alone after 10 steps",
        "68%, so agents are short and supervised",
        "80%, so most choose their own path",
      ],
      answer: 2,
      why: "The study reports 68%. Production agents are short and supervised, so a design that assumes long unattended runs is ahead of the evidence.",
      teaches: heading("Rules", "Short, structured, supervised"),
    }),
    questionSlide({
      id: "wa01-two-rates",
      heading: "Two resolution rates",
      stem: "Why can you not compare the 84% and the 63% resolution rates that Salesforce published?",
      options: [
        "What counts as resolved is never explained",
        "The later figure is newer, so it replaces the first",
        "The two figures describe two different companies",
        "A rate can be compared only when it goes up",
      ],
      answer: 0,
      why: "What “resolved” counts, and why it moved, is not explained. With no definition, the two dates cannot be compared.",
      teaches: heading("Cases", "Salesforce: 84 and 63"),
    }),
    questionSlide({
      id: "wa01-first-two",
      heading: "The first two",
      stem: "Which pair comes first in the five questions to ask before you build?",
      options: [
        "Policy written down; interaction kept short",
        "High volume of cases; text in and text out",
        "Short interaction; hand-off counts as success",
        "A trusted database; mistakes undone or caught",
      ],
      answer: 3,
      why: "First, a trusted database with an API and access rules. Second, a mistake can be undone or caught cheaply.",
      teaches: heading("Rules", "Five questions before you build"),
    }),
    questionSlide({
      id: "wa01-bookings",
      heading: "A booking agent",
      stem: `${MADE_UP} A booking system has an API and permissions. A cancelled room cannot be restored, and nothing checks first. Policy is current, chats are short, hand-off is success. Verdict?`,
      options: [
        "Ready: it passes four of the five questions",
        "Not ready: it fails the second question",
        "Ready, if the strongest model does the work",
        "Not ready: it fails the first question",
      ],
      answer: 1,
      why: "The action cannot be undone and has no check before it takes effect. A workflow that fails either of the first two is not ready, however good the model is.",
      teaches: heading("Rules", "Five questions before you build"),
    }),
    questionSlide({
      id: "wa01-clerks",
      heading: "Two numbers, one team",
      stem: `${MADE_UP} An agent “replaced 12 clerks”, worked out from minutes per ticket. Monthly cost rose from 90,000 to 95,000 dollars. Which is right?`,
      options: [
        "Cost rose, so the agent saved nothing",
        "The 12 is measured from ticket data",
        "They clash, so one must be false",
        "12 is modelled, cost is measured",
      ],
      answer: 3,
      why: "A head count worked out from minutes is a model. The cost is what was spent. They answer different questions, so both can be true.",
      teaches: heading("Rules", "Modelled or measured"),
    }),
  ],
};

export default deck;
