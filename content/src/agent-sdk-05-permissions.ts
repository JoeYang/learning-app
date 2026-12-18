import {
  code,
  env,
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
} from "./agent-sdk/common";

/**
 * Part 5 of the Agent SDK course: who may do what. Principle: least privilege, decided before the
 * action. Rules: the order of the six steps, deny wins, the six modes, two traps (bypassPermissions
 * and the callback that never runs), and a person in the loop. Cases: the on-call assistant's three
 * rules traced through the order, and the limit of a rule. Every fact is in
 * `agent-sdk/sources-05-07.md`.
 */

const SOURCE_SEC = `<span class="small">Securely deploying AI agents, Agent SDK docs</span>`;
const SOURCE_PRM = `<span class="small">Configure permissions, Agent SDK docs</span>`;

/** The six steps, top to bottom, and what each one can do with a call. */
const ORDER = `<svg viewBox="0 0 360 226" width="360" role="img" aria-label="Six steps in order: 1 hooks, 2 deny rules, 3 ask rules, 4 permission mode, 5 allow rules, 6 the canUseTool callback.">
<rect class="part" x="2" y="2" width="150" height="30"/><text x="12" y="22">1. Hooks</text>
<text x="164" y="22">deny, or pass on</text>
<rect class="part" x="2" y="40" width="150" height="30"/><text x="12" y="60">2. Deny rules</text>
<text x="164" y="60">match: denied</text>
<rect class="part" x="2" y="78" width="150" height="30"/><text x="12" y="98">3. Ask rules</text>
<text x="164" y="98">match: your callback</text>
<rect class="part" x="2" y="116" width="150" height="30"/><text x="12" y="136">4. Permission mode</text>
<text x="164" y="136">applies the mode</text>
<rect class="part" x="2" y="154" width="150" height="30"/><text x="12" y="174">5. Allow rules</text>
<text x="164" y="174">match: approved</text>
<rect class="part on" x="2" y="192" width="150" height="30"/><text x="12" y="212">6. canUseTool</text>
<text x="164" y="212">your decision</text>
</svg>`;

