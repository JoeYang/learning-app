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
import { STAIRCASE } from "./workflow-agents/figures";

/**
 * Session 12 of the workflow agents course: from shadow to a narrow slice of autonomy.
 * Principle: autonomy is released like software. Rules: a number before each step, a safe
 * shadow, one release for all that changes behaviour, the version on record, hosting. Cases:
 * how a vendor releases a change, and a made-up shadow run. Every fact is in
 * `workflow-agents/sources.md`.
 */

const MADE_UP = `<p class="small">A made-up case</p>`;

const deck: DeckSource = {
  id: "workflow-agents-12-shadow-to-autonomy",
  version: 1,
  title: "From shadow to a narrow slice of autonomy",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session twelve of eighteen. Autonomy is released a step at a time. Each step needs a number agreed beforehand, and a way back.",
      "Welcome to session twelve of eighteen. Last session read the code of the refund desk. This one is about letting it act, a little at a time. We agree the numbers, run in shadow, release changes together and give each run a place to live. Then some cases, and five questions.",
    ),

    principle(
      "Release it like software",
      `<p>${hl("Autonomy is released like software.")}</p>` +
        `<p>It goes out in steps. Each step has a number agreed beforehand, and a way back.</p>`,
      "Here is the principle. Autonomy is released like software. It goes out in steps. Each step has a number that was agreed beforehand. And each has a way back.",
    ),
    principle(
      "A staircase",
      figure(STAIRCASE, 1, "Rollout as a staircase, with a way back down.") +
        `<p class="small"><b>One flag takes you back to drafts only.</b> Found when this course was built: after you switch back, a waiting request can still be approved and paid.</p>`,
      "Picture a staircase. The lowest step is shadow: drafts only, refunds recorded, nothing paid. Next, approve all: every refund is a card for a person. Then auto small: clear, small refunds are paid, and the rest are cards. At the top, widen: one more slice at a time, on evidence. And one flag takes you back down to drafts only. Found when this course was built: after you switch back, a waiting request can still be approved and paid.",
    ),

    rule(
      "Agree the numbers first",
      table(
        2,
        "Sample bars, set before each step.",
        ["Step up", "What must be shown"],
        [
          [
            "shadow to approve",
            "100 tickets: no unsupported refund request; under 10% of drafts rewritten",
          ],
          ["approve to auto small", "four weeks of its cards, none rejected"],
          [
            "widen the slice",
            "same on the next category, plus a clean weekly sample",
          ],
        ],
      ) +
        `<p class="small">The thresholds are illustrative. Pick your own.</p>`,
      "First rule. Set the bar for a step before you try it. Here are sample bars for the tea shop. To leave shadow, run a hundred tickets. There must be no unsupported refund request, and fewer than ten percent of drafts may need rewriting. To start paying small refunds, keep cards in that slice for four weeks and see not one rejected. To widen, repeat that on the next category, with a weekly sample that comes back clean. The thresholds are illustrative. Pick your own.",
    ),
    rule(
      "Shadow has a condition",
      `<p><b>Shadow mode</b>: the agent gets real input, but its output is only compared, never used.</p>` +
        `<p>${hl("It is safe only when every write is stubbed.")}</p>` +
        `<p>In the desk this holds by construction: in <code>shadow</code> the refund tool records and stops.</p>` +
        `<p class="small">Wired to real write tools, a shadow agent is an unannounced launch.</p>`,
      "Second rule. Shadow mode has a condition. The agent gets real input, but what it produces is only compared, never used. That is safe only when every write is stubbed. In our desk this is true by construction. In shadow, the refund tool records the request and stops there. A shadow agent wired to real write tools is just a launch that nobody announced.",
    ),
    rule(
      "Six things, one release",
      `<p>Six things shape behaviour:</p>` +
        table(
          3,
          "Pin them and release them together.",
          ["Words and tools", "Model and run"],
          [
            ["instructions", "model ID"],
            ["tool schemas", "permission configuration"],
            ["test set", "SDK version"],
          ],
        ),
      "Third rule. Whatever changes behaviour gets a version. There are six such things. Three are the instructions, the tool schemas and the test set. The other three are the model ID, the permission configuration and the SDK version. Pin all six, and release them as one.",
    ),
    rule(
      "Pin it, and write it down",
      `<p>The SDK's hosting guide warns that even a patch release may break things: read the changelog before an update.</p>` +
        `<p>This course's advice: pin the exact version too.</p>` +
        `<p>Write into each run's first audit record, as the example does: mode, model, and prompt, tool and SDK versions.</p>` +
        `<p>So an odd result can be traced.</p>`,
      "Fourth rule. Pin the version, and write it down. The hosting guide of the SDK warns that even a patch release can break things, so read the changelog before you update. This course also advises pinning the exact version. Then write into the first audit record of each run, as the example does, the mode and the model, along with the versions of the prompt, the tool and the SDK. So an odd result can be traced to what was running.",
    ),
    rule(
      "A box for each ticket",
      `<p>With the Claude Agent SDK, each run starts its own command-line process, which holds the session.</p>` +
        `<p>The hosting guide suggests, as a starting point, “1 GiB RAM, 5 GiB disk, and 1 CPU per agent”.</p>` +
        `<p>Simple for a desk: one short-lived container per ticket.</p>` +
        `<p class="small">Keep real credentials outside it. In the secure deployment guide, a proxy beyond the agent's security boundary adds them.</p>`,
      "Fifth rule. Think about where it runs. With the Claude Agent SDK, each run starts its own command line process, and that process holds the session. As a starting point, the hosting guide suggests one gibibyte of memory, five of disk and one processor for each agent. For a desk, the simple pattern is one short lived container per ticket. And keep the real credentials out of it. In the secure deployment guide, a proxy that sits beyond the agent's security boundary adds them.",
    ),

    example(
      "How a vendor releases a change",
      `<p>Fin describes how every change to its support agent ships:</p>` +
        table(
          4,
          "Three stages.",
          ["Stage", "Test"],
          [
            ["first", "offline test on recorded conversations"],
            ["next", "live A/B test"],
            ["last", "monitored rollout"],
          ],
        ),
      "Now a real example, as the vendor describes it. Fin describes how every change to its support agent ships. Recorded conversations come first, as a test run offline. A live A B test follows. Last comes a rollout that is monitored.",
    ),
    example(
      "Why so careful",
      `<p>The same company said why in an earlier post, on Intercom's site:</p>` +
        `<p>“At the scale some of our customers run Fin, a 1% regression could affect thousands of conversations a day.”</p>`,
      "Why go to that trouble? The same company said why in an earlier post, on the Intercom site. I quote. At the scale some of our customers run Fin, a one percent regression could affect thousands of conversations a day. End of quote.",
    ),
    example(
      "Ready to step up?",
      MADE_UP +
        `<p>The tea shop shadows 100 tickets.</p>` +
        `<p>No unsupported refund request. But 12 of the 100 drafts need a rewrite.</p>` +
        `<p>The example bar says under 10%. <b>Stay in shadow.</b></p>`,
      "A made-up case. The tea shop shadows a hundred tickets. No refund request is unsupported. But twelve of the hundred drafts need a rewrite. The example bar asks for under ten percent. So the desk stays in shadow.",
    ),
    example(
      "In ops terms",
      `<p>Call it progressive delivery, with one twist.</p>` +
        table(
          5,
          "What a canary compares.",
          ["Canary for", "It compares"],
          [
            ["ordinary software", "error rates, which are cheap"],
            [
              "an agent",
              "how good outcomes are: sampled review or an automated judge",
            ],
          ],
        ) +
        `<p>Budget for measuring that first, then plan the rollout. A canary without it says nothing.</p>`,
      "In ops terms, call it progressive delivery, with one twist. For ordinary software, a canary watches error rates, and those are cheap to get. For an agent, a canary has to weigh how good the outcomes are, by reviewing a sample or with an automated judge. So put that measurement in the budget first, then plan the rollout. A canary without it says nothing.",
    ),

    questionSlide({
      id: "wa12-shadow-safe",
      heading: "A safe shadow",
      stem: "What must be true for a shadow run to do no harm?",
      options: [
        "When a person reads each draft the next day",
        "When the agent is given only old tickets",
        "When every write is stubbed",
        "When the refund limit is set very low",
      ],
      answer: 2,
      why: "Only with every write stubbed is the output compared but unable to take effect. A shadow agent with real write tools is an unannounced launch.",
      teaches: heading("Rules", "Shadow has a condition"),
    }),
    questionSlide({
      id: "wa12-six-things",
      heading: "One release",
      stem: "Which four are all among the six things pinned and released together?",
      options: [
        "Instructions, tool schemas, model ID, test set",
        "Instructions, model ID, audit log, test set",
        "Tool schemas, SDK version, ticket table, model ID",
        "Permissions, model ID, approval cards, test set",
      ],
      answer: 0,
      why: "The six are the instructions, tool schemas, model ID, permission configuration, SDK version and test set.",
      teaches: heading("Rules", "Six things, one release"),
    }),
    questionSlide({
      id: "wa12-canary-cost",
      heading: "A costlier canary",
      stem: "What makes an agent's canary dearer than a canary for ordinary software?",
      options: [
        "Its error rates take much longer to collect",
        "It must compare outcome quality, not just errors",
        "It needs a second agent for every live ticket",
        "It cannot run until the whole rollout is done",
      ],
      answer: 1,
      why: "Error rates are cheap to measure. Outcome quality needs sampled review or an automated judge, which has to be budgeted first.",
      teaches: heading("Cases", "In ops terms"),
    }),
    questionSlide({
      id: "wa12-one-unsupported",
      heading: "One bad request",
      stem: "A made-up case. In 100 shadowed tickets, 7 drafts need a rewrite and 1 refund request is not supported by the policy. By the example bar, what now?",
      options: [
        "Step up: rewrites are under the 10% bar",
        "Step up: a person will see every refund",
        "Stay in shadow: no such request is allowed",
        "Skip to auto small, with a lower limit",
      ],
      answer: 2,
      why: "The bar has two parts, and both must hold. The rewrites pass, but it allows no refund request that the policy does not support.",
      teaches: heading("Rules", "Agree the numbers first"),
    }),
    questionSlide({
      id: "wa12-patch",
      heading: "Just a patch",
      stem: "A made-up case. A developer says a new SDK patch release cannot break anything. What is advised?",
      options: [
        "Take it: only major releases break",
        "Take it, and check if results look odd",
        "Never update the SDK on a live desk",
        "Read the changelog first, and pin it",
      ],
      answer: 3,
      why: "By the hosting guide, a patch release may break things, so read the changelog. This course adds pinning.",
      teaches: heading("Rules", "Pin it, and write it down"),
    }),
  ],
};

export default deck;
