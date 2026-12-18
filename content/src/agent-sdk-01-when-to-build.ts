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
} from "./agent-sdk/common";

/**
 * Part 1 of the Agent SDK course: should this job be an agent at all? Principle: autonomy has a
 * price, so find the simplest solution. Rules: workflow or agent, the ladder, the five workflow
 * shapes, when an agent fits, and the three ways to build one. Cases: the on-call assistant that
 * the whole course builds. Every fact is in `agent-sdk/sources.md`.
 */

const SOURCE_BEA = `<span class="small">Building effective agents, Anthropic, 2024</span>`;

/** Three rungs, left to right, and who picks the next step on each. */
const LADDER = `<svg viewBox="0 0 360 96" width="360" role="img" aria-label="Three rungs from left to right: one call, a workflow, an agent. Under each, who picks the next step: no one, your code, the model.">
<rect class="part" x="2" y="6" width="104" height="34"/><text x="54" y="28" text-anchor="middle">One call</text>
<line class="line" x1="106" y1="23" x2="128" y2="23"/>
<rect class="part" x="128" y="6" width="104" height="34"/><text x="180" y="28" text-anchor="middle">Workflow</text>
<line class="line" x1="232" y1="23" x2="254" y2="23"/>
<rect class="part on" x="254" y="6" width="104" height="34"/><text x="306" y="28" text-anchor="middle">Agent</text>
<text x="54" y="62" text-anchor="middle">no next step</text>
<text x="180" y="62" text-anchor="middle">your code</text>
<text x="306" y="62" text-anchor="middle">the model</text>
<text x="180" y="88" text-anchor="middle">who picks the next step</text>
</svg>`;

