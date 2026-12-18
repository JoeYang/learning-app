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
 * Part 3 of the Agent SDK course: tools, the agent-computer interface. Principle: the model
 * knows a tool only through its name, description, fields and results, so a confusing tool makes
 * a confusing job. Rules: the built-in kinds, agentic search against an index, names and
 * descriptions, errors the model can act on, results that fit the window, few tools with clear
 * boundaries. Cases: a log tool that returns everything, an error that says only "failed", and
 * two tools with one job. Every fact is in `agent-sdk/sources-02-04.md`.
 */

const SOURCE_BEA = `<span class="small">Building effective agents, Anthropic, 2024</span>`;
const SOURCE_WTA = `<span class="small">Writing effective tools for AI agents, Anthropic</span>`;

const deck: DeckSource = {
  id: "agent-sdk-03-tools",
  version: 2,
  title: "Tools: the agent-computer interface",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Part 3 of 10. The model knows a tool only by its name, description and results, so a confusing tool makes a confusing job. Facts as of December 2026.",
      "Welcome to part three of ten, on the ideas behind the Claude Agent SDK. The model acts on the world through tools, so this part is about what a tool looks like from the model's side. First the principle, then six rules, then three cases drawn from the on-call assistant. Five questions close the part.",
    ),

    principle(
      "The model reads an interface",
      `<p>The docs define a tool by four parts: name, description, input schema, handler. Our reading of what Claude works from:</p>` +
        steps([
          "the <b>name</b>, which it uses to call the tool",
          "the <b>description</b>: “Claude reads this to decide when to call it”",
          "a <b>description</b> of each input field",
          "the <b>result</b> the handler returns",
        ]) +
        `<span class="small">Agent SDK docs: custom tools</span>`,
      "Part two gave the model its loop. This part is about what it acts through: tools. When you write a tool, you write a handler, the function that runs when the model calls it. But the docs define a tool by four parts: name, description, input schema, and handler. Our reading is that Claude works from four things. The name, which it uses to call the tool. The description, which it reads to decide when to call it. A description of each input field. And the result that comes back. The handler's code is not among them.",
    ),
    principle(
      "Design for the model's eyes",
      `<p>${hl("Our principle: if a tool would confuse a person reading it, it will confuse the model.")}</p>` +
        `<p>Anthropic: “invest just as much effort in creating good agent-computer interfaces (ACI)” as in human ones.</p>` +
        `<p>On its SWE-bench agent, it “spent more time optimizing our tools than the overall prompt”.</p>${SOURCE_BEA}`,
      "So here is the principle, in our words. If a tool would confuse a person reading it, it will confuse the model. Anthropic's essay on building effective agents says the same thing from the other side. A rule of thumb: think about how much effort goes into human computer interfaces, and invest just as much in creating good agent computer interfaces. Its authors report that, while building their agent for SWE-bench, they spent more time optimizing the tools than the overall prompt. The tool is where the model meets your system, so it gets design attention.",
    ),

    rule(
      "Built-in tools, by kind",
      table(
        1,
        "The SDK's built-in tools, by kind.",
        ["Kind", "Tools"],
        [
          ["Files", "Read, Edit, Write"],
          ["Search", "Glob, Grep"],
          ["Shell", "Bash"],
          ["Web", "WebSearch, WebFetch"],
          ["Discovery", "ToolSearch"],
          [
            "Orchestration",
            "Agent, Skill, AskUserQuestion, TaskCreate, TaskUpdate",
          ],
        ],
      ) +
        `<p>Orchestration tools steer the agent itself. A shell and files are general: Anthropic's design principle is to “give your agents a computer”.</p>`,
      "The SDK ships with the same tools that power Claude Code, in kinds. File tools read, edit and write. Search tools find files by pattern and search their content. Bash runs shell commands, scripts and git. Web tools search and fetch. Tool search loads tools on demand; part four covers it. And the orchestration kind steers the agent itself: it spawns subagents, invokes skills, asks the user, and tracks tasks. On some models the task tools are opt in. Behind it all is a design principle: give your agents a computer, with a shell and files as general tools.",
    ),
    rule(
      "Search by looking, or by index",
      `<p><b>Agentic search</b>: the agent loads what it needs with <code>grep</code>, <code>tail</code> and the like.</p>` +
        `<p><b>Semantic search</b>, an index of vectors, is “usually faster than agentic search, but less accurate, more difficult to maintain, and less transparent”.</p>` +
        `<p>Anthropic suggests “starting with agentic search, and only adding semantic search if you need faster results or more variations”.</p><span class="small">Building agents with the Claude Agent SDK</span>`,
      "How should an agent find things in a big pile of data? Anthropic's blog post compares two ways. In agentic search, the agent decides what to load, using tools like grep and tail on the file system. In semantic search, you chunk the context, embed the chunks as vectors, and query them. The post says semantic search is usually faster, but less accurate, more difficult to maintain, and less transparent. Its suggestion: start with agentic search, and add semantic search only if you need faster results or more variations. The folder structure itself becomes a form of context engineering.",
    ),
    rule(
      "Names and descriptions",
      `<p>Describe a tool as you would “to a new hire on your team”, and make the implicit explicit.</p>` +
        `<p>Name inputs without ambiguity: not <code>user</code>, but <code>user_id</code>.</p>` +
        `<p>Make mistakes hard. Relative file paths tripped the model once it left the root directory. Requiring absolute paths, “the model used this method flawlessly”.</p>` +
        `<span class="small">Anthropic: tools post; Building effective agents</span>`,
      "Names and descriptions are what the model reads, so write them for a newcomer. Anthropic suggests describing a tool as you would to a new hire on your team, making implicit context explicit: query formats, terms, how resources relate. Name input parameters so they cannot be misread: not user, but user id. And design so that mistakes are hard to make. Their SWE-bench agent made mistakes with relative file paths once it had moved out of the root directory. They changed the tool to always require absolute paths, and found the model used that method flawlessly.",
    ),
    rule(
      "Errors the model can act on",
      `<p>A handler error does not stop the loop. The model reads the message and “can retry, try a different tool, or explain the failure”.</p>` +
        `<p>So say what failed and what to try, not “opaque error codes or tracebacks”.</p>` +
        `<p>In the SDK: return <code>isError: true</code> with a message you compose.</p><span class="small">Agent SDK docs: custom tools; Anthropic, tools post</span>`,
      "What does the model do when a tool fails? In the SDK, a handler error does not stop the loop. The error goes back as a result, and the model can retry, try a different tool, or explain the failure. Whether it does any of those well depends on the message. A raw exception string often lacks context. The docs suggest catching the error yourself, and returning is error true with a message you write, saying which request failed or what to try instead. Anthropic's advice is the same: specific, actionable improvements, rather than opaque error codes or tracebacks.",
    ),
    rule(
      "Results that fit the window",
      `<p>Results join the conversation: “Large tool outputs consume significant context.”</p>` +
        `<p>For a result that could be big, use “pagination, range selection, filtering, and/or truncation with sensible default parameter values”.</p>` +
        `<p>And return “only high signal information”: names beat cryptic IDs.</p><span class="small">Agent SDK docs: the agent loop; Anthropic, tools post</span>`,
      "A tool result goes straight into the context window, and stays there. The agent loop docs warn that large tool outputs consume significant context: reading a big file, or running a command with verbose output, can use thousands of tokens in a single turn. Anthropic's advice for any result that could be large is some combination of pagination, range selection, filtering, and truncation, with sensible default values. If you truncate, the post says to steer agents with helpful instructions. And return only high signal information: natural language names are easier for the model than cryptic identifiers.",
    ),
    rule(
      "Few tools, clear boundaries",
      `<p><b>Few</b>: “More tools don’t always lead to better outcomes.”</p>` +
        `<p><b>Distinct</b>: “Make sure each tool you build has a clear, distinct purpose.”</p>` +
        `<p><b>Grouped</b>: namespacing means “grouping related tools under common prefixes”, such as <code>asana_search</code> and <code>jira_search</code>.</p>` +
        `<p class="small">Every tool definition takes context space (Agent SDK docs).</p>${SOURCE_WTA}`,
      "The last rule is about how many tools, and how they relate. Anthropic's tools post says more tools don't always lead to better outcomes, and that too many, or overlapping, tools can distract an agent from efficient strategies. So give each tool a clear, distinct purpose. When tools do overlap in function, or have a vague purpose, the agent can get confused about which to use. Namespacing helps: group related tools under common prefixes, by service or by resource. And remember the agent loop docs: every tool definition takes up context space.",
    ),

    example(
      "A log tool that returns everything",
      env(
        "example",
        "Suppose the assistant's <code>get_logs</code> tool returns the last 50,000 lines of the gateway's log. Every call fills the window.",
        { number: 1 },
      ) +
        `<p>Anthropic's fix for this shape: a <code>search_logs</code> tool “which only returns relevant log lines and some surrounding context”.</p>` +
        `<p>Our addition: a time range, and a default limit that says when it cut the result.</p>`,
      "The cases come from the on-call assistant. Case one. Suppose its get logs tool returns the last fifty thousand lines of the gateway's log. Every call fills the context window, and the model has to read the lot to find one error. Anthropic gives almost this exact example: instead of a read logs tool, consider a search logs tool, which only returns relevant log lines and some surrounding context. Our addition is a time range and a default limit. When the tool cuts a result short, it should say so, so the model knows to narrow the search.",
    ),
    example(
      "An error that says only failed",
      env(
        "example",
        "Suppose the latency tool's handler catches a time range that ends before it starts, and returns one word: <code>failed</code>.",
        { number: 2 },
      ) +
        `<p>Our reading: it may not know what to change, and may repeat the call.</p>` +
        `<p>With an error it can act on: <code>Start is after end. Use ISO times, like 2026-12-10T03:00Z.</code></p>`,
      "Case two. Suppose the assistant's latency tool is given a time range that ends before it starts. The handler catches the problem and returns one word: failed. In our reading, the model may not know whether to change the range, the service name, or give up, and might repeat the same call. Now compose the message yourself. Say that the start is after the end, and show a correctly formatted time. The docs say to add context the raw exception lacks, such as which request failed or what to try instead. The model's next call can then be right.",
    ),
    example(
      "Two tools, one job",
      env(
        "example",
        "Suppose the assistant has <code>get_logs</code> and <code>fetch_logs</code>, both described as <code>Get logs</code>. One reads the gateway's logs, the other the database's.",
        { number: 3 },
      ) +
        `<p>The model picks between them by guess. Name them by service, such as <code>gateway_search_logs</code> and <code>db_search_logs</code>, and say in each what it is for.</p>`,
      "Case three. Suppose the assistant has a get logs tool and a fetch logs tool, and both are described as get logs. One reads the gateway's logs, the other the database's. To the model, the names overlap and the descriptions say the same, so it picks between them by guess. Anthropic's tools post says agents get confused when tools overlap in function or have a vague purpose. The fix has two parts: names that separate the tools, for example by service, and a description of what each one is for, and where its boundary lies.",
    ),

    questionSlide({
      id: "sdk3-confusing-tool",
      heading: "Hard to follow, but fine",
      stem: "A teammate says a new tool's description is hard to follow, but the model will cope. What does the principle say?",
      options: [
        "The model is cleverer than a person, so it will cope",
        "Descriptions matter less than the tool's code",
        "A person's confusion is a warning for the model too",
        "Only the input names matter; descriptions are ignored",
      ],
      answer: 2,
      why: "The principle: if a tool would confuse a person reading it, it will confuse the model. The model decides from the name, description and fields, so an unclear description makes an unclear job.",
      say: "A teammate says a new tool's description is hard to follow, but the model will cope. What does the principle say? Tap the answer you think is right.",
      teaches: heading("Principle", "Design for the model's eyes"),
    }),
    questionSlide({
      id: "sdk3-index-first",
      heading: "An index first?",
      stem: "The assistant must find one error in a large folder of gateway logs. A teammate wants to build an embeddings index first. What does the blog advise?",
      options: [
        "Try grep and tail first; add an index only if needed",
        "Build the index first, since semantic search is more accurate",
        "Build the index first, since it is easier to maintain",
        "Build the index first, since it is more transparent",
      ],
      answer: 0,
      why: "The blog calls semantic search faster but less accurate, harder to maintain and less transparent, and suggests starting with agentic search. Add semantic search only if you need faster results or more variations.",
      say: "The assistant must find one error in a large folder of gateway logs. A teammate wants to build an embeddings index first. What does the blog advise? Tap the answer you think is right.",
      teaches: heading("Rules", "Search by looking, or by index"),
    }),
    questionSlide({
      id: "sdk3-fifty-thousand",
      heading: "50,000 lines",
      stem: "A get_logs tool returns 50,000 lines per call, and the context fills up. Which redesign fits?",
      options: [
        "Keep the tool, and tell the model in the prompt to skim it",
        "A larger context window, so all the lines fit",
        "Return the same lines as JSON instead of plain text",
        "A search tool: matching lines, plus some context",
      ],
      answer: 3,
      why: "Anthropic's example is a search tool that returns only the relevant lines and some surrounding context, instead of a tool that returns everything. The other options keep sending the model lines it does not need.",
      say: "A get logs tool returns fifty thousand lines per call, and the context fills up. Which redesign fits? Tap the answer you think is right.",
      teaches: heading("Cases", "A log tool that returns everything"),
    }),
    questionSlide({
      id: "sdk3-which-error",
      heading: "Which error helps?",
      stem: "The latency tool gets a bad time range. Which error message lets the model fix its next call?",
      options: [
        "Something went wrong with the request, so please try the call again later",
        "Start is after end. Use ISO times, for example 2026-12-10T03:00Z",
        "Request failed with error code E-4012; see the server error log for details",
        "Failed: an unexpected error occurred while this tool was handling the call",
      ],
      answer: 1,
      why: "A message that says what failed and what to try instead gives the model something to act on. The others say only that it failed, or point elsewhere without saying what to change.",
      say: "The latency tool gets a bad time range. Which error message lets the model fix its next call? Tap the answer you think is right.",
      teaches: heading("Cases", "An error that says only failed"),
    }),
    questionSlide({
      id: "sdk3-overlap",
      heading: "Two tools, one job",
      stem: "Two tools are both described as Get logs. One reads gateway logs, the other database logs, and the model picks by guess. What fixes it?",
      options: [
        "Add a third tool that decides which of the two to call",
        "Keep both as they are, and raise the turn cap",
        "Name them by service, and say in each what it is for",
        "Rename them tool_a and tool_b so they look different",
      ],
      answer: 2,
      why: "Overlapping tools with vague purposes confuse the model. Distinct names, grouped by service, and descriptions that say what each is for give each tool a clear boundary. A third tool adds one more to choose from.",
      say: "Two tools are both described as Get logs. One reads gateway logs, the other database logs, and the model picks by guess. What fixes it? Tap the answer you think is right.",
      teaches: heading("Cases", "Two tools, one job"),
    }),
  ],
  check: [
    {
      id: "sdk3-c-input-name",
      stem: "A refund tool for a support bot has one input called id. A refund is always for an order, but the model sometimes sends a customer id. Which change follows the rule on names?",
      options: [
        "Keep id, and let the tool guess its kind",
        "Rename the input to order_id",
        "Keep id, and add a longer system prompt",
      ],
      answer: 1,
      why: "Name inputs without ambiguity: not user, but user_id. A bare id leaves the model to guess which id is meant, so make the implicit explicit in the name itself, as you would explain it to a new hire.",
      teaches: heading("Rules", "Names and descriptions"),
    },
    {
      id: "sdk3-c-handler-error",
      stem: "A code-review agent's read_file tool fails because the path does not exist, and the handler reports it as an error. What happens to the run?",
      options: [
        "The loop stops, and the run fails",
        "The SDK retries the call until it works",
        "The error is hidden, and the model never sees it",
        "The model reads it, and may retry or switch tools",
      ],
      answer: 3,
      why: "A handler error does not stop the loop. The model reads the message and can retry, try a different tool, or explain the failure. That is why the message should say what failed and what to try.",
      teaches: heading("Rules", "Errors the model can act on"),
    },
    {
      id: "sdk3-c-high-signal",
      stem: "A customer-lookup tool for a support bot returns plan_uuid and agent_uuid fields, which mean nothing to the model. Which change follows the rule on results?",
      options: [
        "Return the plan name and agent name instead",
        "Return every field of the database row",
        "Return the same fields as longer JSON",
      ],
      answer: 0,
      why: "Results join the conversation, so return only high-signal information. Names beat cryptic identifiers: a plan name tells the model something, and a uuid tells it nothing.",
      teaches: heading("Rules", "Results that fit the window"),
    },
  ],
};

export default deck;
