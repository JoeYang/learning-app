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

/**
 * Session 4 of the workflow agents course: autonomy is a dial, set per action. Principle: decide
 * for each action, not for the agent. Rules: the levels, the four questions, the dial, no tool
 * for never, three rules for an approval. Cases: Anthropic's 93% and 17%, the irreversible
 * share, one refund waiting. Every fact is in `workflow-agents/sources.md`.
 */

const MADE_UP = `<p class="small">A made-up case</p>`;

const DIAL = `<svg viewBox="0 0 360 452" width="360" role="img" aria-label="The dial, four rows from free to forbidden. Act: read an order, search the policy, save a draft. Act, then tell: refund under the limit, clear policy match, logged and reversible. Ask first: refund above the limit, or anything the policy does not cover. Never: change a payout account or delete a customer. No tool exists for it.">
<rect class="part" x="2" y="2" width="356" height="106"/><text x="180" y="24" text-anchor="middle">Act</text><text x="180" y="50" text-anchor="middle">Read an order.</text><text x="180" y="74" text-anchor="middle">Search the policy.</text><text x="180" y="98" text-anchor="middle">Save a draft.</text>
<rect class="part" x="2" y="116" width="356" height="106"/><text x="180" y="138" text-anchor="middle">Act, then tell</text><text x="180" y="164" text-anchor="middle">Refund under the limit,</text><text x="180" y="188" text-anchor="middle">clear policy match.</text><text x="180" y="212" text-anchor="middle">Logged, reversible.</text>
<rect class="part on" x="2" y="230" width="356" height="106"/><text x="180" y="252" text-anchor="middle">Ask first</text><text x="180" y="278" text-anchor="middle">Refund above the limit.</text><text x="180" y="302" text-anchor="middle">Anything the policy</text><text x="180" y="326" text-anchor="middle">does not cover.</text>
<rect class="part" x="2" y="344" width="356" height="106"/><text x="180" y="366" text-anchor="middle">Never</text><text x="180" y="392" text-anchor="middle">Change a payout account.</text><text x="180" y="416" text-anchor="middle">Delete a customer.</text><text x="180" y="440" text-anchor="middle">No tool exists for it.</text>
</svg>`;

