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
 * Part 10 of the Agent SDK course: running an agent for real. Principle: an agent is a long-lived
 * process with a shell, so contain it and plan for failure. Rules: the four hosting patterns, what
 * a restart loses, boundaries and least privilege, credentials kept outside, cost as an estimate,
 * and when to hand the loop to Managed Agents. Cases: deploying for the team, a token inside the
 * sandbox, and charging from the estimate. Every fact is in `agent-sdk/sources-08-10.md`.
 */

const SOURCE_HST = `<span class="small">Agent SDK docs, Hosting the Agent SDK</span>`;
const SOURCE_SEC = `<span class="small">Agent SDK docs, Securely deploying AI agents</span>`;
const SOURCE_CST = `<span class="small">Agent SDK docs, Track cost and usage</span>`;

/** The one snippet of the part: a container with no network, whose only way out is a proxy. */
const CONTAINER = code(`docker run \\
  --network none \\
  --read-only --cap-drop ALL \\
  -v /path/to/code:/workspace:ro \\
  -v /var/run/proxy.sock:/var/run/proxy.sock:ro \\
  agent-image`);

const deck: DeckSource = {
  id: "agent-sdk-10-production",
  version: 2,
  title: "Running an agent for real",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Part 10 of 10. Running an agent for real: it is a long-lived process with a shell, so contain it and plan for failure. Facts as of December 2026.",
      "Welcome to part ten, the last of ten. The on-call assistant can investigate, delegate and remember. Now the team wants to run it for real. This part covers what that takes: how to host it, what to do when the container goes away, how to keep it inside a boundary and its credentials outside, what it costs, and when to let Anthropic run the loop. Three cases follow. Five questions close the course.",
    ),

    principle(
      "A process, not an API call",
      env(
        "note",
        `“Hosting it is not like hosting a stateless API wrapper. Every running agent is a long-lived process tied to local state”<br>${SOURCE_HST}`,
      ) +
        `<p>The SDK spawns a <b>claude</b> subprocess that owns “a shell, a working directory, and session files on disk”.</p>` +
        `<p>So it can act on its machine, it keeps state there, and it runs for a long time.</p>`,
      "In part one we met three ways to build. This part is about running the one you chose, the Agent SDK, for real. The hosting guide opens with a warning. The SDK spawns and supervises a CLI subprocess that owns a shell, a working directory, and session files on disk. Hosting it is not like hosting a stateless API wrapper. Every running agent is a long lived process tied to local state. Three things follow: it can act on its machine, it keeps state on that machine, and it runs for a long time.",
    ),
    principle(
      "Contain it, and plan for failure",
      `<p>What an agent does can be “influenced by the content they process: files, webpages, or user input”. This is “sometimes called prompt injection”.</p>` +
        `<p>${hl("Our principle: contain the agent to what its job needs, and plan for it to fail.")}</p>` +
        env(
          "note",
          `“Not every deployment needs maximum security.”<br>${SOURCE_SEC}`,
        ),
      "An agent is a long lived process with a shell, so we contain it, and we plan for failure. Containment, because what an agent does can be influenced by the content it processes: files, webpages, user input. The docs say that is sometimes called prompt injection, and that defense in depth is still good practice. Failure, because its state sits on local disk and its sessions do not time out. But not every deployment needs maximum security. A developer on a laptop has different requirements from a company handling customer data. Match the controls to the threat.",
    ),

    rule(
      "Four ways to host",
      table(
        1,
        "The session patterns of the hosting guide.",
        ["Pattern", "The container"],
        [
          ["Ephemeral", "one task, then destroyed"],
          ["Long-running", "stays up, serves many sessions"],
          ["Hybrid", "spins down when idle, resumes from a store"],
          ["Multi-agent", "several agents in one container"],
        ],
      ) +
        `<p>They differ in “how long a container lives relative to the sessions it serves”.</p>` +
        SOURCE_HST,
      "The hosting guide gives four patterns, and they differ in how long a container lives relative to the sessions it serves. Ephemeral: create a container for each user task, and destroy it when the task completes. Long running: persistent containers, often hosting several SDK processes, for agents that act on their own or handle a high volume of messages. Hybrid: ephemeral containers that hydrate from a session store on startup and persist updates back, for sessions that sit idle between interactions. And the multi agent container, for agents that must collaborate closely.",
    ),
    rule(
      "Plan for failure",
      `<p>By default, three kinds of state live on the container's disk: session transcripts, CLAUDE.md memory files, and working-directory files.</p>` +
        `<p>“None of them survive a container restart, a scale-down, or a move to a different node.”</p>` +
        `<p>A session store mirrors transcripts only. A session “doesn't time out on its own”, so bound it with a turn limit.</p>` +
        SOURCE_HST,
      "Now the failure side. By default, three kinds of agent state live on the container's own disk: session transcripts, CLAUDE dot M D memory files, and working directory artifacts. None of them survive a container restart, a scale down, or a move to another node. A session store mirrors transcripts to durable storage, but only transcripts. The memory files and the artifacts need their own plan, such as a mounted volume. And a session does not time out on its own, so set a turn limit. The guide also warns of memory growth: cap session length, or recycle processes.",
    ),
    rule(
      "Boundaries and least privilege",
      `<p>For high-security deployments, put sensitive resources, like credentials, outside the boundary that contains the agent.</p>` +
        table(
          2,
          "Least privilege, as the security guide lists it.",
          ["Resource", "Restriction"],
          [
            ["Filesystem", "only needed folders, read-only"],
            ["Network", "specific endpoints, via a proxy"],
            ["Credentials", "injected by a proxy"],
            ["Capabilities", "drop Linux capabilities"],
          ],
        ) +
        `<p>Then layer them, for defense in depth.</p>`,
      "Security starts with a boundary, a line between components with different trust levels. For high security deployments, the guide says you can place sensitive resources, like credentials, outside the boundary that contains the agent. Then you apply least privilege. For the filesystem, mount only the directories the agent needs, and prefer read only. For the network, restrict it to specific endpoints, through a proxy. Inject credentials through a proxy, rather than exposing them. And in containers, drop Linux capabilities. For high security environments, layer these controls: container isolation, network restrictions, filesystem controls, and request validation at a proxy.",
    ),
    rule(
      "Credentials stay outside",
      CONTAINER +
        `<p>In the guide's example, the only way out is a socket to a proxy, outside the container.</p>` +
        `<p>The agent sends no credentials. The proxy adds them. “The agent never sees the actual credentials”.</p>` +
        SOURCE_SEC,
      "The security guide's recommended way to handle credentials is a proxy that runs outside the agent's security boundary. The agent sends requests without credentials. The proxy adds them, and forwards each request to its destination. The agent never sees the actual credentials, and the proxy can enforce an allowlist and log every request. The command shows a container from the guide: no network, a read only root, no capabilities, code mounted read only, and a socket to the proxy. One warning: inside your allowlist, the agent can send data to any allowed domain, so allow only what it needs.",
    ),
    rule(
      "Cost is an estimate",
      env(
        "warning",
        `“The total_cost_usd and costUSD fields are client-side estimates, not authoritative billing data.”<br>${SOURCE_CST}`,
      ) +
        `<p>They can drift when pricing changes, the SDK does not recognize a model, or billing rules apply that the client cannot model.</p>` +
        `<p>“Don't bill end users or trigger financial decisions from these fields.”</p>`,
      "Cost is the third thing to plan for. The result message carries a total cost in dollars, and the cost tracking page is blunt: those fields are client side estimates, not authoritative billing data. They can drift when pricing changes, when the installed SDK does not recognize a model, or when billing rules apply that the client cannot model. Use them for development insight and approximate budgeting, not for billing end users. For scale, the hosting guide says token cost typically dominates container cost by an order of magnitude or more.",
    ),
    rule(
      "When to hand over the loop",
      env(
        "note",
        `“If you don't need to run the agent loop itself on your own infrastructure, consider Managed Agents instead.”<br>${SOURCE_HST}`,
      ) +
        `<p>A fit: “No need to build your own agent loop, sandbox, or tool execution layer”.</p>` +
        `<p>Check first: it is “in beta”, and “not currently eligible for Zero Data Retention”, except when self-hosted.</p>`,
      "When should you stop hosting the loop yourself? The SDK's own hosting guide says: if you don't need to run the agent loop itself on your own infrastructure, consider Managed Agents instead. Anthropic hosts the loop, and your application sends events and receives streamed results. The Managed Agents overview lists minimal infrastructure among its fits: no need to build your own agent loop, sandbox, or tool execution layer. Two things to check first. Managed Agents is in beta. And it is not currently eligible for zero data retention, except self hosted Managed Agents, where you store that data yourself.",
    ),

    example(
      "Deploying it for the team",
      env(
        "example",
        "Suppose an investigation spans hours, with idle gaps. The team picks the hybrid pattern.",
        { number: 1 },
      ) +
        steps([
          "A fresh container per incident, hydrated from a session store",
          "Memory files and artifacts on a mounted volume, or an object-store sync",
          "Code mounted read-only, with credential files left out",
          "Model and tool calls go through a proxy that holds the keys",
          "A turn limit and a spend cap bound the run",
        ]) +
        `<p class="small">A sketch of ours, built from the guides.</p>`,
      "First case. Suppose the team deploys the assistant. An investigation can span hours, with idle gaps, so they pick the hybrid pattern. Each incident gets a fresh container, loading its session from a session store. The store holds transcripts only, so memory files and artifacts go on a mounted volume, or an object store sync. The code is mounted read only, with credential files left out. Model calls and tool calls go through a proxy that holds the keys. And a turn limit and a spend cap bound the run. This is our sketch, not the docs' recipe.",
    ),
    example(
      "A token inside the sandbox",
      env(
        "example",
        "Suppose the code is mounted read-only so the assistant can search it. The repo holds a .env file with a deploy token.",
        { number: 2 },
      ) +
        `<p>“Even read-only access to a code directory can expose credentials.”</p>` +
        `<p><b>The fix</b>: leave such files out before mounting, keep credentials in the proxy, and allow only the domains it needs.</p>`,
      "Second case. Suppose the team mounts the repository read only, so the assistant can search it. Somewhere in the repository is a dot env file with a deploy token. Read only sounds safe, but the docs warn: even read only access to a code directory can expose credentials. The agent can read the token, and content it processes can try to steer it. The fix is the pattern from before. Exclude the dot env file and similar files before mounting, keep credentials in a proxy outside the boundary, and allow only the domains the agent needs.",
    ),
    example(
      "Charging from the estimate",
      env(
        "example",
        "Suppose finance wants to charge each team for its assistant runs, using total_cost_usd from every result.",
        { number: 3 },
      ) +
        `<p>It is a client-side estimate that can drift from the bill, so it cannot settle who owes what.</p>` +
        `<p>The page: use it for “development insight and approximate budgeting”. Failed runs cost too, so read it from error results as well.</p>`,
      "Third case. Suppose finance wants to charge each team for its assistant runs, using the total cost in dollars from every result message. The docs say not to. That figure is a client side estimate. It can drift from what you are actually billed, so it cannot settle who owes what. It is fine for development insight and approximate budgeting. For authoritative billing, the page points to the guide on managing costs for your organization. One more detail: failed runs cost money too, so read the cost from error results as well as successful ones.",
    ),

    questionSlide({
      id: "sdk10-hybrid",
      heading: "Which pattern?",
      stem: "Each incident gets its own container, which spins down while the engineer sleeps and later resumes the same session from a store. Which hosting pattern is this?",
      options: ["Ephemeral", "Long-running", "Hybrid", "Multi-agent container"],
      answer: 2,
      why: "Hybrid containers hydrate from a session store on startup and persist updates back, so they suit sessions that sit idle between interactions. An ephemeral container is destroyed when its task ends, with nothing to resume.",
      say: "Each incident gets its own container, which spins down while the engineer sleeps and later resumes the same session from a store. Which hosting pattern is this? Tap the answer you think is right.",
      teaches: heading("Rules", "Four ways to host"),
    }),
    questionSlide({
      id: "sdk10-restart",
      heading: "After the deploy",
      stem: "A container with default settings is replaced during a deploy. Which of the agent's state survives?",
      options: [
        "None of it: it all lived on local disk",
        "Only the session transcripts, which the SDK mirrors by default",
        "Only the working-directory files, which sit on a mounted volume",
        "Everything, because the SDK mirrors all state by default",
      ],
      answer: 0,
      why: "By default, transcripts, CLAUDE.md memory files and working-directory files all live on the container's filesystem, and none of them survive a restart, a scale-down or a move to another node.",
      say: "A container with default settings is replaced during a deploy. Which of the agent's state survives? Tap the answer you think is right.",
      teaches: heading("Rules", "Plan for failure"),
    }),
    questionSlide({
      id: "sdk10-proportion",
      heading: "A laptop, a repo",
      stem: "A developer runs the assistant on their own laptop, on their own repo. A teammate says every deployment needs a VM per run and no network. What does the security guide say?",
      options: [
        "The teammate is right: every agent always needs VM-level isolation",
        "Skip all controls, because models are designed to resist injection",
        "Run it as root, so that no control gets in the way",
        "Fit the controls to the threat: a laptop has different needs",
      ],
      answer: 3,
      why: "“Not every deployment needs maximum security.” A laptop and a multi-tenant service have different requirements. Defense in depth is still good practice, so the answer is proportion, not none.",
      say: "A developer runs the assistant on their own laptop, on their own repo. A teammate says every deployment needs a VM per run and no network. What does the security guide say? Tap the answer you think is right.",
      teaches: heading("Principle", "Contain it, and plan for failure"),
    }),
    questionSlide({
      id: "sdk10-env-token",
      heading: "Read-only is not secret",
      stem: "The code is mounted read-only into the sandbox, and the repo holds a .env file with a deploy token. What do the docs say?",
      options: [
        "Safe: a read-only mount cannot expose anything inside it",
        "Not safe: read-only access can still expose credentials",
        "Safe, as long as the agent runs as a non-root user",
        "Not safe, but only when the mount is read-write",
      ],
      answer: 1,
      why: "“Even read-only access to a code directory can expose credentials.” Exclude or sanitize such files before mounting, and keep credentials in a proxy outside the boundary.",
      say: "The code is mounted read only into the sandbox, and the repo holds a dot env file with a deploy token. What do the docs say? Tap the answer you think is right.",
      teaches: heading("Cases", "A token inside the sandbox"),
    }),
    questionSlide({
      id: "sdk10-estimate",
      heading: "Charge by the estimate?",
      stem: "Finance wants to charge each team using the total cost on the SDK's result messages. What do the docs say?",
      options: [
        "Fine: the field is authoritative billing data for each run",
        "Fine, once the SDK is on its latest version",
        "No: it is an estimate, not billing data",
        "Only for runs that spawned subagents, which it counts",
      ],
      answer: 2,
      why: "The total cost fields are client-side estimates, computed from a bundled price table unless a modelPricing table is in effect, and can drift from the bill. Use them for approximate budgeting; do not bill end users or trigger financial decisions from them.",
      say: "Finance wants to charge each team using the total cost on the SDK's result messages. What do the docs say? Tap the answer you think is right.",
      teaches: heading("Rules", "Cost is an estimate"),
    }),
  ],
  check: [
    {
      id: "sdk10-c-stateless",
      stem: "A team plans to host the SDK like a stateless API wrapper: any request can go to any server. Is that a good fit, by the principle?",
      options: [
        "No: each agent is a long-lived process with local state",
        "Yes: each request is a fresh, self-contained API call",
        "Yes: the SDK keeps no state on the machine it runs on",
      ],
      answer: 0,
      why: "Hosting the SDK is not like hosting a stateless API wrapper. Every running agent is a long-lived process tied to local state: a shell, a working directory and session files on disk. So where a request lands matters.",
      teaches: heading("Principle", "A process, not an API call"),
    },
    {
      id: "sdk10-c-key-proxy",
      stem: "A data-pipeline agent runs in a locked-down container and must call a vendor API that needs a secret key. Which design follows the guide's example?",
      options: [
        "Set the key as an environment variable in the container",
        "Mount a file that holds the key, read-only",
        "Write the key into the system prompt",
        "Let a proxy outside the container add the key",
      ],
      answer: 3,
      why: "In the guide's example the only way out is a socket to a proxy, outside the container. The agent sends no credentials: the proxy adds them, so the agent never sees the actual credentials, even if it is steered by injected content.",
      teaches: heading("Rules", "Credentials stay outside"),
    },
    {
      id: "sdk10-c-failed-runs",
      stem: "A team adds up total_cost_usd from result messages, to budget its agent runs roughly. Some runs end in an error. What should it do with those?",
      options: [
        "Skip them, because error results carry no cost",
        "Read it from them too, because failed runs cost money",
        "Count them as zero, because the estimate is unreliable",
      ],
      answer: 1,
      why: "The field is a client-side estimate, fit for approximate budgeting. Failed runs cost too, so read it from error results as well, or the total will fall short of what the runs used.",
      teaches: heading("Cases", "Charging from the estimate"),
    },
  ],
};

export default deck;
