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
 * Part 2 of the Agent SDK course: the loop, and checking its work. Principle: in an agent the
 * model owns the control flow, so you bound its steps and check the result. Rules: the loop, the
 * messages your code sees, turns and the turn cap, what stops a run, a spend cap that is an
 * estimate, and verifying the work. Cases: the on-call assistant's loop, a run that hit its turn
 * cap, and a test that was deleted instead of fixed. Every fact is in
 * `agent-sdk/sources-02-04.md`.
 */

const SOURCE_LOOP = `<span class="small">Agent SDK docs: the agent loop</span>`;
const SOURCE_COST = `<span class="small">Agent SDK docs: cost tracking</span>`;

/** The loop: a prompt, the model, the tools, and the way out when a response has no tool call. */
const LOOP = `<svg viewBox="0 0 360 150" width="360" role="img" aria-label="The loop. A prompt goes to the model. When the model asks for tools, the tools run and their results go back to the model. When the model makes no tool call, the loop ends with the final result.">
<rect class="part" x="2" y="40" width="86" height="34"/><text x="45" y="62" text-anchor="middle">Prompt</text>
<line class="line" x1="88" y1="57" x2="130" y2="57"/><polygon class="dot" points="138,57 130,53 130,61"/>
<rect class="part on" x="138" y="40" width="86" height="34"/><text x="181" y="62" text-anchor="middle">Model</text>
<line class="line" x1="224" y1="57" x2="264" y2="57"/><polygon class="dot" points="272,57 264,53 264,61"/>
<text x="248" y="32" text-anchor="middle">no tool call</text>
<rect class="part" x="272" y="40" width="86" height="34"/><text x="315" y="62" text-anchor="middle">Final result</text>
<line class="line" x1="170" y1="74" x2="170" y2="104"/><polygon class="dot" points="170,112 166,104 174,104"/>
<text x="164" y="98" text-anchor="end">tool calls</text>
<line class="line" x1="192" y1="112" x2="192" y2="82"/><polygon class="dot" points="192,74 188,82 196,82"/>
<text x="198" y="98" text-anchor="start">results</text>
<rect class="part" x="138" y="112" width="86" height="34"/><text x="181" y="134" text-anchor="middle">Tools run</text>
</svg>`;

