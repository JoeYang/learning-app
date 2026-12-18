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
 * Part 6 of the Agent SDK course: hooks. Principle: a prompt is a request, a hook is code that runs
 * every time, so a must-always rule belongs in code. Rules: where hooks run, what they return,
 * which calls they see, what they cannot do, a guard that crashes, and prompt or rule or hook.
 * Cases: an audit of every command, refusing to stop until a check passes, saving the transcript
 * before compaction. Every fact is in `agent-sdk/sources-05-07.md`.
 */

const SOURCE_MEM = `<span class="small">Claude Code, memory page</span>`;
const SOURCE_HKS = `<span class="small">Agent SDK, hooks page</span>`;
const SOURCE_HKG = `<span class="small">Claude Code, hooks guide</span>`;
const SOURCE_PERM = `<span class="small">Claude Code, memory and permissions pages</span>`;

const deck: DeckSource = {
  id: "agent-sdk-06-hooks",
  version: 2,
  title: "Hooks: guarantees around a model",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Part 6 of 10. A prompt is a request; a hook is code that runs each time its event fires. Where hooks run, what they can return, and what they cannot do. Facts as of December 2026.",
      "Welcome to part six of ten. Part five treated hooks as the first step of the permission order. This part is about hooks in their own right: code that runs at fixed points in the agent's loop. We cover the principle, where hooks run, what they can return, and their limits. Then three cases from the on-call assistant. Five questions close the part.",
    ),

    principle(
      "A prompt asks; a hook runs",
      `<p>A prompt reaches the model, which decides what to do.</p>` +
        env(
          "warning",
          `“Claude treats CLAUDE.md files and auto memory as context. They aren't enforced configuration.”<br>${SOURCE_MEM}`,
        ) +
        `<p>A hook is your code, run at an event: “certain actions always happen rather than relying on the LLM to choose to run them”. Our caveat: when the hook runs and does not fail.</p>`,
      "Why do hooks exist? Because a prompt is a request. Whatever you put in a system prompt or in the CLAUDE dot M D file reaches the model as text, and the model then decides what to do. The Claude Code docs say it directly: those files are context, not enforced configuration. A hook is different. It is your own code, called at a fixed point in the loop, and the docs describe the result as certain actions always happening, rather than relying on the model to choose to run them. Our caveat: that holds when the hook runs and does not fail.",
    ),
    principle(
      "Must-always rules go in code",
      `<p>“Hooks are callback functions that run your code in response to agent events, like a tool being called or execution stopping.” ${SOURCE_HKS}</p>` +
        `<p>${hl("A rule that must always hold belongs in code, at the event.")}</p>` +
        `<p class="small">Our principle: a request can be missed. Code at the event does not depend on the model remembering, while it runs and does not fail.</p>`,
      "So here is the principle. The SDK defines hooks as callback functions that run your code in response to agent events, like a tool being called or execution stopping. The docs list what they are for: blocking dangerous operations before they execute, logging and auditing tool calls, changing inputs and outputs, requiring human approval, and tracking the session. Our principle follows from the contrast: a rule that must always hold belongs in code, at the event. A request can be missed. Code at the event does not depend on the model remembering anything.",
    ),

    rule(
      "Where hooks run",
      table(
        1,
        "Events that both SDKs have.",
        ["When", "Event"],
        [
          ["before a tool runs", "PreToolUse"],
          ["after a tool runs or fails", "PostToolUse, PostToolUseFailure"],
          ["a prompt is submitted", "UserPromptSubmit"],
          ["the agent stops", "Stop"],
          ["a subagent starts or stops", "SubagentStart, SubagentStop"],
          ["before compaction", "PreCompact"],
        ],
      ) +
        `<p class="small">Both also have PermissionRequest and Notification. TypeScript only: SessionStart, SessionEnd, PostCompact, and more.</p>`,
      "Hooks fire at points in the loop. In both SDKs you can hook before a tool runs, after it runs or fails, when a prompt is submitted, when the agent stops, when a subagent starts or stops, and before compaction. Permission requests and notifications are in both too. The docs mark many others as TypeScript only, such as session start, session end, and after compaction. So if a teammate uses the Python SDK, check the table in the docs before you design around an event.",
    ),
    rule(
      "What a hook can return",
      `<p><b>Before a tool</b>: permissionDecision is “allow”, “deny”, “ask”, or “defer”. permissionDecisionReason tells the model why.</p>` +
        `<p><b>Change the call</b>: updatedInput replaces the whole input, so keep the unchanged fields. Pair it with allow to approve the changed call.</p>` +
        `<p><b>After a tool</b>: additionalContext adds to the result; updatedToolOutput replaces it.</p>` +
        `<p><b>No opinion</b>: return {}. The normal permission flow applies.</p>` +
        `<p class="small">${SOURCE_HKS}</p>`,
      "A hook answers by returning an object. Before a tool runs, it sets a permission decision: allow, deny, ask, or defer, which ends the turn so the call can resume later. A reason tells the model why. It can also return updated input, which replaces the whole input of the call, so keep the unchanged fields; pair it with allow to approve the changed call. After a tool runs, a hook can add context to the result, or replace the tool's output before Claude sees it. And if the hook has no opinion, it returns an empty object, and the normal permission flow applies.",
    ),
    rule(
      "Which calls a hook sees",
      `<p>A matcher tests the <b>tool name</b>, not file paths or other arguments.</p>` +
        `<p>A Write|Edit hook does not run when Claude writes the file with a Bash command.</p>` +
        `<p>To filter by path, check tool_input inside the hook.</p>` +
        `<p>Several hooks on one event run in parallel, and “the most restrictive result applies”: deny, then defer, then ask, then allow.</p>` +
        `<p class="small">${SOURCE_HKS}</p>`,
      "A hook only sees what its matcher selects, and the matcher tests the tool name, not the file path or other arguments. The docs give a pointed example: a hook that matches Write and Edit does not run if Claude writes the same file with a Bash command. To filter by path, look inside the tool input. Several hooks on one event run in parallel, and for permission decisions the most restrictive result applies: deny beats defer, which beats ask, which beats allow. Write each hook to act on its own, because completion order is not fixed.",
    ),
    rule(
      "What a hook cannot do",
      `<p><b>Undo</b>: “PostToolUse hooks can't undo actions since the tool has already executed.”</p>` +
        `<p><b>Block, when async</b>: async output “can't block, modify, or inject context into the operation”.</p>` +
        `<p><b>Not always</b>: “Hooks may not fire when the agent hits the max_turns limit”.</p>` +
        `<p><b>Beat a deny</b>: as Part 5 said, a hook's allow does not skip deny and ask rules.</p>` +
        `<p class="small">${SOURCE_HKG}; ${SOURCE_HKS}</p>`,
      "Hooks have limits, and a guarantee is only as good as its limits. A post tool use hook runs after the tool, so it cannot undo what the tool did. An async hook returns at once, so it cannot block, modify, or inject context. The docs also warn that hooks may not fire when the agent hits its max turns limit. And as part five showed, a hook's allow does not skip the deny and ask rules. So use a hook to guard before an action, and know the cases where it may not run.",
    ),
    rule(
      "A guard that crashes",
      env(
        "warning",
        `“A PreToolUse guard that crashes then lets the tool call reach the normal permission flow.”<br>${SOURCE_HKS}`,
      ) +
        `<p>On most events a failed callback lets the action go ahead. A callback that returns nothing counts as failing too.</p>` +
        `<p>To fail closed, set <b>onFailure: "block"</b> on the matcher. A PreToolUse callback that times out blocks the call.</p>`,
      "A guard that fails open is a hole. On most events, if a callback throws, or returns output that fails validation, the action goes ahead, and your app only receives a warning. For a pre tool use guard, the call reaches the normal permission flow as if the guard had never run. A callback that returns nothing counts as failing too. To fail closed, set on failure to block on the matcher. If a pre tool use callback times out, Claude Code blocks the call. A guarantee is only as strong as what happens when the guard breaks.",
    ),
    rule(
      "Prompt, rule or hook",
      `<p><b>Prompt</b>: “context”, not “enforced configuration”.</p>` +
        `<p><b>Rule</b>: “enforced by the client regardless of what Claude decides to do”, but not a wall: a script can still read a denied file.</p>` +
        `<p><b>Hook</b>: your code, run at the event.</p>` +
        `<p class="small">A rule of thumb of ours: prompt to ask; rule for a plain allow or deny; hook when it needs code, or must always happen. ${SOURCE_PERM}</p>`,
      "Three tools, three strengths. A prompt, including a CLAUDE dot M D file, is context, not enforced configuration. A settings rule is enforced by the client regardless of what Claude decides to do, with the limit from part five: a script that opens files itself can still read a denied file. A hook is your own code at the event, so it can look inside the input, write a record, or rewrite a call. Our rule of thumb: prompt to ask, rule for a plain allow or deny, hook when the rule needs code or must always happen.",
    ),

    example(
      "An audit of every command",
      `<p>Suppose the team needs a record of every shell command the assistant runs. A line in the prompt would be a request.</p>` +
        code(
          `hooks: {
  PreToolUse: [
    { matcher: "Bash", hooks: [auditCommand], onFailure: "block" },
  ],
},`,
        ) +
        `<p class="small">Our reasoning: if the record is mandatory, the hook fails closed.</p>`,
      "Now the cases. Suppose the team needs a record of every shell command the assistant runs at three in the morning. A line in the prompt would be a request. Instead, a pre tool use hook with a Bash matcher writes each command to the audit log. It runs first in the permission order, so it records the attempt even if a deny rule then blocks the call. If the record is mandatory, the hook should fail closed, so a call is blocked when the log cannot be written. That last choice is our own reasoning.",
    ),
    example(
      "Refuse to stop until the check passes",
      `<p>Suppose the assistant ends its run by claiming that latency is back to normal.</p>` +
        steps([
          "A Stop hook queries the gateway's latency",
          "Still ten times normal: it returns decision block, with a reason",
          "Claude reads the reason and keeps working",
        ]) +
        `<p class="small">Check stop_hook_active. After eight blocks in a row, the turn ends. Not a hard gate: if the hook fails or times out, the agent stops.</p>`,
      "Suppose the assistant finishes by claiming that latency is back to normal. A stop hook can check that claim: it queries the gateway's latency. If that is still ten times normal, the hook returns decision block with a reason, which prevents Claude from stopping and tells it why. Cautions from the docs. The hook gets a flag, stop hook active, to avoid blocking on a condition that never resolves. After eight blocks in a row, Claude Code ends the turn anyway. And it is not a hard gate: if the hook fails or times out, the agent stops as if the hook had allowed it.",
    ),
    example(
      "Save the transcript before compaction",
      `<p>Suppose a long incident fills the context window, and the history is about to be summarized.</p>` +
        `<p>A <b>PreCompact</b> hook runs first. The docs' example use: “Archive full transcript before summarizing”.</p>` +
        `<p>The event after compaction, PostCompact, is TypeScript only.</p>` +
        `<p class="small">If the hook fails, compaction goes ahead, unless onFailure is "block". Part 7 covers compaction itself.</p>`,
      "Third case. Suppose a long incident fills the context window, and the history is about to be summarized. A pre compact hook runs before that happens, and both SDKs have it. The docs suggest this example use: archive the full transcript before summarizing. Because it is code, it runs when compaction starts, whether or not the model remembers to save anything. But if the hook fails, compaction goes ahead, unless on failure is set to block. The matching event after compaction exists only in TypeScript. Part seven explains what compaction keeps and what it drops.",
    ),

    questionSlide({
      id: "sdk6-prompt-not-enough",
      heading: "A line in CLAUDE.md",
      stem: "A teammate adds a line to CLAUDE.md telling the model to record every shell command, and calls the audit done. What is wrong with that?",
      options: [
        "Nothing: the client enforces CLAUDE.md files",
        "It is context; the model may skip it",
        "A hook cannot see shell commands at all",
      ],
      answer: 1,
      why: "The docs say Claude treats CLAUDE.md as context, not enforced configuration. A hook is your code run at the event, so the record is written every time.",
      say: "A teammate adds a line to the CLAUDE dot M D file telling the model to record every shell command, and calls the audit done. What is wrong with that? Tap the answer you think is right.",
      teaches: heading("Principle", "A prompt asks; a hook runs"),
    }),
    questionSlide({
      id: "sdk6-redirect",
      heading: "Move the path",
      stem: "A PreToolUse hook should let a Write call run, but with its path moved into a sandbox folder. What does it return?",
      options: [
        "An empty object, so normal permissions apply",
        "additionalContext naming the new path",
        "permissionDecision deny, with a reason",
        "updatedInput, paired with allow",
      ],
      answer: 3,
      why: "updatedInput replaces the whole input before the tool runs, and pairing it with allow approves the changed call. An empty object makes no decision, deny blocks the call, and additionalContext only adds a note.",
      say: "A pre tool use hook should let a Write call run, but with its path moved into a sandbox folder. What does it return? Tap the answer you think is right.",
      teaches: heading("Rules", "What a hook can return"),
    }),
    questionSlide({
      id: "sdk6-guard-crash",
      heading: "The guard throws",
      stem: "A PreToolUse guard hook for Bash throws an error, and onFailure is not set. What happens to the Bash call?",
      options: [
        "It is blocked until someone fixes the hook",
        "The agent stops and the query fails",
        "It reaches the normal permission flow",
        "It is retried until the hook succeeds",
      ],
      answer: 2,
      why: "On most events a failed callback lets the action go ahead, so the call reaches the normal permission flow. Set onFailure to block on the matcher to fail closed.",
      say: "A pre tool use guard hook for Bash throws an error, and on failure is not set. What happens to the Bash call? Tap the answer you think is right.",
      teaches: heading("Rules", "A guard that crashes"),
    }),
    questionSlide({
      id: "sdk6-stop-block",
      heading: "Latency is still high",
      stem: "The assistant claims latency is normal, but a Stop hook's check finds it still ten times normal. What does the hook return to keep the assistant working?",
      options: [
        'decision "block", with a reason',
        'permissionDecision "deny"',
        "An empty object",
        "additionalContext on PostToolUse",
      ],
      answer: 0,
      why: "A Stop hook returns decision block with a reason, which prevents Claude from stopping and tells it why to continue. permissionDecision belongs to PreToolUse, and an empty object lets the agent stop.",
      say: "The assistant claims latency is normal, but a Stop hook's check finds it still ten times normal. What does the hook return to keep the assistant working? Tap the answer you think is right.",
      teaches: heading("Cases", "Refuse to stop until the check passes"),
    }),
    questionSlide({
      id: "sdk6-matcher-bash",
      heading: "Write or Bash",
      stem: "A hook is registered with the matcher Write|Edit to protect .env. Claude writes .env with a Bash command. Does the hook run?",
      options: [
        "Yes: matchers test the file path as well",
        "No: the tool is Bash, not Write or Edit",
        "Yes, but only in bypassPermissions mode",
        "No: hooks never run for Bash calls at all",
      ],
      answer: 1,
      why: "A matcher tests the tool name only. A Write|Edit hook does not run when the file is written with a Bash command. To block Bash writes to a file, the docs point to the sandbox configuration.",
      say: "A hook is registered with the matcher Write or Edit to protect the dot env file. Claude writes the dot env file with a Bash command. Does the hook run? Tap the answer you think is right.",
      teaches: heading("Rules", "Which calls a hook sees"),
    }),
  ],
  check: [
    {
      id: "sdk6-c-cannot-undo",
      stem: "A team wants to stop an agent from dropping tables. It adds a PostToolUse hook that blocks the drop call. Will that stop the drop?",
      options: [
        "No: the tool has already run by then",
        "Yes: a PostToolUse hook can block any call",
        "Yes, if the hook is registered first",
      ],
      answer: 0,
      why: "A PostToolUse hook runs after the tool, so it cannot undo what the tool already did. To stop a call before it happens, use a PreToolUse hook.",
      teaches: heading("Rules", "What a hook cannot do"),
    },
    {
      id: "sdk6-c-which-tool",
      stem: "A support bot may issue refunds only up to a limit that depends on the customer's plan, looked up in a database. The limit must always hold. Which fits best?",
      options: [
        "A line in the prompt asking it to respect limits",
        "A plain deny rule on the refund tool",
        "A hook that looks up the plan and checks",
      ],
      answer: 2,
      why: "A prompt only asks, and a request can be missed. A plain rule allows or denies a tool, and cannot look up a plan. When the check needs code and must always happen, use a hook.",
      teaches: heading("Rules", "Prompt, rule or hook"),
    },
    {
      id: "sdk6-c-postcompact",
      stem: "A research-assistant team uses the Python SDK and wants a hook that runs just after compaction. Does the Python SDK have one?",
      options: [
        "Yes: PostCompact works in both SDKs",
        "Yes: PreCompact fires after compaction too",
        "No: PostCompact is TypeScript only",
      ],
      answer: 2,
      why: "PreCompact runs before compaction, and both SDKs have it. PostCompact, the event when compaction completes, is in the TypeScript SDK only: the Python SDK has no PostCompact hook.",
      teaches: heading("Cases", "Save the transcript before compaction"),
    },
  ],
};

export default deck;