const deck: DeckSource = {
  id: "workflow-agents-04-the-dial",
  version: 1,
  title: "Autonomy is a dial, set per action",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session four of eighteen. How much an agent may do alone is not one switch. It is a choice for every action. Facts as of December 2026.",
      "Welcome to session four of eighteen. How much may an agent do alone? This session says that is a choice you make for every action. We look at the levels, at four questions for each tool, and at the dial. Then what one company measured, and three rules for an approval. Five questions close the session.",
    ),

    principle(
      "Decide per action",
      `<p>${hl("Do not decide whether the agent is autonomous. Decide it for each action it can take.")}</p>` +
        `<p>Each action gets one setting:</p>` +
        `<ul><li>it acts</li><li>it acts and tells someone</li><li>it asks first</li><li>it cannot do it at all</li></ul>`,
      "Here is the principle. People ask whether an agent is autonomous, as if that were one question. It is not. Take each thing the agent can do, and choose a setting for it. It may just act. It may act and then tell someone. It may have to ask first. Or it may not be able to do it at all. One agent can have all four at once.",
    ),

    rule(
      "Levels describe the person",
      `<p>A 2025 University of Washington paper sorts autonomy into five levels, one for each human role:</p>` +
        `<ul><li>operator</li><li>collaborator</li><li>consultant</li><li>approver</li><li>observer</li></ul>` +
        `<p>The builder can choose the level, whatever the model can do.</p>` +
        `<p class="small">Even a very capable model may be made to wait for an approver.</p>`,
      "First idea. A paper from the University of Washington, from twenty twenty five, defines five levels of autonomy. Each level is a role for the person: operator, collaborator, consultant, approver, observer. The useful point is that the builder chooses the level. It does not follow from the model's skill. So you may have a very strong model, and still make a person approve what it does.",
    ),
    rule(
      "Four questions for each tool",
      `<ol><li>Is it a read or a write?</li><li>If a write, is there a way back?</li>` +
        `<li>Who does it reach: only your own systems, or a customer, a supplier or the web?</li>` +
        `<li>Does it move money or affect a person?</li></ol>` +
        `<p>${hl("Classify the actions, not the agent.")}</p>`,
      "Second idea. Classify the actions, not the agent. Take each tool and ask four things. Is it a read or a write? If a write, is there a way back? Who does it reach: only your own systems, or a customer, a supplier or the web? And does it move money or affect a person? Those four answers place the action on the dial.",
    ),
    rule(
      "The dial",
      figure(DIAL, 1, "Set for each action of the refund desk."),
      "Here is the dial for a refund desk, four rows. In the top row the agent just acts: it reads an order, searches the policy and saves a draft. In the second it acts and then tells: a refund under the limit, on a clear policy match, logged and reversible. In the third it asks first: a refund above the limit, or anything the policy does not cover. In the last row is what it never does: change a payout account, or delete a customer.",
    ),
    rule(
      "Never means no tool",
      `<p>${hl("The surest block is to give the agent no tool that can do it.")}</p>` +
        `<p>The other rows can change. To shift an action to another row is a <b>release</b>. The case for it comes from how the agent did higher up.</p>`,
      "Third idea. The never row matters most.  The surest block is to give the agent no tool that can do it. And the other rows are not fixed for ever. Shifting an action to another row counts as a release. The case for it comes from how the agent did higher up.",
    ),
    rule(
      "Three rules for an approval",
      `<ol><li><b>Bind it to the exact arguments.</b> OpenAI's guidance: “request a new decision if they change”.</li>` +
        `<li><b>Fail closed.</b> OpenAI, on reviews where security is at stake: “fail closed if review times out or becomes unavailable”.</li>` +
        `<li><b>Check again after the wait</b> that what was approved is still true.</li></ol>` +
        `<p class="small">The third follows from durable execution, not from that guidance.</p>`,
      "Fourth idea. An approval needs three rules. Bind it to the exact arguments, the actual values of the call. OpenAI's guidance says to ask for a new decision if they change. Second, fail closed. If the review times out, or the reviewer cannot be reached, the action does not happen. OpenAI says this in its advice on security sensitive actions. Third, after the wait, check that the thing approved is still true. This one follows from durable execution, where a run can pause for a long time.",
    ),

    example(
      "93%: approve everything",
      `<p>Anthropic reports that users of its coding tool accept <b>93%</b> of permission prompts.</p>` +
        `<p>It calls this approval fatigue: people “stop paying close attention to what they're approving”.</p>` +
        `<p>${hl("Blanket approval trains people to click yes.")}</p>` +
        `<p class="small">This is the company's own figure.</p>`,
      "Now the cases. Why not just ask a person about everything? One vendor has published its numbers. Anthropic reports that users of its coding tool accept ninety three percent of permission prompts. It calls the result approval fatigue: people stop paying close attention to what they are approving. So a gate on every action becomes a button that people press. This is the company's own figure.",
    ),
    example(
      "17%: a model as reviewer",
      `<p>Anthropic's other way: a second model reviews the actions not already on an allow list.</p>` +
        table(
          1,
          "Each is the company's own figure.",
          ["What went wrong", "Share"],
          [
            ["Wrongly blocked, of real internal traffic", "0.4%"],
            ["Missed, of 52 real overeager actions", "17%"],
          ],
        ) +
        `<p>It calls the 17% “the honest number”.</p>` +
        `<p class="small">A second model lowers the rate of bad actions. It cannot be the only barrier before an irreversible one.</p>`,
      "So let a second model do the reviewing? Anthropic built that, for the actions not already on an allow list. It wrongly blocked nought point four percent of real internal traffic. But it missed seventeen percent of real overeager actions, in a test of fifty two. The company calls that the honest number. Both are the company's own figures. The lesson: a model that reviews a model brings the rate of bad actions down. It cannot be the only thing standing in front of an action you cannot undo.",
    ),
    example(
      "Gate what cannot be undone",
      `<p>Anthropic's study of real usage: only <b>0.8%</b> of actions on its API looked irreversible.</p>` +
        `<p>“effective oversight doesn't require approving every action but being in a position to intervene when it matters”</p>` +
        `<p>${hl("Find your irreversible actions and put the gate there.")}</p>` +
        `<p class="small">One firm's traffic, measured by itself: your share will differ.</p>`,
      "Then where does the person go? In another study, of real usage, Anthropic found that only nought point eight percent of actions on its API looked irreversible. It concluded that good oversight does not require approving every action. It requires being in a position to step in when it matters. Remember that one firm measured its own traffic here, so your share will differ. Find your own irreversible actions, and put the gate there.",
    ),
    example(
      "Ravi's refund waits",
      MADE_UP +
        `<p>A person approves 180 dollars for Ravi's teapot set.</p>` +
        table(
          2,
          "What the three rules do.",
          ["Then", "The desk"],
          [
            ["the call now says 200", "asks again"],
            ["no answer before the timeout", "pays nothing"],
            ["the order was paid back meanwhile", "stops"],
          ],
        ),
      "A made up case. Ravi asks for a hundred and eighty dollars back on a teapot set, above the limit, so a person approves it. Suppose the call then says two hundred. The approval was for other values, so the desk asks again. Suppose instead that nobody answers before the timeout. Nothing is paid. And suppose someone else paid the order back while it waited. The desk looks again before it acts, and stops.",
    ),
    example(
      "In ops terms",
      `<p>This is change management.</p>` +
        table(
          3,
          "Actions as changes.",
          ["Action", "Change"],
          [
            ["read", "standard, pre-approved"],
            ["reversible write, in a limit", "standard, with a log line"],
            ["irreversible or outward", "normal, needs an approver"],
            ["not for this role", "not available"],
          ],
        ) +
        `<p>Nobody calls a release pipeline “autonomous” or not. The question is what it may change with no one watching.</p>`,
      "In ops terms, this is change management. A read is a standard change, approved in advance. A write that can be undone, inside a limit, is a standard change with a line in the log. A write that cannot be undone, or that goes outside, is a normal change, and needs an approver. And some changes are simply not open to this role. Nobody asks whether a release pipeline is autonomous. They ask what it may change with no one watching.",
    ),

    questionSlide({
      id: "wa04-four-questions",
      heading: "Sorting a tool",
      stem: "Which four questions put a tool's action on its row of the dial?",
      options: [
        "Which model runs it, how sure it is, how fast, and at what cost",
        "Read or write, undoable, inside or outside, money or people",
        "Who built it, who tested it, who runs it, who pays",
        "How often used, how often wrong, how long, how new",
      ],
      answer: 1,
      why: "The questions are about the action: read or write, can it be undone, does it leave your systems, does it move money or affect a person.",
      teaches: heading("Rules", "Four questions for each tool"),
    }),
    questionSlide({
      id: "wa04-two-figures",
      heading: "Two figures",
      stem: "Anthropic reports 93% of permission prompts accepted, and 17% of overeager actions missed by a model reviewer. Each argues against what?",
      options: [
        "93% against model review; 17% against people",
        "93% against allow lists; 17% against any approval",
        "93% against coding tools; 17% against tests",
        "93% against approving all; 17% against a model as the only check",
      ],
      answer: 3,
      why: "Anthropic calls it approval fatigue. A reviewer that misses some bad actions cannot be the only barrier before an irreversible one.",
      teaches: heading("Cases", "17%: a model as reviewer"),
    }),
    questionSlide({
      id: "wa04-three-rules",
      heading: "A sound approval",
      stem: "Which set is the session's three rules for an approval?",
      options: [
        "Exact arguments, fail closed, check again after the wait",
        "Two approvers, fail open, keep a log of each click",
        "Approve the tool once, retry on timeout, review weekly",
        "Exact arguments, pay if it times out, and check again next day",
      ],
      answer: 0,
      why: "Bind the approval to the exact arguments, fail closed when review times out, and check after the wait that what was approved is still true.",
      teaches: heading("Rules", "Three rules for an approval"),
    }),
    questionSlide({
      id: "wa04-supplier-order",
      heading: "A new tool",
      stem: "A made-up case. A stock agent gets a tool that sends a 740 dollar order to a supplier. A sent order cannot be cancelled. Which setting fits?",
      options: [
        "Act: the agent has read the stock level first",
        "Act, then tell: each order is logged and a buyer is told later",
        "Ask first: it goes out, moves money and stays done",
        "Act, with a second model as the only check",
      ],
      answer: 2,
      why: "It writes, cannot be undone, goes to a supplier and moves money. A log or a second model alone is not enough in front of an irreversible action.",
      teaches: heading("Cases", "In ops terms"),
    }),
    questionSlide({
      id: "wa04-long-wait",
      heading: "Two days later",
      stem: "A made-up case. A 65 dollar refund is approved two days later, within the time allowed. Same arguments. What comes first?",
      options: [
        "Nothing: same arguments, so the approval holds",
        "Check that the order still calls for this refund",
        "Let a second model read the approver's answer",
        "Pay it, then tell the approver it was paid",
      ],
      answer: 1,
      why: "Binding to the arguments is not enough. The world may have changed during the wait, so check that the thing approved is still true.",
      teaches: heading("Rules", "Three rules for an approval"),
    }),
  ],
};

export default deck;
