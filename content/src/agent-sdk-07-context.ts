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
} from "./agent-sdk/common";

/**
 * Part 7 of the Agent SDK course: context engineering. Principle: context is a budget, so keep the
 * smallest set of high-signal tokens. Rules: what fills the window, the system prompt, what the
 * SDK loads (settingSources and what loads regardless), loading on demand, compaction, and where
 * a lasting rule lives. Cases: a rule from the first message, 2 MB of logs, assembling the
 * assistant's context. Every fact is in `agent-sdk/sources-05-07.md`.
 */

const SOURCE_CTX = `<span class="small">Effective context engineering for AI agents, Anthropic, 2025</span>`;
const SOURCE_LOOP = `<span class="small">Agent SDK, agent loop page</span>`;

const deck: DeckSource = {
  id: "agent-sdk-07-context",
  version: 2,
  title: "Context engineering",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Part 7 of 10. Context is a budget: the smallest set of high-signal tokens. What fills the window, what the SDK loads, and what compaction keeps. Facts as of December 2026.",
      "Welcome to part seven of ten. The agent's context window is finite, and everything it reads competes for room. This part covers the principle of context as a budget, what fills the window, the system prompt, the files and skills the SDK loads, and compaction. Then three cases from the on-call assistant. Five questions close the part.",
    ),

    principle(
      "Context is a budget",
      `<p>An agent in a loop makes more data every turn.</p>` +
        env(
          "warning",
          `“as the number of tokens in the context window increases, the model's ability to accurately recall information from that context decreases.”<br>${SOURCE_CTX}`,
          { title: "Context rot" },
        ) +
        `<p>“Context, therefore, must be treated as a finite resource with diminishing marginal returns.”</p>`,
      "Start with why context needs managing at all. An agent in a loop generates more and more data that could matter for the next turn. Meanwhile, Anthropic's engineering post on context engineering reports that as the number of tokens in the window increases, the model's ability to accurately recall information from it decreases. They call it context rot. Their conclusion is that context must be treated as a finite resource with diminishing marginal returns. And a bigger window does not repeal that: the post expects windows of every size to face context pollution and relevance concerns.",
    ),
    principle(
      "The smallest high-signal set",
      `<p>Good context engineering means finding ${hl("“the smallest possible set of high-signal tokens that maximize the likelihood of some desired outcome”")}.</p>` +
        `<p>For a system prompt: “minimal does not necessarily mean short”.</p>` +
        `<p class="small">Our reading: every token has to earn its place, and its moment to arrive. ${SOURCE_CTX}</p>`,
      "The post turns that into one guiding principle: good context engineering means finding the smallest possible set of high-signal tokens that maximize the likelihood of some desired outcome. Note what it does not say. Minimal does not necessarily mean short: the agent still needs enough information up front to behave as you want. So the question for every token is whether it earns its place, and when it should arrive. The rules that follow cover what fills the window, what the SDK loads for you, and how to bring in the rest only when it is needed.",
    ),

    rule(
      "What fills the window",
      table(
        1,
        "Five sources, and when each arrives.",
        ["Source", "Arrives"],
        [
          ["System prompt", "every request, a small cost"],
          ["CLAUDE.md files", "session start, in every request"],
          ["Core tool definitions", "every request"],
          ["Skill descriptions", "session start; the body when invoked"],
          ["History and tool output", "grows each turn"],
        ],
      ) + `<p class="small">${SOURCE_LOOP}</p>`,
      "What fills the window? The SDK docs list five sources. The system prompt is on every request, a small fixed cost. CLAUDE dot M D files load at session start and sit in every request. The core built in tool definitions, like Bash, Read and Edit, are in every request. Skill descriptions load at start, but a skill's full content loads only when it is invoked. And the conversation history grows every turn, with prompts, responses, tool inputs and tool outputs. The docs single out large tool outputs: a big file can use thousands of tokens in one turn.",
    ),
    rule(
      "The system prompt",
      table(
        2,
        "Where the system prompt can start.",
        ["Start from", "You get"],
        [
          ["no systemPrompt", "a minimal prompt for tool calling"],
          ["claude_code preset", "Claude Code's prompt, with safety rules"],
          ["preset plus append", "the preset, with your text added"],
          ["a custom string", "only what you write"],
        ],
      ) +
        `<p>The minimal default “omits the rest of the claude_code preset's content, including its security and safety instructions”.</p>`,
      "The system prompt has three starting points. If you set none, the SDK sends a minimal prompt that covers tool calling and omits the rest of the Claude Code preset, including its security and safety instructions. That differs from the Claude Code command line in print mode, which uses the Claude Code prompt by default. The claude code preset gives you that prompt, and an append option adds your own text at the end, removing nothing. A custom string sends only what you write, and then you are responsible for replacing the tool guidance and safety instructions your agent still needs.",
    ),
    rule(
      "What the SDK loads",
      `<p><b>settingSources</b> omitted: user, project and local all load. An empty array loads none.</p>` +
        `<p><b>project</b>: CLAUDE.md, rules, skills, settings.json and hooks.</p>` +
        `<p>CLAUDE.md is injected into the conversation; the system prompt is untouched.</p>` +
        `<p><b>Read regardless</b>: managed policy settings, ~/.claude.json; auto memory, unless turned off; claude.ai MCP connectors, with a claude.ai login.</p>`,
      "Which files reach the context is controlled by setting sources. Omit the option, and the SDK loads user, project and local settings: CLAUDE dot M D files, rules, skills and hooks. Pass an empty array to load none. CLAUDE dot M D is injected into the conversation; the system prompt is left untouched. Some inputs are read regardless: managed policy settings, the global config file, auto memory unless you turn it off, and claude dot A I connectors with a claude dot A I login. The docs warn against relying on default options for multi-tenant isolation.",
    ),
    rule(
      "Load it when needed",
      `<p><b>Skills</b>: “Unlike CLAUDE.md (which loads every session), skills load on demand.”</p>` +
        `<p><b>Just in time</b>: keep “lightweight identifiers (file paths, stored queries, web links, etc.)” and load data with tools at runtime.</p>` +
        `<p>Claude Code mixes both: CLAUDE.md up front; glob and grep to retrieve files “just-in-time”.</p>`,
      "Our reading: the cheapest token is the one you never load, and skills are one way to do that. Unlike CLAUDE dot M D, which loads every session, skills load on demand: the agent receives their descriptions at startup and loads the full content when relevant. The context post describes the same idea for data. Instead of pre processing everything up front, the agent keeps lightweight identifiers, such as file paths, stored queries and web links, and loads data at runtime with tools. Claude Code mixes both: CLAUDE dot M D files up front, and glob and grep to fetch files just in time.",
    ),
    rule(
      "Compaction",
      `<p>Near the limit, the SDK “automatically compacts” the conversation: older history is summarized, recent exchanges are kept.</p>` +
        env(
          "warning",
          `“Compaction replaces older messages with a summary, so specific instructions from early in the conversation may not be preserved.”<br>${SOURCE_LOOP}`,
        ) +
        `<p>Steer it: summary instructions in CLAUDE.md, a PreCompact hook, or /compact on demand.</p>`,
      "When the conversation approaches the auto compact window, the SDK compacts it automatically: older history is summarized to free space, and your most recent exchanges and key decisions are kept. The catch is in the docs: compaction replaces older messages with a summary, so specific instructions from early in the conversation may not be preserved. You can steer it. Put a section in CLAUDE dot M D telling the compactor what to preserve, use a pre compact hook, for example to archive the transcript, or send slash compact to trigger it on demand.",
    ),
    rule(
      "Lasting rules live in CLAUDE.md",
      `<p>“Persistent rules belong in CLAUDE.md” “rather than in the initial prompt, because CLAUDE.md content is re-injected on every request”.</p>` +
        `<p><b>After compaction</b>: the system prompt still applies; project-root CLAUDE.md is “Reloaded from disk”.</p>` +
        `<p><b>At risk</b>: nested CLAUDE.md and path-scoped rules, until they load again. Move a must-keep rule to the project root.</p>`,
      "So where does a lasting rule live? The agent loop page is direct: persistent rules belong in CLAUDE dot M D, rather than in the initial prompt, because CLAUDE dot M D content is re-injected on every request. After compaction, the system prompt still applies, and the project root CLAUDE dot M D is reloaded from disk. Nested CLAUDE dot M D files and path scoped rules load on demand, and compaction can summarize them away, so the docs advise moving a rule that must persist to the project root file.",
    ),

    example(
      "A rule from the first message",
      env(
        "example",
        "Suppose the engineer's first message says never to restart the order gateway without asking. Hours later the history is compacted, and the rule was only in that message.",
        { number: 1 },
      ) +
        steps([
          "Lasting rule: put it in CLAUDE.md, re-injected on every request",
          "Must-always rule: make it an ask rule or a hook (Parts 5 and 6)",
        ]),
      "A case you can picture. Suppose the engineer's first message says never to restart the order gateway without asking. The incident runs for hours, the history is compacted, and the rule existed only in that first message. Compaction replaces older messages with a summary, so the rule may be gone. For a lasting rule, the fix is CLAUDE dot M D, which is re-injected on every request. And for a rule that must always hold, our guidance from parts five and six applies: make it an ask rule or a hook, because context is only context.",
    ),
    example(
      "Two megabytes of logs",
      `<p>Suppose the engineer pastes 2 MB of gateway logs into the prompt.</p>` +
        `<p><b>Pasted</b>: it joins the history, which “accumulates”, until compaction summarizes it away.</p>` +
        `<p><b>Searched</b>: a narrow query loads only its matches.</p>` +
        `<p class="small">Our caution: a search that matches everything costs as much as the paste.</p>`,
      "Now the logs. Suppose the engineer pastes two megabytes of gateway logs into the prompt. Everything in the context accumulates across turns, so the paste joins the history and stays there until compaction summarizes it away. Compare an agent that searches. The context post describes agents that write targeted queries and use commands like head and tail, to analyze large volumes of data without ever loading the full data into context. Our caution: a search is only cheap when it is narrow. A query that matches every line costs as much as the paste.",
    ),
    example(
      "Assembling the assistant's context",
      `<p>Suppose the team's choices for the on-call assistant:</p>` +
        steps([
          "The claude_code preset, plus append for the on-call rules",
          "settingSources: project, so the team's CLAUDE.md loads",
          "One skill for each runbook: descriptions only, until needed",
          "A PreCompact hook that archives the transcript",
        ]) +
        `<p class="small">Our design for the story, not the docs'.</p>`,
      "Here is how the on-call assistant's context could be assembled, as our own design for the story. Start from the Claude Code preset with append, which removes nothing, and add the on-call rules. Load the project's CLAUDE dot M D through setting sources, so the service map and the team's conventions are always there. Write one skill for each runbook, so only short descriptions cost context until a runbook is needed. And add a pre compact hook that archives the transcript. Each piece is there because it earns its place.",
    ),

    questionSlide({
      id: "sdk7-paste-everything",
      heading: "Paste it all, to be safe",
      stem: "A teammate wants every runbook, dashboard export and old incident pasted into the prompt, to be safe. What does the principle suggest?",
      options: [
        "Do it: more tokens always make the model recall better",
        "Keep only high-signal tokens; fetch the rest later",
        "Cut it to a single line: shorter is always better",
      ],
      answer: 1,
      why: "Recall falls as tokens increase (context rot), so aim for the smallest set of high-signal tokens. Minimal does not necessarily mean short, so give what the task needs, and bring in the rest when needed.",
      say: "A teammate wants every runbook, dashboard export and old incident pasted into the prompt, to be safe. What does the principle suggest? Tap the answer you think is right.",
      teaches: heading("Principle", "The smallest high-signal set"),
    }),
    questionSlide({
      id: "sdk7-no-system-prompt",
      heading: "No systemPrompt set",
      stem: "A teammate sets no systemPrompt, assuming the agent has Claude Code's safety instructions. Is the assumption right?",
      options: [
        "Yes: the SDK always uses the claude_code prompt",
        "Yes, as long as settingSources is empty",
        "No: the minimal default omits them",
        "No: with no systemPrompt the SDK sends nothing",
      ],
      answer: 2,
      why: "With no systemPrompt the SDK uses a minimal prompt that covers tool calling but omits the rest of the claude_code preset, including its security and safety instructions. Set the preset to get them.",
      say: "A teammate sets no system prompt, assuming the agent has Claude Code's safety instructions. Is the assumption right? Tap the answer you think is right.",
      teaches: heading("Rules", "The system prompt"),
    }),
    questionSlide({
      id: "sdk7-tenants",
      heading: "An empty array",
      stem: "A multi-tenant service sets settingSources to an empty array. Which input is still read by default?",
      options: [
        "Project CLAUDE.md files",
        "User skills in ~/.claude/skills",
        "Local settings.local.json",
        "Auto memory for the project",
      ],
      answer: 3,
      why: "An empty array disables user, project and local settings, but some inputs are read regardless: managed policy settings, ~/.claude.json, auto memory (unless turned off), and claude.ai MCP connectors (with a claude.ai login).",
      say: "A multi-tenant service sets setting sources to an empty array. Which input is still read by default? Tap the answer you think is right.",
      teaches: heading("Rules", "What the SDK loads"),
    }),
    questionSlide({
      id: "sdk7-first-message",
      heading: "The forgotten rule",
      stem: "A rule given in the first message is forgotten after compaction. Which placement does the SDK re-inject on every request?",
      options: [
        "CLAUDE.md, via settingSources",
        "The first message, sent once",
        "A tool result from an earlier call",
        "The summary that compaction writes",
      ],
      answer: 0,
      why: "Compaction replaces older messages with a summary, so early instructions may not be preserved. CLAUDE.md content is re-injected on every request, so a persistent rule belongs there.",
      say: "A rule given in the first message is forgotten after compaction. Which placement does the SDK re-inject on every request? Tap the answer you think is right.",
      teaches: heading("Cases", "A rule from the first message"),
    }),
    questionSlide({
      id: "sdk7-twenty-runbooks",
      heading: "Twenty runbooks",
      stem: "The team has twenty runbooks, and most incidents need only one. Which design keeps the starting context smallest?",
      options: [
        "Put all twenty in CLAUDE.md",
        "Put all twenty in the system prompt",
        "One skill for each runbook",
        "Paste the runbooks in the first message",
      ],
      answer: 2,
      why: "Skills load on demand: only short descriptions are in context at the start, and the full runbook loads when it is invoked. CLAUDE.md and the system prompt are in every request.",
      say: "The team has twenty runbooks, and most incidents need only one. Which design keeps the starting context smallest? Tap the answer you think is right.",
      teaches: heading("Rules", "Load it when needed"),
    }),
  ],
  check: [
    {
      id: "sdk7-c-rot",
      stem: "A research agent's answers about its early findings get vaguer as the session grows, though the window is not full. Which idea explains it?",
      options: [
        "Context rot: recall falls as tokens grow",
        "Old messages expire after a fixed number of turns",
        "The model reads only the newest message",
      ],
      answer: 0,
      why: "Context rot: as the number of tokens in the window increases, the model's ability to recall information from it decreases. Context is a finite resource with diminishing marginal returns, so vaguer recall of early findings is what to expect as a session grows.",
      teaches: heading("Principle", "Context is a budget"),
    },
    {
      id: "sdk7-c-nested",
      stem: "A team keeps rules in a project-root CLAUDE.md, in nested CLAUDE.md files, and in the system prompt. After compaction, which may be lost until it loads again?",
      options: [
        "The project-root CLAUDE.md",
        "A nested CLAUDE.md in a subfolder",
        "The system prompt",
      ],
      answer: 1,
      why: "After compaction the system prompt still applies, and the project-root CLAUDE.md is reloaded from disk. Nested CLAUDE.md files and path-scoped rules are at risk until they load again, so move a must-keep rule to the project root.",
      teaches: heading("Rules", "Lasting rules live in CLAUDE.md"),
    },
    {
      id: "sdk7-c-clause",
      stem: "A research assistant must find one clause in a 300-page contract, using the least context. Which approach fits?",
      options: [
        "Paste the contract into the prompt",
        "Put the contract in CLAUDE.md",
        "Search with a pattern that matches every page",
        "Search for the clause's keywords only",
      ],
      answer: 3,
      why: "A pasted document joins the history and stays until compaction. A narrow search loads only its matches. A search that matches every page costs as much as the paste, so the query has to be narrow.",
      teaches: heading("Cases", "Two megabytes of logs"),
    },
  ],
};

export default deck;
