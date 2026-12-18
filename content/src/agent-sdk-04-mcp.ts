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
 * Part 4 of the Agent SDK course: custom tools and MCP. Principle: new abilities plug in through
 * one standard interface, and the agent sees only what its task needs. Rules: MCP servers and
 * their transports, tool names, custom tools as an in-process server, seen is not allowed, tool
 * search, and a server that fails quietly. Cases: a metrics server, the deploy history as an
 * in-process tool, and an agent with 80 tools. Every fact is in `agent-sdk/sources-02-04.md`.
 */

const SOURCE_MCP = `<span class="small">Agent SDK docs: MCP</span>`;
const SOURCE_TLS = `<span class="small">Agent SDK docs: tool search</span>`;

const deck: DeckSource = {
  id: "agent-sdk-04-mcp",
  version: 2,
  title: "Custom tools and MCP",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Part 4 of 10. New abilities plug in through one standard interface, and the agent should see only what its task needs. Facts as of December 2026.",
      "Welcome to part four of ten, on the ideas behind the Claude Agent SDK. Part three was about what a good tool looks like. This part is about how tools get to the agent: through MCP, through tools you write yourself, and through the choice of what the agent sees. First the principle, then six rules, then three cases. Five questions close the part.",
    ),

    principle(
      "One interface for new abilities",
      `<p>MCP is “an open standard for connecting AI agents to external tools and data sources”.</p>` +
        `<p>With it, an agent can connect to other services “without writing custom tool implementations”.</p>` +
        `<p>A server can “run as local processes, connect over HTTP, or execute directly within your SDK application”: even your own tools plug in this way.</p>${SOURCE_MCP}`,
      "Here is the first half of the principle: new abilities plug in through one standard interface. The Model Context Protocol, or MCP, is, in the docs, an open standard for connecting AI agents to external tools and data sources. With it, your agent can query databases or call services like Slack and GitHub. A server can run as a local process, connect over HTTP, or execute directly inside your application. That last form is how you plug in tools you wrote yourself. In our words: one interface, so a new ability is configuration, not a new integration.",
    ),
    principle(
      "The agent sees only what it needs",
      `<p>${hl("Our principle: plug in freely, but show the agent only what its task needs.")}</p>` +
        `<p><b>Context</b>: “50 tools can use 10-20K tokens”.</p>` +
        `<p><b>Accuracy</b>: “Tool selection accuracy degrades with more than 30-50 tools loaded at once.”</p>` +
        `<p><b>Permission</b>: MCP tools “require explicit permission before Claude can use them”.</p>${SOURCE_TLS}`,
      "And here is the second half, in our words. Plug in freely, but show the agent only what its task needs. The docs give the reasons. Tool definitions take up context: fifty tools can use ten to twenty thousand tokens, leaving less room for actual work. They also hurt accuracy: the tool search page says tool selection accuracy degrades with more than thirty to fifty tools loaded at once. And MCP tools require explicit permission before Claude can use them. Each rule in this part is a way to keep the set of tools small, relevant, and approved.",
    ),

    rule(
      "Servers and transports",
      table(
        1,
        "Which transport fits.",
        ["Transport", "Use when"],
        [
          ["stdio", "the docs give a command to run"],
          ["HTTP or SSE", "the docs give a URL"],
          ["SDK server", "you build the tools in code"],
        ],
      ) +
        `<p>stdio servers are local processes. HTTP or SSE suit “cloud-hosted MCP servers and remote APIs”.</p>${SOURCE_MCP}`,
      "An MCP server reaches your agent over one of three transports, and the docs give a simple way to choose. If the server's documentation gives you a command to run, use stdio: a local process that talks over standard input and output. If it gives you a URL, use HTTP or SSE, which suit cloud hosted servers and remote APIs. And if you are building your own tools in code, use an SDK server, which lives inside your application. Whichever you pick, the tools arrive the same way, and are named the same way.",
    ),
    rule(
      "Tool names",
      `<p>MCP tools are named:</p>` +
        `<p><code>mcp__&lt;server&gt;__&lt;tool&gt;</code></p>` +
        `<p>The server part is the key in <code>mcpServers</code>. Key <code>github</code> gives <code>mcp__github__list_issues</code>.</p>` +
        `<p>A dot or a space in the key becomes an underscore: <code>my.server</code> gives <code>mcp__my_server__list_issues</code>.</p>`,
      "Every MCP tool has a full name, and the permission rules use it. The pattern is mcp, then two underscores, then the server name, then two underscores, then the tool name. The server name is the key you registered the server under, in the mcpServers option. So a server registered as github, with a tool called list issues, gives mcp underscore underscore github underscore underscore list issues. One detail: characters in the key such as a dot or a space are replaced by an underscore. A server keyed my dot server becomes my underscore server in the full name.",
    ),
    rule(
      "Custom tools, in process",
      steps([
        "Define each tool: name, description, input schema, handler",
        "Wrap the tools in a server",
        "Pass the server in <code>mcpServers</code>, and allow tools by full name",
      ]) +
        `<p>No second process: the server “runs in-process inside your application, not as a separate process”.</p>${SOURCE_MCP}`,
      "Your own tools use the same interface. A custom tool has four parts: a name, a description, an input schema, and a handler. You define the tools, wrap them in a server with the SDK's create server helper, and pass the server in the mcpServers option, exactly as you would an external one. The docs say the server runs in process, inside your application, not as a separate process. So there is nothing extra to deploy. The agent reaches your tool with the same full name pattern, and the same allow rules apply.",
    ),
    rule(
      "Seen is not allowed",
      `<p>Two layers. <b>Availability</b>: is the tool in Claude's context? <b>Permission</b>: is the call approved?</p>` +
        code(
          `options: {
  mcpServers: { metrics: metricsServer },
  allowedTools: [
    "mcp__metrics__query_range",
  ],
}`,
        ) +
        `<p>“Without permission, Claude will see that tools are available but won't be able to call them.”</p>${SOURCE_MCP}`,
      "Keep two layers apart: availability, whether the tool is in the agent's context, and permission, whether a call is approved. For MCP tools, the docs say they require explicit permission, and without it Claude will see that tools are available but won't be able to call them. One way to give permission is to list full tool names in the allowed tools option. The docs prefer that to permission modes: a wildcard grants exactly the server you want and nothing more. List only the tools the task needs. Part five covers permissions in full.",
    ),
    rule(
      "Tool search",
      `<p>With many tools, definitions are withheld. The agent “receives a summary of available tools and searches for relevant ones”.</p>` +
        `<p>Up to five load by default. Each search adds “one extra round-trip”.</p>` +
        `<p>On by default on most setups. With under about 10 tools whose definitions fit comfortably in the context window, loading everything is “typically faster”.</p>${SOURCE_TLS}`,
      "When there are many tools, loading every definition each turn wastes context. Tool search is the answer, and on most setups it is on by default. The definitions are withheld, the agent receives a summary of the available tools, and it searches for relevant ones when the task needs a capability that is not loaded. Up to five load by default. The price is one extra round trip per search. So with fewer than about ten tools, whose definitions fit comfortably in the context window, loading everything up front is typically faster.",
    ),
    rule(
      "A server can fail quietly",
      `<p>A server that fails to connect does not stop the run: “the agent run continues without that server's tools”. Claude can even “fall back to built-in tools”.</p>` +
        `<p>Read each server's status in the <b>init message</b>. <code>failed</code> or <code>needs-auth</code> means unusable for now. A failed HTTP or SSE server may reconnect by itself. <code>pending</code> alone is not a failure.</p>${SOURCE_MCP}`,
      "An MCP server can fail without anyone noticing. If a server cannot connect, nothing throws. The docs say the agent run continues without that server's tools, and that Claude can fall back to built in tools, so the run may carry on, worse off. The init message at the start of the run lists each server's status. Failed or needs auth means unusable for now: a failed HTTP or SSE server can still reconnect, because Claude Code keeps retrying in the background. Pending alone is not a failure. Make your code read the statuses.",
    ),

    example(
      "A metrics server",
      env(
        "example",
        "Suppose the team's metrics system has an MCP server at a URL. The assistant connects over HTTP, under the key <code>metrics</code>.",
        { number: 1 },
      ) +
        steps([
          "Allow one read tool by full name: <code>mcp__metrics__query_range</code>",
          "Not a wildcard: it would approve every tool on the server",
          "Read the init message: is the server <code>connected</code>?",
        ]),
      "Case one, from the on-call assistant. Suppose the team's metrics system has an MCP server at a URL. A URL means HTTP, so the assistant connects that way, under the key metrics. Then the allow list. The task needs one read tool, so we allow it by full name, rather than with a wildcard, which would approve every tool the server has. And because a server can fail quietly, the assistant's code reads the init message, to check that metrics shows as connected. In our design, a missing metrics server at three in the morning should be loud.",
    ),
    example(
      "The deploy history, in process",
      env(
        "example",
        "Suppose the deploy history lives in an internal service that no MCP server fronts. The team writes one tool, <code>recent_deploys</code>, inside the app.",
        { number: 2 },
      ) +
        `<p>The handler calls the service. Wrapped in a server named <code>deploys</code>, the tool becomes <code>mcp__deploys__recent_deploys</code>.</p>` +
        `<p>There is no separate process to run.</p>`,
      "Case two. Suppose the deploy history lives in an internal service that has no MCP server in front of it. The team does not need one. They write a single tool, recent deploys, inside the assistant's own application. The handler calls the service and returns the last few deploys. They wrap the tool in an in process server named deploys. To the agent, it is mcp underscore underscore deploys underscore underscore recent deploys, and the allow list works as for any other tool. The docs are clear that nothing extra runs: the server lives inside the application.",
    ),
    example(
      "An agent with 80 tools",
      env(
        "example",
        "Suppose the assistant is connected to 80 tools: pager, metrics, tickets, chat. Loaded at once, they fill the window and make choosing harder.",
        { number: 3 },
      ) +
        `<p>With tool search on, as it is by default on most setups, the search matches names and descriptions. <code>search_slack_messages</code> surfaces for a wider range of requests than <code>query_slack</code>.</p>`,
      "Case three. Suppose the assistant ends up connected to eighty tools, across the pager, metrics, tickets, and chat. Loaded all at once, their definitions fill the context window, and choosing the right tool gets harder. Tool search is on by default on most setups, so the agent searches instead. And now part three pays off: the search matches queries against tool names and descriptions. The docs give an example. A name like search slack messages surfaces for a wider range of requests than query slack, and specific keywords in a description match more queries than generic ones.",
    ),

    questionSlide({
      id: "sdk4-too-many-loaded",
      heading: "Sixty tools loaded",
      stem: "An agent has 60 tool definitions loaded at once, and keeps choosing the wrong tool. Which point of the principle explains this?",
      options: [
        "MCP tools are always slower to call than built-in tools",
        "Accuracy falls as more tools are loaded at once",
        "Tool results are dropped from context after one turn",
        "Descriptions are ignored once a server has over 50 tools",
      ],
      answer: 1,
      why: "The docs say tool selection accuracy degrades with more than 30 to 50 tools loaded at once, and that definitions also use context. Showing the agent only what its task needs addresses both.",
      say: "An agent has sixty tool definitions loaded at once, and keeps choosing the wrong tool. Which point of the principle explains this? Tap the answer you think is right.",
      teaches: heading("Principle", "The agent sees only what it needs"),
    }),
    questionSlide({
      id: "sdk4-full-name",
      heading: "A key with a dot",
      stem: "A server is registered under the key db.v2, and it offers a tool named query. What is the tool's full name?",
      options: [
        "mcp__db.v2__query",
        "db_v2__query",
        "mcp__db_v2__query",
        "mcp_db_v2_query",
      ],
      answer: 2,
      why: "The full name is mcp, two underscores, the server name, two underscores, the tool name. A dot or a space in the key becomes an underscore, so db.v2 becomes db_v2.",
      say: "A server is registered under the key d b dot v two, and it offers a tool named query. What is the tool's full name? Tap the answer you think is right.",
      teaches: heading("Rules", "Tool names"),
    }),
    questionSlide({
      id: "sdk4-five-tools",
      heading: "Five tools, one allowed",
      stem: "The assistant's allow list names one tool of a server that offers five. What happens when the model wants one of the other four?",
      options: [
        "Claude may call them, but every call is logged for review",
        "They run without asking, because the server itself is allowed",
        "The run stops at startup with an error about unlisted tools",
        "Claude sees them, but cannot call them without permission",
      ],
      answer: 3,
      why: "Seen and allowed are two layers. Without permission, Claude will see that tools are available but won't be able to call them. Listing full tool names approves exactly those tools.",
      say: "The assistant's allow list names one tool of a server that offers five. What happens when the model wants one of the other four? Tap the answer you think is right.",
      teaches: heading("Rules", "Seen is not allowed"),
    }),
    questionSlide({
      id: "sdk4-find-slack",
      heading: "Hard to find",
      stem: "With tool search on, a Slack tool named query_slack and described only as Query Slack is rarely found. Which change helps most?",
      options: [
        "Rename it search_slack_messages, with a specific description",
        "Move it to the end of the list of tools, where it is seen last",
        "Give it a shorter name, so that it matches more of the queries",
        "Mark it read only, so that the model prefers to use it first",
      ],
      answer: 0,
      why: "Tool search matches queries against tool names and descriptions. A specific name and specific keywords in the description match a wider range of requests than a short, generic one.",
      say: "With tool search on, a Slack tool named query slack and described only as Query Slack is rarely found. Which change helps most? Tap the answer you think is right.",
      teaches: heading("Cases", "An agent with 80 tools"),
    }),
    questionSlide({
      id: "sdk4-quiet-failure",
      heading: "The server is down",
      stem: "The metrics server cannot connect at 3 a.m. What does the run do?",
      options: [
        "It stops at once and throws an error that names the server that is down",
        "It goes on without that server's tools; check the init status",
        "It pauses and waits for you to restart the server",
        "It moves to the same tools on a backup server, without being told",
      ],
      answer: 1,
      why: "A server that fails to connect does not throw. The run continues without its tools, and Claude may fall back to built-in tools. A failed HTTP or SSE server may reconnect by itself. The init message shows each server's status, so check it for failed or needs-auth.",
      say: "The metrics server cannot connect at three a.m. What does the run do? Tap the answer you think is right.",
      teaches: heading("Rules", "A server can fail quietly"),
    }),
  ],
  check: [
    {
      id: "sdk4-c-transport",
      stem: "A code-review agent needs a vendor's cloud-hosted MCP server. The vendor's docs give a URL to connect to. Which transport fits?",
      options: ["An SDK server", "stdio", "HTTP or SSE"],
      answer: 2,
      why: "Pick the transport by what the docs give you: a command to run means stdio, a URL means HTTP or SSE, and tools you build in code mean an SDK server. HTTP or SSE suits cloud-hosted MCP servers and remote APIs.",
      teaches: heading("Rules", "Servers and transports"),
    },
    {
      id: "sdk4-c-few-tools",
      stem: "A research assistant has 6 tools, and their definitions fit comfortably in the context window. Which setup is typically faster?",
      options: [
        "Load all six definitions up front",
        "Withhold them, and let it search",
        "Both take the same time",
      ],
      answer: 0,
      why: "Under about 10 tools that fit comfortably in the window, loading everything is typically faster. Each tool search adds one extra round-trip, so it pays off for large sets of tools, not for six small ones.",
      teaches: heading("Rules", "Tool search"),
    },
    {
      id: "sdk4-c-in-process",
      stem: "A data-pipeline team wants its agent to call one function in its own app. No MCP server fronts that function. They plan to run a second process just to host it. Is that needed?",
      options: [
        "Yes: an MCP server needs its own process",
        "Yes, but only over HTTP or SSE",
        "Yes, or it cannot be allowed by name",
        "No: an SDK server runs inside the app",
      ],
      answer: 3,
      why: "Custom tools are an in-process MCP server. Define the tool, wrap it in a server, and pass the server in mcpServers. It runs inside your application, not as a separate process, and you still allow it by its full name.",
      teaches: heading("Rules", "Custom tools, in process"),
    },
  ],
};

export default deck;
