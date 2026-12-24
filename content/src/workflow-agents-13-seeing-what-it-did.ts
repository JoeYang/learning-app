import { join } from "node:path";
import {
  code,
  hl,
  questionSlide,
  snippet,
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
 * Session 13 of the workflow agents course: seeing what it did. Principle: a wrong answer can
 * come through a healthy request, so keep a trace, outcome metrics and an audit record written by
 * something other than the agent. Rules: spans, the SDK's telemetry, four kinds of metric, a
 * baseline, the record and its writer. Cases: finding out too late. Every fact is in
 * `workflow-agents/sources.md`; the code is from `workflow-agents/refund_desk_phone.py`.
 */

const DESK = join(import.meta.dirname, "workflow-agents/refund_desk_phone.py");
const desk = (name: string): string => code(snippet(DESK, name));

const MADE_UP = `<p class="small">A made-up case</p>`;

const deck: DeckSource = {
  id: "workflow-agents-13-seeing-what-it-did",
  version: 1,
  title: "Seeing what it did: traces, metrics and the audit record",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session thirteen of eighteen. A request can look healthy and still carry a wrong answer. You need to see what the agent did.",
      "Welcome to session thirteen of eighteen. This one is about seeing what the agent did. We cover three things: traces, metrics and the audit record. Then some cases, and five questions close the session.",
    ),

    principle(
      "Healthy, and wrong",
      `<p>${hl("A request can look perfectly healthy and still carry a wrong answer.")}</p>` +
        `<p>So you need three things:</p>` +
        `<p>A <b>trace</b>: the steps of each run.</p>` +
        `<p><b>Metrics</b> on results, as well as plumbing.</p>` +
        `<p>An <b>audit record</b> that the agent does not write.</p>`,
      "Here is the principle. A request can look perfectly healthy and still carry a wrong answer. So you need three things. A trace, which shows the steps of each run. Metrics on results, as well as plumbing. And an audit record that the agent does not write itself.",
    ),

    rule(
      "A run is a tree of spans",
      `<p>The run is a span; so is each model call and tool call.</p>` +
        `<p>OpenTelemetry publishes naming conventions: <code>invoke_agent</code>, <code>chat</code>, <code>execute_tool</code>, and <code>gen_ai.</code> attributes.</p>` +
        `<p class="small">As of December 2026 their status is "Development": names can change. Prompt and response content is opt-in: it likely holds personal data.</p>`,
      "First rule. A run is a tree of spans. The whole run is a span. Under it, every model call and every tool call has its own. The OpenTelemetry project publishes conventions for naming them, such as invoke agent, chat and execute tool. As of December twenty twenty six their status is still development, so names can change. And the attributes that hold prompt and response content are opt-in. They come with a warning that they are likely to contain personal data.",
    ),
    rule(
      "Who sends the traces",
      `<p>The Claude Agent SDK itself emits no telemetry.</p>` +
        `<p>It passes environment variables to the command-line process it runs. That process does the exporting.</p>` +
        table(
          1,
          "Set in the desk's options.",
          ["Setting", "Value"],
          [
            ["telemetry, traces (beta)", "on"],
            ["both exporters", "<code>otlp</code>"],
            ["endpoint", "your collector"],
          ],
        ) +
        `<p class="small">Not run live: checked against the SDK's documentation and types, not a live run.</p>`,
      "Second rule. Know who sends the traces. The Claude Agent SDK itself emits no telemetry. It runs a command line process, hands it some environment variables, and that process is what exports the traces. The desk turns telemetry on, with traces, which are in beta. It picks the exporter for traces and for metrics, and it points them at your collector. One warning. The model loop was not run, so these options are checked against the SDK's documentation and types, not a live run.",
    ),
    rule(
      "Its names are its own",
      `<p>Its spans are:<br><code>claude_code.</code><br>then one of<br><code>interaction</code><br><code>llm_request</code><br><code>tool</code></p>` +
        `<p>They are <b>not</b> the <code>gen_ai</code> operation names, and tracing is in beta.</p>` +
        `<p class="small">Tools for reading agent traces include Langfuse, LangSmith and Braintrust: examples only, not checked.</p>`,
      "Third rule. The names are the tool's own. Its span names start with claude code, and end in interaction, L L M request, or tool. They are not the operation names from the OpenTelemetry conventions, and tracing is in beta. Some products are built for reading agent traces, such as Langfuse, LangSmith and Braintrust. They are only examples, and were not checked.",
    ),
    rule(
      "Four groups",
      table(
        2,
        "This guide's grouping.",
        ["Group", "In the tea shop"],
        [
          ["<b>plumbing</b>", "tool timeouts, model rate limits"],
          [
            `<b>outcome quality</b><br><span class="small">was it right?</span>`,
            "sampled replies judged correct",
          ],
          [
            `<b>autonomy</b><br><span class="small">how often<br>people step in</span>`,
            "handover and card rejection rates",
          ],
          [
            `<b>behaviour shape</b><br><span class="small">what a run looks like</span>`,
            "turns, retries, cost per resolved ticket",
          ],
        ],
      ) +
        `<p class="small">Plumbing is latency, errors, traffic and saturation.</p>`,
      "Fourth rule. Keep the old plumbing signals: latency, errors, traffic and saturation. Then add three new kinds. Outcome quality asks, was the result right? In the tea shop, that is the share of sampled replies judged correct. Autonomy asks how often people step in, such as the handover rate and the card rejection rate. Behaviour shape asks what a run looks like: turns per ticket, retries, and cost per resolved ticket. This way of grouping is the guide's own.",
    ),
    rule(
      "Learn your own baseline",
      `<p>One author's list of nine, in a PagerDuty engineering post of June 2026:</p>` +
        `<p class="small">task success, groundedness, tool success, timeouts and errors, loops and retries, plan length, p95 latency, cost per successful task, safety violations, human escalation.</p>` +
        `<p>No source found publishes alert thresholds for quality, autonomy or behaviour.</p>` +
        `<p>${hl("Record them first. Learn your own baseline.")}</p>`,
      "Fifth rule. Learn your own baseline. A PagerDuty engineering post from June twenty twenty six names nine measures that its author finds useful. They include task success rate, groundedness, loop and retry rate, cost per successful task, and how often a case goes to a human. What number should raise an alert? For quality, autonomy and behaviour, no source found publishes one. So start by recording them, and learn what is normal for you.",
    ),
    rule(
      "A record for each action",
      table(
        3,
        "What to record. The list is a synthesis.",
        ["About", "Fields"],
        [
          ["who", "who it acted for, the agent's own identity"],
          ["which run", "run and trace ids"],
          ["what made it", "model, versions of instructions and tools"],
          ["the act", "exact tool and arguments, result"],
          ["the decision", "permission, and who made it"],
        ],
      ) + `<p class="small">Also the cost and the time.</p>`,
      "Sixth rule. For each action, keep a record. Who did the agent act for, and what is the agent's own identity? Which run, and which trace? Which model, and which versions of the instructions and tools? Which exact tool, with which arguments? What was the permission decision, who made it, and what was the result? Add the cost and the time. This list is a synthesis.",
    ),
    rule(
      "Not written by the agent",
      `<p>${hl("The gate or the tool writes the record. The agent's own account is not evidence.")}</p>` +
        `<p>In the desk's gate:</p>` +
        desk("gate") +
        `<p class="small">Do not count on exact replay: the same input can give a different run.</p>`,
      "Seventh rule, and it is firm. The record is written by the gate or by the tool. The agent's own account of what it did is not evidence. Here is the desk's gate. It writes each tool call into the audit log as the call arrives, and writes again when it denies one. Do not count on an exact replay. The same input can give a different run.",
    ),

    example(
      "Finding out too late",
      table(
        4,
        "LangChain's survey of 1,106 practitioners.",
        ["Said", "Share of them"],
        [
          ["they run evaluations", "87%"],
          [
            "very confident they would detect a quality drop in production",
            "12%",
          ],
        ],
      ) +
        `<p>Its reading here: many teams see that the agent is <b>up</b>. Few are sure they would see it has got <b>worse</b>.</p>` +
        `<p class="small">One vendor's own survey.</p>`,
      "Now a real example, called finding out too late. LangChain surveyed one thousand one hundred and six practitioners. Eighty seven percent of them said they run evaluations. Yet only twelve percent were very confident that they could detect a drop in quality in production. This is one vendor's own survey. The reading here is that many teams can see the agent is up, and few are sure they would see it has got worse.",
    ),
    example(
      "All green, still wrong",
      MADE_UP +
        `<p>Mia's draft reply says her 24 dollars were paid.</p>` +
        `<p>Every span finished. No errors. Latency normal.</p>` +
        `<p>The record the refund tool wrote says: <b>queued for a person</b>.</p>` +
        `<p>${hl("Believe the record, not the reply.")}</p>` +
        `<p class="small">Sampling replies is how a wrong one like this gets counted.</p>`,
      "Here is a made-up case from the tea shop. Mia's draft reply says her twenty four dollars were paid. Every span finished, there were no errors, and latency was normal. But the record that the refund tool wrote says the refund was queued for a person. Believe the record, not the reply. The plumbing signals cannot see this. Sampling replies and judging them is how a wrong one gets counted.",
    ),
    example(
      "In ops terms",
      `<p>The one new idea: <b>to a trace, a 200 that says the wrong thing looks fine.</b></p>` +
        `<p>Keep latency and error rate for the plumbing. The harmful failure does not show in them.</p>` +
        `<p>So check a <b>sample</b> of results, and track quality separately.</p>` +
        `<p>For unit economics, use cost per resolved ticket. An expensive loop shows there, and so does a cheap run that solves nothing.</p>`,
      "In ops terms, here is the one new idea. A two hundred response with a wrong answer looks fine to a trace. Keep latency and error rate for the plumbing, but the harmful failure does not show in them. So check a sample of results, and track quality separately. For unit economics, use cost per resolved ticket. An expensive loop shows up there, and so does a cheap run that solves nothing.",
    ),

    questionSlide({
      id: "wa13-healthy",
      heading: "Green dashboard",
      stem: "Why can latency and error rate not tell you that an agent is failing?",
      options: [
        "Both are sampled, so a rare failed request is usually dropped",
        "A wrong answer comes back through a healthy request",
        "Model calls are so slow that their latency tells nothing about them",
        "An error inside a tool call never reaches the trace of its run",
      ],
      answer: 1,
      why: "A 200 with a wrong answer looks healthy. Quality has to be tracked separately, by sampling.",
      teaches: heading("Principle", "Healthy, and wrong"),
    }),
    questionSlide({
      id: "wa13-three-kinds",
      heading: "Past the plumbing",
      stem: "Which three kinds of metric are added to the plumbing signals?",
      options: [
        "Latency of each call, error rate and saturation of the limits",
        "Traces of the runs, logs of the tools and the audit records",
        "Outcome quality, autonomy and behaviour shape",
        "Accuracy of the model, cost per token and uptime of the service",
      ],
      answer: 2,
      why: "Outcome quality asks if the result was right, autonomy how often people step in, and behaviour shape what a run looks like.",
      teaches: heading("Rules", "Four groups"),
    }),
    questionSlide({
      id: "wa13-writer",
      heading: "Whose word",
      stem: "Who should write the audit record?",
      options: [
        "The agent itself, in a full summary at the end of each of its runs",
        "A second model that reads all the replies and writes what was done",
        "The person who reviews the sampled replies, after each weekly check",
        "The gate or the tool, where the rule is enforced",
      ],
      answer: 3,
      why: "The record is written at the point of enforcement. The agent's own account of what it did is not evidence.",
      teaches: heading("Rules", "Not written by the agent"),
    }),
    questionSlide({
      id: "wa13-empty-filter",
      heading: "An empty chart",
      stem: "A made-up case. A chart counts spans named execute_tool. The SDK desk ran 40 tool calls, traces arrive, the chart is empty. Why?",
      options: [
        "The SDK names its spans its own way",
        "The SDK makes spans for model calls but none for tools",
        "Tool spans are sent only if prompt content is opted in",
        "A collector drops any span that is still marked as beta",
      ],
      answer: 0,
      why: "The SDK's span names start claude_code. and are not the gen_ai operation names.",
      teaches: heading("Rules", "Its names are its own"),
    }),
    questionSlide({
      id: "wa13-first-week",
      heading: "Week one",
      stem: "A made-up case. A new desk's manager wants an alert above 7 turns per ticket. Nobody has measured it. What fits?",
      options: [
        "Use 7: turns are plumbing, with known limits",
        "Record turns first and learn what is normal",
        "Drop it: only latency and errors can alert",
        "Use the published threshold for behaviour metrics",
      ],
      answer: 1,
      why: "No source found publishes alert thresholds for behaviour metrics. Record them first and learn your own baseline.",
      teaches: heading("Rules", "Learn your own baseline"),
    }),
  ],
};

export default deck;