const deck: DeckSource = {
  id: "agent-sdk-01-when-to-build",
  version: 2,
  title: "When to build an agent",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Part 1 of 10. Autonomy has a price: the ladder from one call to an agent, and three ways to build one. Facts as of December 2026.",
      "Welcome to part one of ten, on the ideas behind the Claude Agent SDK. Before we look at what the SDK does, we ask a harder question: should this job be an agent at all? First the principle, then the rules for deciding, then three cases. Five questions close the part.",
    ),

    principle(
      "Autonomy has a price",
      `<p>An agent picks its own next step. That freedom is what makes it useful, and what makes it costly.</p>` +
        env(
          "warning",
          `“The autonomous nature of agents means higher costs, and the potential for compounding errors.”<br>${SOURCE_BEA}`,
        ),
      "Here is the principle that runs through this whole course. An agent picks its own next step. That freedom is exactly what makes it useful for messy problems, and exactly what makes it expensive. Every step the model chooses is a step you did not plan. So you cannot say in advance how many steps there will be, what they will cost, or how one early mistake will carry into the steps after it. Anthropic's essay, Building effective agents, names both risks: higher costs, and the potential for compounding errors.",
    ),
    principle(
      "Simplest first",
      `<p>${hl("“…we recommend finding the simplest solution possible, and only increasing complexity when needed.”")}</p>` +
        `<p>Agentic systems “often trade latency and cost for better task performance”. Make that trade only when it “demonstrably improves outcomes”.</p>${SOURCE_BEA}`,
      "So the principle is short. Find the simplest solution possible, and only increase complexity when you need it. The same essay says that agentic systems often trade latency and cost for better task performance. That trade can be worth making. But make it only when the extra complexity demonstrably improves outcomes. The rest of this part turns that principle into rules you can apply.",
    ),

    rule(
      "Workflow or agent",
      table(
        1,
        "Who picks the next step decides which one you have.",
        ["", "Workflow", "Agent"],
        [
          ["Next step", "your code", "the model"],
          ["Steps", "known", "not known ahead"],
        ],
      ) +
        `<p class="small">Workflow: “predefined code paths”. Agent: the model “dynamically” directs “its own processes and tool usage”.</p>`,
      "The first rule is a definition, and it is sharper than it sounds. The essay calls a system a workflow when models and tools are orchestrated through predefined code paths. It calls it an agent when the model dynamically directs its own process and its use of tools. So the test is one question: who picks the next step? If your code does, it is a workflow, even when a model is called at every step. If the model does, it is an agent. How many steps there will be follows from that answer.",
    ),
    rule(
      "The ladder",
      figure(LADDER, 1, "Climb one rung at a time, and only with evidence.") +
        `<p>A rule of thumb of ours: start at the bottom, and move up only when the rung below fails on real tasks.</p>`,
      "Picture the choices as a ladder. At the bottom is one model call. That call can already be strong: the essay describes a model with retrieval, tools and memory added. In the middle is a workflow, where your code strings calls together. At the top is an agent. Our rule of thumb, which follows from the principle, is to start at the bottom, and climb one rung only when the rung below fails on real examples. Each rung up buys flexibility, and the essay is clear that it pays in latency and cost.",
    ),
    rule(
      "Five workflow shapes",
      table(
        2,
        "The workflow shapes of Building effective agents.",
        ["Shape", "What happens"],
        [
          ["Chaining", "a fixed sequence of steps"],
          ["Routing", "classify, then hand to a specialist"],
          ["Parallel", "several calls, combined by code"],
          ["Orchestrator-workers", "one model splits the work among workers"],
          [
            "Evaluator-optimizer",
            "one drafts, another judges and sends it back",
          ],
        ],
      ),
      "The middle rung is wider than people think. The essay names five shapes of workflow. Prompt chaining runs a fixed sequence of steps. Routing classifies the input and hands it to a specialist. Parallelization runs several calls at once, and combines their results in code. In orchestrator and workers, one model breaks the task down and hands the parts to workers. In evaluator and optimizer, one model drafts, and another judges the draft and sends it back. Many jobs that feel like agents fit one of these.",
    ),
    rule(
      "When an agent fits",
      env(
        "definition",
        "“Open-ended problems where it's difficult or impossible to predict the required number of steps.”",
        { title: "A good fit" },
      ) +
        `<p>A rule of thumb of ours, not the essay's: check four things.</p>` +
        steps([
          "Complex: the path can't be written down",
          "Valuable: worth the cost and the wait",
          "Within reach: the model can do it",
          "Recoverable: errors are cheap to catch",
        ]),
      "So when does an agent fit? The essay's answer: open-ended problems, where it is difficult or impossible to predict the required number of steps, and where you have some level of trust in the model's decisions. Here is a rule of thumb of our own for applying it. Is the task too complex to write down as a path? Is the result worth the extra cost and waiting? Can the model actually do it? And are its errors cheap to catch, with tests, review, or a way to roll back? If any answer is no, stay lower on the ladder.",
    ),
    rule(
      "Three ways to build",
      `<p><b>Messages API</b>: you write the loop, with direct access to the Claude API.</p>` +
        `<p><b>Agent SDK</b>: Claude Code in a process you run, with its tools, permissions, sessions and hooks.</p>` +
        `<p><b>Managed Agents</b>: Anthropic runs the loop, and the tools run in a sandbox in its cloud, or yours.</p>` +
        `<p class="small">They differ in who runs the agent, and what comes built in. In all three, the model is reached over an API: what it reads, tool results included, is sent to it.</p>`,
      "Once you know you want an agent, there are three ways to build it with Claude, and the Agent SDK docs compare them by who runs the agent and what comes built in. On the Messages API, you write the tool loop yourself, or let the beta tool runner drive it. The Agent SDK is a library that runs Claude Code in a process you operate, with its built in tools, permissions, sessions and hooks. Managed Agents hosts the loop for you, and runs the tools in a sandbox in Anthropic's cloud, or in one you host. One thing is the same in all three: the model is reached over an API, and the SDK needs an API key. So whatever the model reads, tool results included, is sent to it.",
    ),
    rule(
      "Picking one",
      `<p>Our guidance, not the docs':</p>` +
        steps([
          "One call, or a fixed path? The Messages API.",
          "An agent you run yourself, next to your files and systems? The Agent SDK.",
          "An agent, but no need to run the loop? Managed Agents.",
        ]) +
        env(
          "note",
          '“If you don\'t need to run the agent loop itself on your own infrastructure, consider Managed Agents instead.” <span class="small">The Agent SDK hosting guide</span>',
        ),
      "Here is our own guidance: picking one comes down to two questions. First, do you need an agent at all, or is one call or a fixed path enough? Then the Messages API is usually the simplest choice, though the SDK can run a fixed path too. Second, if you need an agent, must the loop run on your own infrastructure, next to your files and systems? Then the Agent SDK. The SDK's own hosting guide adds a line worth remembering: if you don't need to run the agent loop itself on your own infrastructure, consider Managed Agents instead. This course is about the SDK, but its principles carry over.",
    ),

    example(
      "The on-call assistant",
      `<p>Our example for all ten parts: an assistant for the engineer on call.</p>` +
        env(
          "example",
          "3 a.m. An alert: latency at the order gateway is ten times normal. The assistant could do three jobs:",
          { number: 1 },
        ) +
        steps([
          "Post a one-line summary of the alert",
          "Run the disk-full runbook: check, clean, check again",
          "Find out why latency rose, when no runbook matches",
        ]),
      "Now the cases. Throughout this course we build one example: an assistant for the engineer on call. It is three in the morning, and an alert fires: latency at the order gateway is ten times normal. The assistant could do three different jobs here. It could post a one line summary of the alert to the team's channel. It could run the runbook for a full disk: check the disk, clean out old logs, then check again. Or it could find out why the latency rose, when no runbook matches.",
    ),
    example(
      "One rung for each job",
      table(
        3,
        "Each job on its own rung.",
        ["Job", "Rung", "Why"],
        [
          ["Summary", "one call", "one input, one output"],
          ["Disk runbook", "workflow: a chain", "the steps are known"],
          ["Why it is slow", "agent", "the steps are not known"],
        ],
      ),
      "Put each job on the ladder. The summary is one call: one input, one output, nothing to decide. The disk runbook is a workflow, a prompt chain, because the steps are known in advance and should run the same way every time. Only the investigation needs an agent. Nobody can say beforehand whether it takes three steps or thirty, which logs matter, or which metric to check next. One assistant, three rungs. Building all three as agents would make the two easy jobs slower, dearer, and harder to test.",
    ),
    example(
      "A fixed path is a feature",
      env(
        "example",
        "Suppose the disk runbook is built as an agent. One night it decides the disk looks fine, skips the second check, and reports success. As a chain, the check is a step it cannot skip.",
        { number: 2 },
      ) +
        `<p>The investigation needs a shell on the team's servers, and approval before a restart: the Agent SDK in their own process, or Managed Agents with a sandbox they host.</p>`,
      "One last case, and a cautionary one. Suppose the team had built the disk runbook as an agent anyway. Most nights it works. Then one night it decides the disk looks fine, skips the second check, and reports success. As a prompt chain, that check is a step it cannot skip. For the investigation, the team needs a shell on their own servers, and a person's approval before any restart. That points to the Agent SDK in their own process, or to Managed Agents with a sandbox they host. Parts two to ten build that agent.",
    ),

    questionSlide({
      id: "sdk1-next-step",
      heading: "Who picks the next step?",
      stem: "A script asks the model to classify an alert, then code runs the matching runbook, step by step. Who picks the next step, and what is it?",
      options: [
        "The model, so it is an agent",
        "Your code, so it is a workflow",
        "The runbook, so it is neither one",
        "The alert, so it is an agent",
      ],
      answer: 1,
      why: "The model only classifies. What happens next is fixed in code, so your code picks each step: a workflow, “orchestrated through predefined code paths”.",
      say: "A script asks the model to classify an alert, then code runs the matching runbook, step by step. Who picks the next step, and what is it? Tap the answer you think is right.",
      teaches: heading("Rules", "Workflow or agent"),
    }),
    questionSlide({
      id: "sdk1-simplest",
      heading: "All 100 pass",
      stem: "A one-call summariser handles all 100 test alerts well. A teammate wants to make it an agent, to be safe. What does the principle say?",
      options: [
        "Make it an agent, since agents can handle more cases",
        "Make it a workflow first, as a step towards an agent",
        "Keep the one call; no evidence says change helps",
      ],
      answer: 2,
      why: "Add complexity only when it demonstrably improves outcomes. Agentic systems often trade latency and cost for better performance; with nothing failing, there is nothing to buy.",
      say: "A one call summariser handles all hundred test alerts well. A teammate wants to make it an agent, to be safe. What does the principle say? Tap the answer you think is right.",
      teaches: heading("Principle", "Simplest first"),
    }),
    questionSlide({
      id: "sdk1-shape",
      heading: "Draft and judge",
      stem: "One model drafts a post-incident report. A second checks it against the timeline and sends it back with notes until it passes. Which shape is this?",
      options: [
        "Prompt chaining",
        "Orchestrator-workers",
        "Parallelization",
        "Evaluator-optimizer",
      ],
      answer: 3,
      why: "One model generates, another evaluates and sends feedback, in a loop: evaluator-optimizer. It is still a workflow, because that loop is fixed in your code.",
      say: "One model drafts a post incident report. A second checks it against the timeline and sends it back with notes, until it passes. Which shape is this? Tap the answer you think is right.",
      teaches: heading("Rules", "Five workflow shapes"),
    }),
    questionSlide({
      id: "sdk1-fit",
      heading: "Which job needs an agent?",
      stem: "Which of these jobs is the best fit for an agent?",
      options: [
        "Turning each alert into a one-line summary",
        "Rotating logs when a disk passes 90 percent",
        "Finding why latency rose when no runbook matches",
        "Routing each alert to its team by the service name",
      ],
      answer: 2,
      why: "Only the investigation is open-ended: no one can predict how many steps it takes. The other three follow a known path, so a call or a workflow is cheaper and easier to test.",
      say: "Which of these jobs is the best fit for an agent? Tap the answer you think is right.",
      teaches: heading("Rules", "When an agent fits"),
    }),
    questionSlide({
      id: "sdk1-build",
      heading: "Your machines, not your loop",
      stem: "Commands must run only on your own machines, and you would rather not run the agent loop yourself. Which way to build fits?",
      options: [
        "The Agent SDK is the only choice",
        "Managed Agents, with a sandbox you host",
        "Managed Agents, in Anthropic's cloud sandbox",
        "The Messages API, with your own loop",
      ],
      answer: 1,
      why: "Managed Agents runs the loop for you, and its tools can run in a sandbox you host. The Agent SDK also runs commands on your machines, but then you run the loop as well.",
      say: "Commands must run only on your own machines, and you would rather not run the agent loop yourself. Which way to build fits? Tap the answer you think is right.",
      teaches: heading("Rules", "Three ways to build"),
    }),
  ],
  check: [
    {
      id: "sdk1-c-ladder",
      stem: "A support bot is one model call that answers refund questions. On real tickets it often fails: each answer needs the order status first, then the refund policy. By the ladder, what comes next?",
      options: [
        "Add a workflow of fixed steps",
        "Jump to an agent at once",
        "Keep the one call as it is",
      ],
      answer: 0,
      why: "The ladder climbs one rung at a time, and only when the rung below fails on real tasks. The one call failed, so try the next rung: a workflow, where your code strings the calls together. An agent is a rung further up, and the steps here are known anyway.",
      teaches: heading("Rules", "The ladder"),
    },
    {
      id: "sdk1-c-price",
      stem: "A data-pipeline agent picks its own steps. In step 2 it misreads a date column. Steps 3 to 9 all build on that, and the final report is wrong. Which price of autonomy is this?",
      options: [
        "Higher costs",
        "Compounding errors",
        "A predefined code path",
        "A slower first step",
      ],
      answer: 1,
      why: "The principle names two prices of autonomy: higher costs, and compounding errors. One early mistake fed every later step the agent chose, so the whole run ended wrong. Cost is not the problem in this story.",
      teaches: heading("Principle", "Autonomy has a price"),
    },
    {
      id: "sdk1-c-picking",
      stem: "A support bot must pick its own steps to resolve tickets, using files and a database on the team's own servers. The team needs the agent loop itself to run there. Which way to build fits?",
      options: ["Managed Agents", "One Messages API call", "The Agent SDK"],
      answer: 2,
      why: "A single call has no loop, and this bot must pick its own steps. Managed Agents suits a team that does not need to run the loop on its own infrastructure. An agent you run yourself, next to your files and systems, is the Agent SDK.",
      teaches: heading("Rules", "Picking one"),
    },
  ],
};

export default deck;