const deck: DeckSource = {
  id: "agent-sdk-05-permissions",
  version: 2,
  title: "Permissions: who may do what",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Part 5 of 10. Least privilege, decided before the action: the six steps a call passes through, the six modes, and a person in the loop. Facts as of December 2026.",
      "Welcome to part five of ten. The agent can run a shell, so what decides whether a command actually runs? This part covers the principle of least privilege, the order in which a tool call is checked, the six permission modes, and two traps. Then we trace three calls of the on-call assistant. Five questions close the part.",
    ),

    principle(
      "Agents act, so check first",
      `<p>An agent's next action comes from the model, and the model reads what its tools return.</p>` +
        env(
          "warning",
          `“Agents can take unintended actions due to prompt injection (instructions embedded in content they process) or model error.”<br>${SOURCE_SEC}`,
        ) +
        `<p>Our reasoning: a log written afterwards cannot undo a deletion. The check has to run before the call.</p>`,
      "Here is the principle behind permissions. An agent's next action comes from the model, and the model reads whatever its tools return: logs, files, web pages. The security guide says plainly that agents can take unintended actions, because of prompt injection or model error. If that can happen, the question is when you find out. A record written afterwards tells you what was deleted; it cannot bring it back. So the check has to run before the call, in code, and not only in the prompt.",
    ),
    principle(
      "Least privilege",
      `<p>${hl("Give the agent only what its task needs.")}</p>` +
        `<p>The guide: restrict the agent “to only the capabilities required for its specific task”.</p>` +
        `<p>Permission rules decide whether a call “runs, is blocked, or asks for approval first”.</p>` +
        `<p class="small">Our summary: allow what the task needs, block what must never happen, ask a person about the rest.</p>`,
      "The principle is least privilege: give the agent only the capabilities its task requires. The security guide puts it as restricting the agent to only the capabilities required for its specific task. Permission rules then decide each call one of three ways: it runs, it is blocked, or it asks for approval first. Our own summary of the principle: allow what the task needs, block what must never happen, and ask a person about the rest. The next slides show how the SDK makes that decision, and in what order.",
    ),

    rule(
      "Six steps, in order",
      figure(ORDER, 1, "Where a tool call is checked, first to last.") +
        `<p class="small">“Each step can decide the call, send it to your canUseTool callback, or pass it on.” ${SOURCE_PRM}</p>` +
        `<p class="small">Our reading: where you put a check decides whether it ever runs.</p>`,
      "When the model asks for a tool, Claude Code checks the call at six steps, in this order. Hooks first. Then deny rules, then ask rules, then the permission mode, then allow rules. Last comes your callback, which only hears about calls that nothing earlier settled. Each step can decide the call, send it to your callback, or pass it on. Our reading: where you put a check decides whether it ever runs, so learn this order.",
    ),
    rule(
      "Deny wins",
      env(
        "theorem",
        `“The call is denied this way even in bypassPermissions mode and when a hook returned allow.”<br>${SOURCE_PRM}`,
        { title: "A matching deny rule" },
      ) +
        `<p>A hook's allow “doesn't skip the deny-rule and ask-rule steps”.</p>` +
        `<p>An ask rule sends the call to your callback, even in bypassPermissions mode.</p>` +
        `<p class="small">Our guidance: what must never happen goes in a deny rule.</p>`,
      "Rule two: deny wins. A deny rule can come from the disallowed tools option, or from a settings file the SDK loads. When one matches, the call is denied and your callback is never asked. The docs are explicit that this holds even in bypass permissions mode, and even when a hook returned allow. A hook's allow does not skip the deny and ask steps. Ask rules reach just as far: a matching ask rule sends the call to your callback, even in bypass permissions mode. So put the things that must never happen in deny rules.",
    ),
    rule(
      "Six modes",
      table(
        1,
        "The permission modes, applied at step 4.",
        ["Mode", "What it does"],
        [
          ["default", "no auto-approval; asks your callback"],
          ["dontAsk", "denies what would prompt"],
          ["acceptEdits", "approves file edits and file commands"],
          ["bypassPermissions", "no prompts, with exceptions"],
          ["plan", "explores and plans; edits reach your callback"],
          ["auto", "a classifier allows or blocks, where available"],
        ],
      ),
      "Six permission modes, applied at step four. Default adds no automatic approvals; calls that need approval go to your callback. Don't ask turns every prompt into a denial, which suits a headless agent. Accept edits approves file edits and commands such as mkdir, rm and mv inside your working directories, but not removing a critical path or writing to a protected path. Bypass permissions runs tools without prompts, with some exceptions. Plan mode plans, and sends edits to your callback. Auto mode, where available, lets a classifier allow or block each action. Modes come after the deny rules, so a deny rule still holds.",
    ),
    rule(
      "Trap: bypass approves unlisted tools",
      `<p>allowedTools pre-approves what you list. It does not restrict what you leave out.</p>` +
        env(
          "warning",
          `With allowed tools set to Read and bypassPermissions on, “Claude Code still approves calls to tools such as Bash, Write, and Edit.”<br>${SOURCE_PRM}`,
        ) +
        `<p>The exception: “the actions no mode auto-approves”. To block a tool in this mode, use a deny rule.</p>`,
      "Here is a trap that catches people. The allowed tools option pre-approves the tools you list. It does not restrict the ones you leave out. In bypass permissions mode, the docs say Claude Code still approves calls to tools such as Bash, Write, and Edit, even if you listed only Read, except for the few actions no mode auto-approves. The page warns that Claude has full system access in this mode. If you need that mode but want some tools blocked, use deny rules. They are checked before the mode, so they still hold.",
    ),
    rule(
      "Trap: early approval skips your callback",
      env(
        "warning",
        `“Auto-approved tools never reach canUseTool.”<br>${SOURCE_PRM}`,
      ) +
        `<p>An allow rule, acceptEdits or bypassPermissions approves the call at an earlier step. A check you put in the callback is silently bypassed.</p>` +
        `<p>To check those calls: “use a PreToolUse hook, which runs for those calls too.”</p>`,
      "Another trap: your callback is the last step, so it only hears about calls nothing earlier settled. The docs put it bluntly: auto-approved tools never reach the callback. A call approved by an allow rule, by accept edits, or by bypass permissions skips it, so a check you put there is silently bypassed for that tool. Listing a bare tool name approves every call to it, with a few exceptions. To check calls that are approved early, put the check in a pre tool use hook. It runs for those calls too.",
    ),
    rule(
      "A person in the loop",
      `<p>Pass a <b>canUseTool</b> callback. It gets the tool name and its input, and returns:</p>` +
        `<p><b>Allow</b>: run it as asked, or with changed input.</p>` +
        `<p><b>Deny</b>: with a message. “Claude sees this message and may adjust its approach.”</p>` +
        `<p>“The callback can stay pending indefinitely.” If a person may be slow, a PreToolUse hook can return defer.</p>`,
      "The last step is a person. When a call needs approval and nothing earlier settled it, your callback receives the tool name and its input, shows them to someone, and returns allow or deny. Allow can carry changed input, for example a command scoped to a sandbox folder. Deny should carry a message, because Claude sees the message and may adjust its approach. Execution pauses until you answer, and the callback can stay pending indefinitely. If the person may be slow, the docs suggest a hook that returns defer, so the process can exit and resume later.",
    ),

    example(
      "Three rules for the assistant",
      `<p>Suppose the team's rules for the on-call assistant: read logs freely, ask before a restart, never read secrets.</p>` +
        code(
          `allowedTools: ["Read", "Grep", "Glob"],
disallowedTools: ["Read(/secrets/**)", "Read(//**/.env)"],
canUseTool: askTheEngineer,`,
        ) +
        `<p class="small">The deny rules cover the working directory's secrets folder, and any .env file. A secret anywhere else needs its own rule, or the bare Read allow approves it.</p>`,
      "Now the cases. Suppose the team writes three rules for the on-call assistant. It may read logs freely. It must ask before a restart. And it may never read secrets. In the SDK that is an allow rule for the read and search tools, deny rules for the secrets folder in the working directory and for any dot env file, and a callback that asks the engineer. A secret anywhere else needs its own deny rule, or the read allow would approve it. The restart needs no rule: nothing matches it, so it reaches the callback.",
    ),
    example(
      "Trace each call",
      table(
        2,
        "Three calls, decided at three steps.",
        ["Call", "Step", "Result"],
        [
          ["Read the gateway log", "5, allow rule", "runs"],
          ["Read secrets/db.key", "2, deny rule", "denied"],
          ["Restart the service", "6, callback", "engineer asked"],
        ],
      ) +
        `<p class="small">Default mode adds no approval, and no hook or ask rule matches, so steps 1, 3 and 4 pass each call on.</p>`,
      "Trace each call through the order. The assistant reads the gateway log. No hook, no deny rule, no ask rule, and default mode adds no approvals, so the call goes on to the allow rules, and the one for read matches at step five. It runs. Next it tries to read a file in the secrets folder of the working directory. The deny rule matches at step two, so the call is denied, and the callback is never asked. Finally it runs a service restart through the shell. Nothing matches, so at step six the callback shows it to the engineer.",
    ),
    example(
      "A gate, not a wall",
      env(
        "example",
        "Suppose the file tools are blocked from the secrets folder, so the model runs a Python script that opens the file itself.",
        { number: 1 },
      ) +
        `<p>Claude Code's permissions page lists the gap: “A subprocess that reads or writes files indirectly, like a Python or Node script that opens files itself”.</p>` +
        `<p class="small">Our reading: rules are a gate, not a wall. For enforcement by the operating system, use the sandbox.</p>`,
      "One last case, about limits. Suppose the model is blocked from the secrets folder with its file tools, so it writes a short Python script that opens the file itself. The Claude Code permissions page lists this as a gap: in Bash, some commands can still read a denied file, for example a script that opens files itself. Our reading: permission rules are a gate in front of the tools, not a wall around the process. For enforcement by the operating system, the docs point to the sandboxed Bash tool. Part ten returns to containment.",
    ),

    questionSlide({
      id: "sdk5-deny-wins",
      heading: "Deny, allow and bypass",
      stem: "A deny rule blocks reading the secrets folder. A hook returns allow for a read there, and the mode is bypassPermissions. What happens to the call?",
      options: [
        "It runs, because the hook approved it",
        "It runs, because bypassPermissions skips deny rules",
        "It is denied, and canUseTool is not asked",
        "It goes to canUseTool for a decision",
      ],
      answer: 2,
      why: "Deny rules are step 2, before the mode and the allow rules. The docs say the call is denied even in bypassPermissions mode and when a hook returned allow, and canUseTool isn't called.",
      say: "A deny rule blocks reading the secrets folder. A hook returns allow for a read there, and the mode is bypass permissions. What happens to the call? Tap the answer you think is right.",
      teaches: heading("Rules", "Deny wins"),
    }),
    questionSlide({
      id: "sdk5-bypass-unlisted",
      heading: "Only Read is listed",
      stem: "Allowed tools lists only Read, and the mode is bypassPermissions. No deny or ask rule matches. The model calls Bash to restart a service. What happens?",
      options: [
        "It runs without a prompt",
        "It is denied, because Bash is not listed",
        "Your canUseTool callback is asked",
        "It waits for a hook to approve it",
      ],
      answer: 0,
      why: "allowedTools pre-approves what you list; it does not restrict bypassPermissions. Claude Code still approves calls to tools such as Bash, Write and Edit, except for the few actions no mode auto-approves. To block a tool in this mode, add a deny rule.",
      say: "Allowed tools lists only Read, and the mode is bypass permissions. No deny or ask rule matches. The model calls Bash to restart a service. What happens? Tap the answer you think is right.",
      teaches: heading("Rules", "Trap: bypass approves unlisted tools"),
    }),
    questionSlide({
      id: "sdk5-callback-skipped",
      heading: "The check that never runs",
      stem: "You put a never-read-secrets check in your canUseTool callback, and you list Read in allowedTools. The check never runs. Why?",
      options: [
        "canUseTool runs only in plan mode",
        "An allow rule approves the call first",
        "Callbacks are only called for Bash",
        "The callback runs before the allow rules",
      ],
      answer: 1,
      why: "The allow rule approves the call at step 5, and the callback is step 6. Auto-approved tools never reach canUseTool. Put the check in a PreToolUse hook, which runs for those calls too.",
      say: "You put a never read secrets check in your can use tool callback, and you list Read in allowed tools. The check never runs. Why? Tap the answer you think is right.",
      teaches: heading("Rules", "Trap: early approval skips your callback"),
    }),
    questionSlide({
      id: "sdk5-mode-pick",
      heading: "Nobody to answer",
      stem: "A nightly run has no one to answer. Every call that would prompt must be denied at once, without calling canUseTool. Which mode?",
      options: ["bypassPermissions", "default", "auto", "dontAsk"],
      answer: 3,
      why: "dontAsk turns every prompt into a denial without calling canUseTool. default would send the call to the callback, bypassPermissions would approve it, and auto lets a classifier decide.",
      say: "A nightly run has no one to answer. Every call that would prompt must be denied at once, without calling can use tool. Which mode? Tap the answer you think is right.",
      teaches: heading("Rules", "Six modes"),
    }),
    questionSlide({
      id: "sdk5-trace-restart",
      heading: "Where the restart is decided",
      stem: "In default mode the assistant runs a service restart through Bash. No hook, deny rule, ask rule or allow rule matches it. Where is the call decided?",
      options: [
        "Step 2: a deny rule blocks it outright",
        "Step 5: an allow rule approves it",
        "Step 4: the mode approves it at once",
        "Step 6: your callback asks a person",
      ],
      answer: 3,
      why: "Nothing earlier settles it, and default mode adds no approval, so it reaches step 6. The callback shows the call to the engineer, who allows or denies it.",
      say: "In default mode the assistant runs a service restart through Bash. No hook, deny rule, ask rule or allow rule matches it. Where is the call decided? Tap the answer you think is right.",
      teaches: heading("Cases", "Trace each call"),
    }),
  ],
  check: [
    {
      id: "sdk5-c-log-after",
      stem: "A data-pipeline team lets an agent drop old tables. To stay safe, it will review a log of every drop each morning. What does the principle say about that?",
      options: [
        "A capable model makes the check unnecessary",
        "Too late: the check must run before the call",
        "A longer log would catch the drop in time",
      ],
      answer: 1,
      why: "Agents act, and what they read can steer them, so a check has to run before the call. A log written afterwards cannot undo a deletion: it tells you what was lost, and does not stop it.",
      teaches: heading("Principle", "Agents act, so check first"),
    },
    {
      id: "sdk5-c-deny-message",
      stem: "A support bot's canUseTool callback denies a 900 dollar refund, with the message: limit is 500. What does Claude do with that message?",
      options: [
        "Claude sees it, and may adjust its approach",
        "Only the log gets it; Claude never sees it",
        "The run stops, and the message is its result",
        "The callback is called again with the same call",
      ],
      answer: 0,
      why: "The callback returns allow or deny. A deny should carry a message: Claude sees it and may adjust its approach, for example by asking for a smaller refund.",
      teaches: heading("Rules", "A person in the loop"),
    },
    {
      id: "sdk5-c-bare-read",
      stem: "A code-review agent has Read in its allow list, and one deny rule that covers only the keys folder of its working directory. In default mode it reads a key file in a backup folder. What happens?",
      options: [
        "It is denied, because secrets are blocked by default",
        "Your callback is asked, because the file looks sensitive",
        "It runs, because the bare Read allow approves it",
        "It is denied, because that folder is not listed",
      ],
      answer: 2,
      why: "A deny rule covers only the paths it names. A key file anywhere else needs its own rule, or the bare Read allow approves the call at step 5, and the callback is never asked.",
      teaches: heading("Cases", "Three rules for the assistant"),
    },
  ],
};

export default deck;
