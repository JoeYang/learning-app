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
import { ONE_AGENT_STEP } from "./workflow-agents/figures";

/**
 * Session 2 of the workflow agents course: workflow or agent. Principle: code or a model chooses
 * the next step. Rules: the one question, the five workflow patterns, give the model only the
 * judgement, start with one agent and one writer. Cases: the refund desk drawing, Stripe,
 * Salesforce, a made-up one writer. Every fact is in `workflow-agents/sources.md`.
 */

const MADE_UP = `<p class="small">A made-up case</p>`;

const deck: DeckSource = {
  id: "workflow-agents-02-workflow-or-agent",
  version: 1,
  title: "Workflow or agent: who chooses the next step",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session two of eighteen. In a workflow, code fixes the path. In an agent, a model picks each move. Real systems mix the two.",
      "Welcome to session two of eighteen. The subject is one choice: who picks the next step, your code or a model. We meet five workflow patterns, a way to mix code and model, and a rule about who may write. Then cases, and five questions to close.",
    ),

    principle(
      "Mostly workflow",
      `<p><b>Workflow</b>: code fixes the path. <b>Agent</b>: a model picks each move.</p>` +
        `<p>${hl("Where real production systems have been described, they are chiefly workflow, with agent steps here and there.")}</p>`,
      "Here is the principle. In a workflow, your code fixes the path. In an agent, a model picks each move. You may expect the production systems to be all agent. Where their details have been published, they are chiefly workflow, with agent steps here and there.",
    ),

    rule(
      "One question to ask",
      `<p>For any step: ${hl("who decides what happens next?")}</p>` +
        `<p>Anthropic, <i>Building effective agents</i>:</p>` +
        `<p class="small">Workflows: “systems where LLMs and tools are orchestrated through predefined code paths”.</p>` +
        `<p class="small">Agents: “systems where LLMs dynamically direct their own processes and tool usage”.</p>`,
      "First rule. For any step, ask who decides what happens next: your code, or the model. Anthropic's essay on building effective agents draws the same line. Workflows are systems where models and tools are run through code paths fixed in advance. Agents are systems where the model directs its own process and its own use of tools. Ask it step by step, because one system can hold both kinds.",
    ),
    rule(
      "Patterns: in line and split",
      `<p>The same essay names five workflow patterns. Three:</p>` +
        table(
          1,
          "With the refund desk as the example.",
          ["Pattern", "At the desk"],
          [
            [
              `Prompt chaining<br><span class="small">fixed run of calls</span>`,
              "classify, then draft",
            ],
            [
              `Routing<br><span class="small">one call picks a branch</span>`,
              "refund, status or product",
            ],
            [
              `Parallelisation<br><span class="small">at once, then combine</span>`,
              "policy and order history",
            ],
          ],
        ),
      "Second rule. Know the workflow patterns before you reach for an agent. There are five. The running example is a refund desk at a small online shop. In prompt chaining, model calls run in a fixed sequence: classify the ticket, then draft the reply. In routing, one call picks a branch: a refund, an order status, or a product question. In parallelisation, several calls run at once and the results are combined: check the policy and the order history together.",
    ),
    rule(
      "Patterns: two more",
      table(
        2,
        "The other two of the five.",
        ["Pattern", "At the desk"],
        [
          [
            `Orchestrator and workers<br><span class="small">one model splits work for others</span>`,
            "rare at this size",
          ],
          [
            `Evaluator and optimiser<br><span class="small">one drafts, another critiques</span>`,
            "a tone check on the draft",
          ],
        ],
      ),
      "The other two. In orchestrator and workers, one model splits the work and hands it to others. A desk this small rarely needs that. In evaluator and optimiser, one call drafts and another critiques what it wrote. At the desk, that is a tone check on the draft reply.",
    ),
    rule(
      "Give the model the judgement",
      `<p>${hl("Only the judgement calls go to the model. Code holds everything else.")}</p>` +
        `<p>Code: steps that are the same every time.</p>` +
        `<p>Model: the open-ended steps.</p>`,
      "Third rule. Only the judgement calls go to the model, and code holds everything else. A step that is done the same way every time does not need a model to choose it. An open-ended step is where the model earns its place. This mix is the one that wins.",
    ),
    rule(
      "Start with one agent",
      `<p>Anthropic reported, in its own data, typical token use:</p>` +
        table(
          3,
          "Against a chat.",
          ["Kind", "Tokens"],
          [
            ["a chat", "the base"],
            ["agents", "about 4 times"],
            ["multi-agent", "about 15 times"],
          ],
        ),
      "Fourth rule. Start with one agent. More agents cost more. Anthropic reported that in its own data, agents typically use about four times the tokens of a chat. Multi agent systems use about fifteen times. So an extra agent has to earn its cost.",
    ),
    rule(
      "One writer",
      `<p><b>Pays off:</b> broad work that only reads, like a search across lots of places.</p>` +
        `<p><b>Hurts:</b> a pair of agents editing one thing.</p>` +
        `<p>Cognition, maker of the Devin coding agent, 2026: “multi-agent systems work best today when writes stay single-threaded”.</p>`,
      "Fifth rule. Let one agent write. Extra agents pay off for broad work that only reads, like a search across lots of places. They hurt when a pair of agents edit one thing. Cognition, which makes the Devin coding agent, said in twenty twenty six that multi agent systems work best today when writes stay single threaded. That means: many may read, one at a time changes.",
    ),

    example(
      "One agent step",
      figure(
        ONE_AGENT_STEP,
        1,
        "Only the marked box is chosen by a model. It cannot commit anything by itself.",
      ),
      "Now the cases. Here is the refund desk as a workflow with one agent step inside. A new ticket triggers it. Fixed code loads the case. Then the agent step, where the model picks tools, and reads the order and the policy. Then a gate checks policy, and a person is brought in if needed. Fixed code commits. The model chooses only inside the marked box, and it cannot commit anything by itself.",
    ),
    example(
      "Stripe and Salesforce",
      `<p>Stripe wraps its coding agents in <b>blueprints</b>: linting and the branch push are plain code. The agent gets only the open-ended parts.</p>` +
        `<p>Salesforce Ben, January 2026, <b>reports</b> Salesforce moving to “a more deterministic approach”.</p>` +
        `<p class="small">A senior executive there, as quoted: “we pair LLM creativity with deterministic execution”.</p>`,
      "Two real examples. Stripe wraps its coding agents in what it calls blueprints. Running the code checkers and pushing the branch are plain code, and the agent gets only the open ended parts. So the agent does not decide whether the checks run. Then a report. An article in Salesforce Ben said, in January twenty twenty six that Salesforce was moving to a more deterministic approach for its agents. It quoted a senior executive: we pair LLM creativity with deterministic execution. In plain words, the model may be inventive, but what runs is fixed. That one is an article's report, so hold it as that.",
    ),
    example(
      "Many readers, one refund",
      MADE_UP +
        `<p>A large order dispute. Three agents read at once: the order history, the policy, past tickets.</p>` +
        `<p>They report back. ${hl("Only one path commits the refund.")}</p>` +
        `<p class="small">Two agents that could both pay might refund the same order twice.</p>`,
      "A made-up case. A customer disputes a large order. Three agents read at the same time: one the order history, one the policy, one the past tickets. That is wide work that only reads, so the extra agents can pay off. Then they report back, and only one path may commit a refund. If two agents could both pay, the same order might be refunded twice.",
    ),
    example(
      "In ops terms",
      `<p>Both are state machines. What picks the next state?</p>` +
        table(
          4,
          "The transition function.",
          ["Kind", "Chooses"],
          [
            ["workflow", "code"],
            ["agent", "a model call"],
          ],
        ) +
        `<p class="small">Inngest: “A durable agent is a durable workflow whose next step is chosen by a model.”</p>` +
        `<p>Keep as many moves as you can in code. New operating practice is needed only for the rest.</p>`,
      "In ops terms, both are state machines. In a workflow, the function that picks the next state is code. In an agent, it is a model call. Inngest says it this way: a durable agent is a durable workflow whose next step is chosen by a model. So keep as many moves as you can in code, and you need new operating practice only for the few that are left. The single writer rule is like a sequencer: many readers, one thing that commits.",
    ),

    questionSlide({
      id: "wa02-the-question",
      heading: "Telling them apart",
      stem: "Which single question separates a workflow step from an agent step?",
      options: [
        "Is a model called anywhere in this step?",
        "Who decides what happens next: code or model?",
        "Can this step change any stored data?",
        "How many tools are offered to this step?",
      ],
      answer: 1,
      why: "In a workflow code decides what happens next. In an agent the model decides. A workflow may still call a model, use tools and change data.",
      teaches: heading("Rules", "One question to ask"),
    }),
    questionSlide({
      id: "wa02-pattern-names",
      heading: "Name the patterns",
      stem: "Which list holds only workflow patterns that Anthropic's essay names?",
      options: [
        "Routing, blueprints, parallelisation",
        "Prompt chaining, compaction, routing",
        "Routing, parallelisation, prompt chaining",
        "Orchestrator and workers, single writer, routing",
      ],
      answer: 2,
      why: "The five are prompt chaining, routing, parallelisation, orchestrator and workers, and evaluator and optimiser. Blueprints are Stripe's name for the frames its coding agents run in, and a single writer is a rule, not a pattern.",
      teaches: heading("Rules", "Patterns: in line and split"),
    }),
    questionSlide({
      id: "wa02-extra-agents",
      heading: "More than one",
      stem: "When do extra agents help, and when do they hurt?",
      options: [
        "Help on two edits to one record; hurt on wide searches",
        "Help whenever budget allows; hurt only through token cost",
        "Help on long tasks; hurt on short ones",
        "Help on wide read-only work; hurt when two change one thing",
      ],
      answer: 3,
      why: "Extra agents pay off for wide work that only reads. They hurt when more than one of them changes the same thing, so keep writes single-threaded.",
      teaches: heading("Rules", "One writer"),
    }),
    questionSlide({
      id: "wa02-token-bill",
      heading: "The token bill",
      stem: "A made-up case. A chat about a ticket uses 2,000 tokens. By the ratios Anthropic reported for its own data, about how many would a multi-agent system use?",
      options: ["About 30,000", "About 8,000", "About 17,000", "About 4,000"],
      answer: 0,
      why: "Anthropic reported that multi-agent systems typically use about 15 times the tokens of a chat: 15 times 2,000 is 30,000. About 8,000 would be the figure for agents, at 4 times.",
      teaches: heading("Rules", "Start with one agent"),
    }),
    questionSlide({
      id: "wa02-invoice-job",
      heading: "A night job",
      stem: "A made-up case. A night job fetches an invoice, works out why its total is off, and files a report. What stays in code?",
      options: [
        "Nothing; an agent picks every step",
        "Fetching and filing",
        "Only the working out",
        "Fetching, but not filing",
      ],
      answer: 1,
      why: "Fetching and filing are the same every time, so code runs them. Working out why totals differ is the open-ended part, which needs the model's judgement.",
      teaches: heading("Rules", "Give the model the judgement"),
    }),
  ],
};

export default deck;