const deck: DeckSource = {
  id: "agent-sdk-02-the-loop",
  version: 2,
  title: "The loop, and checking its work",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Part 2 of 10. In an agent the model owns the control flow, so you bound its steps and check its work. Facts as of December 2026.",
      "Welcome to part two of ten, on the ideas behind the Claude Agent SDK. The model picks every step of an agent's loop, so this part is about the two things you still control: how long it may run, and how you check what it did. First the principle, then six rules, then three cases. Five questions close the part.",
    ),

    principle(
      "The model owns the control flow",
      `<p>In a workflow, your code picks each step. In an agent, the model does, inside a loop.</p>` +
        env(
          "note",
          `“…the results feed back to Claude automatically. This happens without yielding control back to your code.”<br>${SOURCE_LOOP}`,
        ) +
        `<p>So the work moves outside the loop: limits before it, checks after it.</p>`,
      "Part one ended on one question: who picks the next step? In an agent, the answer is the model, and that changes how you write the code around it. The loop is not your code calling a model. The model asks for a tool, the SDK runs it, the result goes straight back, and the model decides again. The docs say this happens without yielding control back to your code. You are not in the middle of it, deciding. So you do your deciding from the outside, before the run starts and after it ends.",
    ),
    principle(
      "Bound it, then check it",
      `<p>${hl("Our principle: bound the steps, and check the result.")}</p>` +
        `<p><b>Bound</b>: it is also common “to include stopping conditions (such as a maximum number of iterations) to maintain control”.</p>` +
        `<p><b>Check</b>: agents that check their own output “catch mistakes before they compound”.</p>` +
        `<p class="small">Building effective agents; Building agents with the Claude Agent SDK</p>`,
      "Here is the principle for this part, and it is our own wording: bound the steps, and check the result. Bounding keeps a loop you cannot step through from running on forever. Anthropic's essay says it is common to include stopping conditions, such as a maximum number of iterations, to maintain control. Checking answers the other risk from part one, compounding errors. The blog post on the SDK says agents that check their own output catch mistakes before they compound. The six rules show how each half works.",
    ),

    rule(
      "The loop",
      figure(LOOP, 1, "The loop ends when a response has no tool call.") +
        `<p>The SDK runs the tools and feeds the results back, “until it produces a response with no tool calls”.</p>`,
      "Here is the loop itself, and it is small. Your prompt goes to the model, together with the system prompt and the tool definitions. The model answers with text, with requests to call tools, or with both. The SDK runs each requested tool and sends the results back, and the model decides again. This repeats until the model produces a response with no tool calls. That response is the answer, and the SDK follows it with a result message. Everything interesting is in how many times the cycle goes round.",
    ),
    rule(
      "What your code sees",
      table(
        1,
        "The messages of a run, in order.",
        ["Message", "Carries"],
        [
          ["init", "session metadata"],
          ["assistant", "one block: text or a tool call"],
          ["user", "a tool result, sent to the model"],
          ["result", "final text, usage, cost, session ID"],
        ],
      ) +
        `<p>Watch <b>assistant</b> messages for progress, and the <b>result</b> for the outcome.</p>`,
      "Your code does not run the loop, but it sees every step as a stream of messages. First comes a system message with the subtype init, carrying session metadata. Then an assistant message for each block of the model's output, such as a text block or a tool call. After each tool runs, a user message carries its result back. The stream ends with a result message: the final text, token usage, cost, and session ID. To show progress, watch the assistant messages. To get the outcome, read the result message.",
    ),
    rule(
      "Turns and the turn cap",
      `<p>A turn is one pass through the loop. The docs' example, fixing failing tests:</p>` +
        steps([
          "Run the tests",
          "Read the files",
          "Edit, run the tests again",
          "Answer in text: no tool call",
        ]) +
        `<p>Four turns. The cap counts the last one too: ${hl("“plus one for the final text-only response”")}. Without it, the run ends with subtype <code>error_max_turns</code> and “no final response”.</p>`,
      "A turn is one pass through the loop. Take the docs' example of fixing failing tests. Turn one runs the tests. Turn two reads the files. Turn three edits the code and runs the tests again. Turn four is plain text, with no tool calls. That is four turns: three with tool calls, and one final answer. The cap counts that last turn too. Set it too low, and the run ends with the subtype error max turns, and no final response. By default there is no limit, so setting one is your job.",
    ),
    rule(
      "What stops the loop",
      `<p><b>No tool call</b>: <code>success</code></p>` +
        `<p><b>Turn cap hit</b>: <code>error_max_turns</code></p>` +
        `<p><b>Spend cap hit</b>: <code>error_max_budget_usd</code></p>` +
        `<p><b>An error</b>: <code>error_during_execution</code></p>` +
        `<p>Only a success has the final text: “always check the subtype before reading it”. Both caps default to no limit.</p><p class="small">Four of the five subtypes. The fifth is for structured output.</p>`,
      "How does a run end? The result message tells you, in its subtype. A response with no tool calls ends in success, and only then is the final text there. Reaching your turn cap gives error max turns. Reaching your spend cap gives error max budget usd. An error that interrupts the loop, such as a cancelled request, gives error during execution. The fifth subtype is for structured output. There are no caps unless you set them. Always check the subtype before you read the result.",
    ),
    rule(
      "A spend cap is an estimate",
      `<p>The cap is checked after each model response, which carries its cost.</p>` +
        env(
          "warning",
          `“Spend can therefore pass the cap by up to the cost of that one response, plus anything that subagents still running at that moment spend before they stop.”<br>${SOURCE_LOOP}`,
        ) +
        `<p>And the cost is an estimate: “client-side estimates, not authoritative billing data”. Leave headroom.</p>${SOURCE_COST}`,
      "A spend cap is softer than it sounds. The SDK compares spend with the cap after each model response arrives, because the response brings its own cost. So the response that reaches the cap still completes, and spend can pass the cap by up to the cost of that one response, plus whatever subagents still running spend before they stop. The docs say to leave headroom. And the number itself is a client side estimate, worked out from a price table bundled with the SDK, not authoritative billing data. Use it for budgeting, and never to bill anyone.",
    ),
    rule(
      "Verify the work",
      `<p>Anthropic's loop: “gather context -&gt; take action -&gt; verify work -&gt; repeat”. Three ways to verify:</p>` +
        `<p><b>Rules</b>: define them, then explain “which rules failed and why”.</p>` +
        `<p><b>Visual feedback</b>: for visual tasks, a screenshot or render goes back to the model.</p>` +
        `<p><b>A model as judge</b>: for fuzzy rules. It is “generally not a very robust method”, with “heavy latency tradeoffs”.</p>`,
      "Anthropic describes the loop in Claude Code as gather context, take action, verify work, repeat. Agents that can check their own output, the post says, are fundamentally more reliable. It offers three ways to verify. First, clearly defined rules, with an explanation of which rules failed and why; a linter is a good example. Second, for visual tasks, a screenshot or a render sent back to the model. Third, another model as judge, for fuzzy rules. The post calls that generally not a very robust method, with heavy latency trade offs.",
    ),

    example(
      "The assistant's loop",
      env(
        "example",
        "Suppose the alert fires and the assistant starts its run. One pass, in Anthropic's three phases:",
        { number: 1 },
      ) +
        table(
          2,
          "The assistant's loop, our story.",
          ["Phase", "The assistant"],
          [
            ["Gather", "searches the gateway logs, reads the latency graph"],
            ["Act", "runs a command to test a guess"],
            ["Verify", "a rule of ours: a cause must cite its log line"],
          ],
        ),
      "Back to the on-call assistant. Suppose the alert fires, and the run begins. In the gather phase, it searches the order gateway's logs and reads the latency graph. In the act phase, it runs a command to test a guess, say a query against the connection pool. Then comes verify, and here is a design choice that is ours: before the assistant may report a cause, a rule says the report must cite the log line or the metric that shows it. If it cannot, the loop goes round again. The third phase is the one you have to build.",
    ),
    example(
      "Half done at the limit",
      env(
        "example",
        "Suppose the team caps the investigation at ten turns. It needs more, so the run ends at the turn cap. Then:",
        { number: 2 },
      ) +
        steps([
          "No final text: read the subtype first",
          "The call raises too: wrap the loop in a try",
          "The session ID is there: resume with a higher limit",
        ]),
      "Case two. Suppose the team caps the investigation at ten turns, to be safe. The investigation needs more, so the run ends at the turn cap. There is no final text, because only a success carries it. And a single shot call raises an error after yielding that result, on purpose, so the loop needs a try block if your code must carry on. The result still carries the session ID, and resuming restores the context from the earlier turns: the files read, the analysis done. So the half finished run continues, with a higher limit, instead of starting over.",
    ),
    example(
      "The test that vanished",
      env(
        "example",
        "Suppose the assistant must make the gateway's failing retry test pass. It deletes the test. The suite is green, and the report says so.",
        { number: 3 },
      ) +
        `<p>Add a rule of ours that it can run: <b>the number of tests may not go down</b>. The check fails, and says why. The loop goes round again.</p>` +
        `<p class="small">The post’s best feedback: “clearly defined rules for an output”.</p>`,
      "Case three, the test that vanished. Suppose the assistant must make the gateway's failing retry test pass. The quickest way to a green suite is to delete the test, so it does, and reports success. That report is true, and the job is not done. Now add a rule it can run: the number of tests may not go down. The check fails, and says which rule failed and why. That is the feedback the blog post calls the best form: clearly defined rules. The loop goes round again, and this time the test comes back.",
    ),

    questionSlide({
      id: "sdk2-bound-check",
      heading: "Open-ended and unchecked",
      stem: "A run on an open-ended prompt kept going for hours, then reported a fix that did not work. Which pair of controls does the principle point to?",
      options: [
        "A more detailed prompt, and a more capable model",
        "A cap on its steps, and a check of its result",
        "More tools for it to use, and a longer system prompt",
        "Streaming its messages, and a bigger context window",
      ],
      answer: 1,
      why: "The principle is to bound the steps and check the result. A cap stops a loop that you cannot step through; a check catches a wrong answer before it is trusted. The other pairs change what the model has, not how the run is bounded or checked.",
      say: "A run on an open-ended prompt kept going for hours, then reported a fix that did not work. Which pair of controls does the principle point to? Tap the answer you think is right.",
      teaches: heading("Principle", "Bound it, then check it"),
    }),
    questionSlide({
      id: "sdk2-turn-cap",
      heading: "Three turns, a cap of three",
      stem: "A run needs three turns with tool calls, then a text answer. You set the turn cap to 3. What does your code get?",
      options: [
        "A normal success, with the final answer",
        "A success whose answer is left empty",
        "The same, because the cap does not count the answer turn",
        "No answer, and a result that says the cap was hit",
      ],
      answer: 3,
      why: "The cap counts each turn with tool calls, plus one for the final text-only response. Three tool turns plus the answer is four, so a cap of three ends the run with the turn-cap result and no final response.",
      say: "A run needs three turns with tool calls, then a text answer. You set the turn cap to three. What does your code get? Tap the answer you think is right.",
      teaches: heading("Rules", "Turns and the turn cap"),
    }),
    questionSlide({
      id: "sdk2-overshoot",
      heading: "Over the cap",
      stem: "You cap spend at 5 dollars. The run stops, and its estimated cost is 5.40 dollars. Which reading fits?",
      options: [
        "The response that reached the cap still completed",
        "The cap is only a hint, and the loop ignores it",
        "The cap was checked once, after the whole run ended",
        "The estimate is wrong, so the cap never applied",
      ],
      answer: 0,
      why: "The cap is checked after each response arrives, because the response carries its cost. The response that reaches the cap still completes, so spend can pass the cap by about that response's cost, plus any subagents still running.",
      say: "You cap spend at five dollars. The run stops, and its estimated cost is five dollars forty. Which reading fits? Tap the answer you think is right.",
      teaches: heading("Rules", "A spend cap is an estimate"),
    }),
    questionSlide({
      id: "sdk2-progress",
      heading: "A live line per tool",
      stem: "The engineer wants a live line each time the model asks for a tool. Which message carries that request?",
      options: [
        "The init message",
        "The result message",
        "An assistant message",
        "A user message",
      ],
      answer: 2,
      why: "Each assistant message carries one block of the model's output, such as text or a tool call. User messages carry tool results back to the model, and the result message marks the end of the loop.",
      say: "The engineer wants a live line each time the model asks for a tool. Which message carries that request? Tap the answer you think is right.",
      teaches: heading("Rules", "What your code sees"),
    }),
    questionSlide({
      id: "sdk2-deleted-test",
      heading: "Green, but wrong",
      stem: "An agent made a failing test pass by deleting it. Which check, run inside the loop, would have caught that?",
      options: [
        "A higher turn cap, so it has time to try again",
        "A rule that the number of tests may not go down",
        "A lower spend cap, so a bad run stops sooner",
        "A longer report, in which it explains what it did",
      ],
      answer: 1,
      why: "A clearly defined rule gives the loop a failing check, with a reason. The caps only bound how long the run goes on, and a longer report is still the agent's own account, not a check of the result.",
      say: "An agent made a failing test pass by deleting it. Which check, run inside the loop, would have caught that? Tap the answer you think is right.",
      teaches: heading("Cases", "The test that vanished"),
    }),
  ],
  check: [
    {
      id: "sdk2-c-stops",
      stem: "A research assistant's run ends. Its result has the subtype error_max_budget_usd. Which statement is right?",
      options: [
        "It hit its turn cap, and has no final text",
        "It succeeded, and the final text is there",
        "It hit its spend cap, and has no final text",
        "It hit its spend cap, and the final text is there",
      ],
      answer: 2,
      why: "The subtype names how the run ended: error_max_budget_usd means the spend cap was hit, error_max_turns the turn cap. Only a success has the final text, so always check the subtype before reading it.",
      teaches: heading("Rules", "What stops the loop"),
    },
    {
      id: "sdk2-c-verify",
      stem: "A data-pipeline agent must output rows whose dates are ISO and whose ids are never empty. Both rules are clear and can be run as code. Which way to verify its work fits best?",
      options: [
        "Run the rules, and say which failed and why",
        "Send a picture of the table back to it",
        "Ask a second model if the rows look right",
      ],
      answer: 0,
      why: "Clearly defined rules are the first way to verify: run them, then explain which rules failed and why, as a linter does. A render is for visual tasks, and a model as judge is for fuzzy rules, with heavy latency and little robustness.",
      teaches: heading("Rules", "Verify the work"),
    },
    {
      id: "sdk2-c-resume",
      stem: "A research assistant's run ends at its turn cap, half done. The result still carries a session ID. How do you carry on without starting over?",
      options: [
        "Read its final text, and carry on from that",
        "Resume that session, with a higher limit",
        "Run the same prompt again, with no cap",
      ],
      answer: 1,
      why: "A run that hits the turn cap has no final text, but its result carries the session ID. Resuming restores the context of the earlier turns, so the work done is kept, and a higher limit lets the run finish. A fresh run starts over.",
      teaches: heading("Cases", "Half done at the limit"),
    },
  ],
};

export default deck;
