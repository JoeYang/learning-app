import {
  code,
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
} from "./agent-sdk/common";

/**
 * Part 8 of the Agent SDK course: subagents and orchestration. Principle: split work by context,
 * not by org chart. Rules: what a subagent has and sees, how it is chosen, the three caps, and the
 * price. Cases: six services searched at once, a brief that left out the time, and a fix that
 * stays with one agent. Every fact is in `agent-sdk/sources-08-10.md`.
 */

const SOURCE_SUB = `<span class="small">Agent SDK docs, Subagents</span>`;
const SOURCE_MAR = `<span class="small">How we built our multi-agent research system, Anthropic, 2025</span>`;

/** The one snippet of the part: the four fields that make a subagent what it is. */
const DEFINITION = code(`agents: {
  "log-searcher": {
    description: "Searches one service's logs",
    prompt: "You search logs. Report errors only.",
    tools: ["Read", "Grep", "Glob"],
    model: "sonnet",
  },
}`);

const deck: DeckSource = {
  id: "agent-sdk-08-subagents",
  version: 2,
  title: "Subagents and orchestration",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Part 8 of 10. Subagents and orchestration: split work by context, not by org chart. Facts as of December 2026.",
      "Welcome to part eight of ten. So far the on-call assistant is one agent with one long conversation. In this part it learns to delegate. We start with why a second agent helps at all. Then come the rules: what a subagent sees, how it is chosen, which limits to set, and what it costs. Three cases follow, set at three in the morning. Five questions close the part.",
    ),

    principle(
      "Why a second agent",
      `<p>Subagents are separate agent instances. The docs name four benefits:</p>` +
        `<p><b>Context isolation</b>: only the final message returns to the parent.</p>` +
        `<p><b>Parallelization</b>: independent subtasks finish in the time of the slowest.</p>` +
        `<p><b>Specialized instructions</b>: a prompt only this task needs.</p>` +
        `<p><b>Tool restrictions</b>: limit what it can do.</p>` +
        SOURCE_SUB,
      "Why would an agent hand work to another agent? The SDK docs give four reasons. First, context isolation. The subagent reads files and runs searches in its own conversation, and only its final message comes back to the parent. Second, parallelization: independent subtasks finish in the time of the slowest one, not the sum of all of them. Third, specialized instructions, so the main prompt stays short. Fourth, tool restrictions, so a reviewer can read but never write. Each reason is about a context: what goes into it, and what it may do.",
    ),
    principle(
      "Split by context, not by org chart",
      `<p>Anthropic's research team: subagents work “in parallel with their own context windows”, then condense “the most important tokens” for the lead.</p>` +
        `<p>Work that must “share the same context” is “not a good fit for multi-agent systems today”.</p>` +
        `<p>${hl("Our principle: split work where contexts can be separate, not along job titles.")}</p>` +
        SOURCE_MAR,
      "Here is the principle for this part. Anthropic's research team explains why their subagents work. Each one searches in parallel, in its own context window, and condenses what it finds into the most important tokens for the lead agent. The same post warns about work where agents must share the same context. That is not a good fit today. So our principle is this: split work where the contexts can be separate. Do not split it along job titles, a planner here and a reviewer there, because a title says nothing about what an agent needs to know.",
    ),

    rule(
      "What defines a subagent",
      DEFINITION +
        `<p>Listing a tool “doesn't pre-approve it”.</p>` +
        SOURCE_SUB,
      "A subagent is defined by a few fields. The description tells the parent when to use it. The prompt is the subagent's own system prompt. The tools list limits what it can do, and if you leave it out, the subagent inherits every tool available to subagents. The model can differ from the parent's, so a high stakes review can use a more capable one. One detail from the docs: listing a tool does not pre approve it. Approval is still a question for the permission rules you met in part five.",
    ),
    rule(
      "What a subagent sees",
      table(
        1,
        "What reaches a subagent that is not a fork.",
        ["Receives", "Does not receive"],
        [
          ["Its own system prompt", "The parent's conversation history"],
          ["The Agent tool's prompt", "The parent's tool results"],
          [
            "Project CLAUDE.md, if settingSources loads it",
            "The parent's system prompt",
          ],
        ],
      ) +
        `<p>“The only content you pass from parent to subagent is the Agent tool's prompt string”, so put file paths and decisions in it. A fork is the exception.</p>` +
        SOURCE_SUB,
      "Here is the rule that trips people up. A subagent does not see the parent's conversation. It gets its own system prompt, the project's CLAUDE dot M D file if the setting sources load it, and one more thing: the prompt string the parent writes when it calls the Agent tool. Not the history, not the tool results, not the parent's system prompt. The docs say that prompt string is the only content you pass, so file paths, error messages and decisions must be in it. A fork is the exception. It copies the conversation so far.",
    ),
    rule(
      "A brief that works",
      env(
        "note",
        `“Each subagent needs an objective, an output format, guidance on the tools and sources to use, and clear task boundaries.”<br>${SOURCE_MAR}`,
      ) +
        `<p>Without detailed task descriptions, agents “duplicate work, leave gaps, or fail to find necessary information”.</p>`,
      "So what goes in that prompt? Anthropic's research team learned this the hard way. Their lead agent first gave short instructions, like research the semiconductor shortage. The subagents misread the task or repeated each other's searches. One explored the 2021 automotive chip crisis, while two others duplicated work on the current supply chains. Their fix: each subagent needs an objective, an output format, guidance on the tools and sources to use, and clear task boundaries. Without detailed task descriptions, agents duplicate work, leave gaps, or fail to find what they need.",
    ),
    rule(
      "The description decides",
      env(
        "note",
        `“Claude automatically decides when to invoke subagents based on the task and each subagent's description.”<br>${SOURCE_SUB}`,
      ) +
        `<p>The docs: “Write clear, specific descriptions”. To ask for one, name it in your prompt.</p>` +
        `<p>Define none, and Claude can still use the built-in <b>general-purpose</b> subagent.</p>`,
      "How does the parent choose a subagent? By its description. The docs say Claude automatically decides when to invoke subagents, based on the task and each subagent's description. So the description should say clearly and specifically when to use that subagent. Claude calls subagents through the Agent tool. If Claude keeps doing the work itself, the docs suggest two fixes: name the subagent in your prompt, and write a clearer description. And even if you define no subagents at all, Claude can still spawn the built in general purpose one.",
    ),
    rule(
      "Three caps",
      `<p><b>Depth</b>: 3 layers by default. At the bottom, a subagent does the work itself.</p>` +
        `<p><b>Concurrency</b>: “At least 20 subagents running at once” by default. Past the cap, a spawn is refused: “Concurrent subagent limit reached”. The docs name one exception.</p>` +
        `<p><b>Spend</b>: no limit by default; subagent requests count. At the cap, spawns are refused.</p>` +
        `<p>You set them in code. Claude Code “enforces them however Claude decides to delegate”.</p>`,
      "Claude decides when to spawn a subagent, and how many. A subagent can spawn its own, so one prompt can grow into a tree. Three caps can bound it. Depth: three layers below your main agent, by default. Concurrency: at least twenty at once, and past the cap a spawn is refused with a message. The docs name one exception. Spend: no limit unless you set one, and subagent requests count. You set the caps in code, and Claude Code enforces them however Claude decides to delegate. The spend cap is checked after each response, so leave headroom.",
    ),
    rule(
      "The price of splitting",
      `<p>Anthropic's data on its Research feature (June 2025):</p>` +
        `<p><b>Agents</b>: “about 4× more tokens than chat interactions”.</p>` +
        `<p><b>Multi-agent systems</b>: “about 15× more tokens than chats”.</p>` +
        `<p>Work with “many dependencies between agents” is “not a good fit for multi-agent systems today”.</p>` +
        `<p class="small">Our reading: tightly coupled work suits one agent.</p>`,
      "Subagents are not free. In Anthropic's June 2025 data on its research feature, agents typically use about four times more tokens than chat, and multi agent systems about fifteen times more. So the task has to be worth it: the post says the value must be high enough to pay for the increased performance. It says multi agent systems excel at valuable tasks with heavy parallelization, information beyond one context window, and many complex tools. Work with many dependencies between agents is not a good fit today. Our reading: tightly coupled work suits one agent.",
    ),

    example(
      "Six services at once",
      env(
        "example",
        "Suppose the alert names six services. The assistant starts one read-only subagent for each, to search that service's logs.",
        { number: 1 },
      ) +
        steps([
          "Each searches in its own context",
          "Only a short final message comes back",
          "Six searches take the time of the slowest",
        ]) +
        `<p class="small">Our view: worth the extra tokens at 3 a.m.</p>`,
      "First case. Suppose the assistant has to search the logs of six services for the same error. In one conversation, six piles of log lines would fill its context, and the searches would run one after another. Instead the parent starts six subagents with read only tools, one per service. Each searches in its own context, and only a short final message comes back. The six run side by side, so the job takes about as long as the slowest one. It costs more tokens. At three in the morning, that is probably worth it.",
    ),
    example(
      "The brief that left out the time",
      env(
        "example",
        "Suppose the parent knows the trouble began at 02:47. It tells a subagent only: check the payments logs for errors.",
        { number: 2 },
      ) +
        `<p>The subagent never saw the time. It searches the wrong hours, and reports nothing unusual.</p>` +
        `<p><b>The fix</b>: put the objective, the time window, the answer format and the boundaries in the prompt.</p>`,
      "Second case, a failure that is easy to cause. Suppose the parent learned early on that the trouble began at two forty seven. Then it hands a subagent this prompt: check the payments logs for errors. The subagent never saw that time. It reads the wrong hours, reports nothing unusual, and the parent has no reason to doubt it. The fix is in the brief: the objective, the incident window, the shape of the answer, and where to stop. Anthropic saw the same thing: vague instructions made subagents misread the task, or repeat each other's work.",
    ),
    example(
      "One agent fixes it",
      env(
        "example",
        "Suppose the cause is a bad config. The fix: roll it back, restart the gateway after approval, check latency.",
        { number: 3 },
      ) +
        `<p>Each step needs the result of the one before. Our view: one agent, one context. Keep subagents for the search.</p>` +
        `<p class="small">Anthropic: “most coding tasks involve fewer truly parallelizable tasks than research”.</p>`,
      "Third case, and a case for not splitting. Suppose the investigation has found the cause: a bad configuration change. The fix has three steps. Roll the change back. Restart the gateway, once the engineer approves. Then check that latency has fallen. Each step needs what the one before found. Our view is that this is one agent in one context. Split it up, and every hand off carries only what a prompt can hold. Anthropic's post says most coding tasks have fewer truly parallelizable parts than research. Use subagents for the search, and one agent for the fix.",
    ),

    questionSlide({
      id: "sdk8-sees-only-brief",
      heading: "What does it know?",
      stem: "The parent learned from its tool results that the incident began at 02:47. It starts a subagent to check one service's logs, and the prompt does not give the time. The time is in no file. What does the subagent know about it?",
      options: [
        "Everything, because it shares the parent's history",
        "The tool results, but not the parent's messages",
        "Nothing, unless the prompt says it",
        "Whatever the parent's system prompt contains",
      ],
      answer: 2,
      why: "A subagent that is not a fork starts fresh. It gets its own prompt and the Agent tool's prompt, not the parent's history, tool results or system prompt. “The only content you pass from parent to subagent is the Agent tool's prompt string”, so file paths and decisions go in the prompt.",
      say: "The parent learned from its tool results that the incident began at two forty seven. It starts a subagent to check one service's logs, and the prompt does not give the time. The time is in no file. What does the subagent know about it? Tap the answer you think is right.",
      teaches: heading("Rules", "What a subagent sees"),
    }),
    questionSlide({
      id: "sdk8-description",
      heading: "Claude does it itself",
      stem: "You defined a log-searching subagent, but Claude keeps searching the logs itself. Which change fits the docs' advice?",
      options: [
        "Give the subagent a much longer and more detailed system prompt",
        "Say in its description when to use it",
        "Raise the depth cap so it can nest further",
        "Add more tools to its tool list",
      ],
      answer: 1,
      why: "Claude chooses a subagent from the task and the subagent's description, so a clear, specific description is the fix, or naming the subagent in the prompt. The system prompt shapes the subagent once it runs, not whether it is chosen.",
      say: "You defined a log searching subagent, but Claude keeps searching the logs itself. Which change fits the docs' advice? Tap the answer you think is right.",
      teaches: heading("Rules", "The description decides"),
    }),
    questionSlide({
      id: "sdk8-concurrency",
      heading: "A sixth subagent",
      stem: "The team set the concurrency cap to five, instead of the default. Five subagents are running, and Claude tries to start a sixth. What happens?",
      options: [
        "The oldest running subagent is stopped to make room",
        "It waits in a queue and starts on its own later",
        "The whole query ends with an error result",
        "It is refused, with a limit-reached result",
      ],
      answer: 3,
      why: "At the concurrency cap Claude Code refuses to spawn another subagent and returns “Concurrent subagent limit reached”, until the running count drops below the limit. Claude receives that result.",
      say: "The team set the concurrency cap to five, instead of the default. Five subagents are running, and Claude tries to start a sixth. What happens? Tap the answer you think is right.",
      teaches: heading("Rules", "Three caps"),
    }),
    questionSlide({
      id: "sdk8-split",
      heading: "Where to cut",
      stem: "Which way of splitting the investigation follows the principle?",
      options: [
        "One subagent per service's logs, each returning a short summary",
        "Triage, Investigator, Fixer and Reporter, each passing notes to the next",
        "A manager subagent that supervises a second subagent",
        "One subagent for each step of the runbook, in order",
      ],
      answer: 0,
      why: "The principle splits where contexts can be separate. Six log searches are independent, and each gains from its own window. Splitting by job title or by sequential step cuts work that needs the same context.",
      say: "Which way of splitting the investigation follows the principle? Tap the answer you think is right.",
      teaches: heading("Principle", "Split by context, not by org chart"),
    }),
    questionSlide({
      id: "sdk8-one-agent",
      heading: "Roll back, restart, check",
      stem: "The assistant must roll back a config, restart the gateway, then check latency. Each step uses what the last one found. What does the deck suggest?",
      options: [
        "Three subagents in parallel, one for each of the three steps",
        "Three subagents, each given only the name of its own step",
        "One agent, because each step needs the last one's result",
      ],
      answer: 2,
      why: "Each step depends on the one before, so this is tightly coupled work. Our view: one agent in one context, with subagents kept for the independent search. Parallel subagents could not use results that do not exist yet.",
      say: "The assistant must roll back a config, restart the gateway, then check latency. Each step uses what the last one found. What does the deck suggest? Tap the answer you think is right.",
      teaches: heading("Cases", "One agent fixes it"),
    }),
  ],
  check: [
    {
      id: "sdk8-c-benefit",
      stem: "A code-review agent hands the review to a subagent that can read files but has no Write or Edit tool. Which benefit of subagents is that?",
      options: [
        "Context isolation",
        "Parallelization",
        "Specialized instructions",
        "Tool restrictions",
      ],
      answer: 3,
      why: "The docs name four benefits: context isolation, parallelization, specialized instructions and tool restrictions. Limiting the subagent to tools that only read is a tool restriction, since it limits what the subagent can do.",
      teaches: heading("Principle", "Why a second agent"),
    },
    {
      id: "sdk8-c-brief-part",
      stem: "A parent briefs a subagent: find why refunds failed for order 4412, in the payments logs from 02:00 to 03:00, read only, changing nothing. Which part of a good brief is still missing?",
      options: [
        "The objective",
        "An output format",
        "Guidance on sources",
        "Task boundaries",
      ],
      answer: 1,
      why: "A subagent needs an objective, an output format, guidance on the tools and sources to use, and clear task boundaries. This brief has the objective, the source, and the boundaries, but never says what shape the answer should take.",
      teaches: heading("Rules", "A brief that works"),
    },
    {
      id: "sdk8-c-eight-sources",
      stem: "A research assistant must search eight independent sources for one fact. It starts one read-only subagent for each. Which result follows?",
      options: [
        "Eight searches take about as long as the slowest",
        "Eight searches take eight times as long",
        "Every subagent's full history returns to the parent",
        "The parent's context fills with all eight searches",
      ],
      answer: 0,
      why: "Subagents run in parallel, so independent searches take the time of the slowest. Each searches in its own context, and only a short final message comes back, so the parent's context stays small. The price is more tokens.",
      teaches: heading("Cases", "Six services at once"),
    },
  ],
};

export default deck;
