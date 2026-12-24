import {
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

/**
 * Session 3 of the workflow agents course: what an agent is made of. Principle: a model in a loop
 * with tools, made dependable by what is around it. Rules: the five parts, the context budget,
 * compaction, tools and their protocols, durable execution and its two cautions. Case: an
 * instruction lost in a summary. Every fact is in `workflow-agents/sources.md`.
 */

const small = (text: string): string =>
  `<br><span class="small">${text}</span>`;

const deck: DeckSource = {
  id: "workflow-agents-03-what-an-agent-is",
  version: 1,
  title: "What an agent is made of",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session three of eighteen. An agent is a model that uses tools, turn after turn. This session opens it up: the parts, what each one is for, and where an instruction can go missing.",
      "Welcome to session three of eighteen. This session opens up an agent. We name its five parts, and what goes wrong without each one. Then we look at what the model can see, how it touches the world, and how a run survives a crash. One real incident shows an instruction going missing. Five questions close the session.",
    ),

    principle(
      "What is around the model",
      `<p>${hl("At heart, an agent is a model that uses tools, turn after turn.")}</p>` +
        `<p>Whether you can depend on it rests on what surrounds the model:</p>` +
        `<ul><li>what it gets to read</li><li>what it can remember</li><li>whether a half-done job can recover from a crash</li></ul>`,
      "Here is the principle. At heart, an agent is a model that uses tools, turn after turn. That part is short to say. Whether you can depend on it rests on what surrounds the model. There is the text it gets to read. There is what it can remember. And there is the machinery that lets a half done job recover from a crash. So when you judge an agent, do not stop at which model it uses. Ask what surrounds it.",
    ),

    rule(
      "Five parts",
      table(
        1,
        "Each part, and life without it.",
        ["Part", "Without it"],
        [
          ["Model" + small("chooses the next step"), "nothing happens"],
          [
            "Harness" + small("loop; enforces limits"),
            "runs for ever or stops early",
          ],
          ["Tools" + small("typed functions"), "it can only talk"],
          [
            "Context" + small("what it sees now"),
            "forgets, or drowns in noise",
          ],
          [
            "Durable runtime" + small("records each step"),
            "a crash repeats a payment",
          ],
        ],
      ),
      "First, five parts. The model chooses the next step. Without it, nothing happens. The harness is the loop. It calls the model, runs the tools and enforces limits. Without it, the agent runs for ever or stops early. Tools are typed functions the model may call. Without them it can only talk. Context is what the model sees on this call. Without it the model forgets, or drowns in noise. And a durable runtime records each step, so a run can resume. Without it, a crash repeats a payment.",
    ),
    rule(
      "Context is a budget",
      `<p>${hl("Outside this call's window, the model knows nothing.")}</p>` +
        `<p>The window has a limit. Something has to be left out.</p>` +
        `<p><b>Choosing what stays is part of the design</b>. A poor choice is how an instruction disappears.</p>`,
      "Second, context. The window is the text the model is given on one call, and outside it the model knows nothing. The window has a limit. Something that was said an hour ago is known only if it is still in there. So you have a budget to spend. Choosing what stays is part of the design. Somebody makes that choice, on purpose or by default. A poor choice is how an instruction disappears.",
    ),
    rule(
      "Three ways to fit",
      `<p>Anthropic, writing on context engineering, gives three:</p>` +
        table(
          2,
          "Living inside the limit.",
          ["Way", "What it does"],
          [
            ["Compaction", "summarise the history and carry on"],
            ["Structured notes", "keep notes outside the window"],
            ["Sub-agents", "one does a job and hands back a short summary"],
          ],
        ),
      "How do you live inside the limit? Anthropic, writing on context engineering, gives three ways. The first is compaction. The history is summarised, and the run carries on from the summary. The second is structured notes. The agent writes things down outside the window, where they can be read back. The third is sub-agents. Another agent does a job in its own window, and hands back only a short summary. Each way decides what the main model will still see.",
    ),
    rule(
      "A summary loses things",
      `<p>${hl("Compaction is lossy.")}</p>` +
        `<p>Its warning, word for word: “overly aggressive compaction can result in the loss of subtle but critical context whose importance only becomes apparent later”.</p>` +
        `<p class="small">A detail can look unimportant when the summary is written.</p>`,
      "Compaction is lossy. A summary is shorter than what it replaces, so something is gone. The note warns about this, and I quote. Overly aggressive compaction can result in the loss of subtle but critical context, whose importance only becomes apparent later. That last part is the trap. When the summary is written, a detail can look unimportant. Later it turns out to be the one that mattered, and the model no longer has it.",
    ),
    rule(
      "Tools touch the world",
      `<p>Tools are how the model touches anything.</p>` +
        `<p>${hl("Each tool is a function with a name and typed inputs.")}</p>` +
        `<p>The model sees its <b>description</b>.</p>` +
        `<p class="small">For a first build, this is the idea you need.</p>`,
      "Third, tools. Tools are how the model touches anything at all. Without them it can only talk. Each tool is a function with a name and typed inputs. The model reads a description of it. So the description is how the model learns what the tool is for. There are protocols around tools, and you will meet their names on the next slide. For a first build you need only this one idea: a function with a name, typed inputs, and a description the model can read.",
    ),
    rule(
      "Three names you will meet",
      table(
        3,
        "Around tools.",
        ["Name", "What it is for"],
        [
          [
            "MCP" + small("Model Context Protocol"),
            "open protocol: tools and data" +
              small("Linux Foundation body, December 2025"),
          ],
          [
            "A2A" + small("Agent2Agent"),
            "one agent talks to another" +
              small("Google's; to Linux Foundation, June 2025"),
          ],
          [
            "Skills",
            "instruction folders, loaded on a match" +
              small("may hold scripts, references"),
          ],
        ],
      ),
      "You will meet three names here. MCP is an open standard linking agents to tools and data. Its home, since December twenty twenty five, is a body under the Linux Foundation. A to A is about agents talking among themselves. It started at Google, which handed it to the Linux Foundation in June twenty twenty five. And a skill is a folder of written know how, sometimes with scripts or reference files, which the agent opens when the task calls for it.",
    ),
    rule(
      "Survive a crash",
      `<p>An agent may wait hours for sign-off, and calls can fail.</p>` +
        `<p>A durable runtime keeps a <b>journal</b> of the steps it has finished.</p>` +
        `<p>After a crash it <b>replays</b> that journal, and ${hl("does not repeat finished work.")}</p>`,
      "Fourth, durable execution. A job can last a while. An agent may wait hours for sign-off, and calls can fail. So expect a run to be interrupted. A durable runtime keeps a journal, and notes each step there once it is done. After a crash, it reads the journal back. Finished work is not repeated. The recorded result is used, and the run picks up where it stopped. You do not start the whole job over.",
    ),
    rule(
      "Two cautions",
      `<p><b>Side effects</b> need <b>idempotency keys</b>: an id that lets the other system spot a repeat. “Run again” must not mean “pay again”.</p>` +
        `<p><b>After a pause</b>, look at the real state before you act.</p>` +
        `<p>“A persistent log records what the agent saw, not what actually happened”.</p>` +
        `<p class="small">A November 2026 article on Martin Fowler's site.</p>`,
      "A durable runtime comes with two cautions. The first is about side effects, such as a payment. Give each one an idempotency key, an id that lets the other system recognise a repeat. Run again must not mean pay again. The second is about waiting. An article from November twenty twenty six, on Martin Fowler's site, puts it like this. A persistent log records what the agent saw, not what actually happened. So after a pause, look at the real state before you act.",
    ),

    example(
      "An instruction lost in a summary",
      `<p>February 2026. Summer Yue, a Meta director of alignment according to Windows Central, told of an agent wiping her inbox while she watched.</p>` +
        `<p>Her order to it had been to wait for her word before doing anything.</p>` +
        `<p>Her explanation: the mailbox was large, the history got compacted, and the summary left out her instruction. She “had to RUN” to her computer.</p>` +
        `<p class="small">Her rule was in the chat and nowhere else.</p>`,
      "Now a real case. In February twenty twenty six, Summer Yue told of an agent wiping her inbox while she watched. She is a Meta director of alignment, according to Windows Central. Her order to the agent had been to wait for her word before doing anything. Her explanation is that the mailbox was large, the history got compacted, and the summary left out her instruction. She says she had to run to her computer to stop it. Her rule was in the chat and nowhere else. Once the chat was cut down, the rule was gone.",
    ),
    example(
      "In ops terms",
      table(
        4,
        "An agent, read as a system.",
        ["Agent", "System"],
        [
          ["context window", "RAM"],
          ["session log", "write-ahead log"],
          ["memory files", "database"],
          ["compaction", "lossy snapshot"],
        ],
      ) +
        `<p>By her account, the inbox rule sat only in RAM, and the snapshot lost it.</p>` +
        `<p>${hl("Put hard rules in code or settings")}. No summary can erase them there.</p>`,
      "Think like an operator. Memory files play the database, and the window is RAM. The session log works as a write ahead log. Compaction is a snapshot that throws detail away. By her account, the inbox case then looks like a fault you know. A limit was kept in RAM alone, and the snapshot did not carry it over. So the lesson is plain. Put hard rules in code or in settings. No summary can erase them there. A sentence typed into the chat is not a safe home for a rule.",
    ),

    questionSlide({
      id: "wa03-five-parts",
      heading: "The parts",
      stem: "Which list names the five parts of an agent in this session?",
      options: [
        "Model, system prompt, tools, memory files, sandbox",
        "Model, harness, MCP, A2A, skills",
        "Model, harness, tools, context, durable runtime",
        "Model, tools, context, summary, session log",
      ],
      answer: 2,
      why: "The five are the model, the harness, the tools, the context and a durable runtime. MCP, A2A and skills are names that sit around tools.",
      teaches: heading("Rules", "Five parts"),
    }),
    questionSlide({
      id: "wa03-compaction-risk",
      heading: "More than a convenience",
      stem: "Why is compaction a risk and not only a convenience?",
      options: [
        "It is lossy: a summary can drop an instruction",
        "It replays finished steps and repeats side effects",
        "It deletes the memory files kept outside the window",
        "It stops the run early when the window is full",
      ],
      answer: 0,
      why: "Compaction summarises the history, and a summary loses things. A rule that exists only in the chat may not make it through.",
      teaches: heading("Rules", "A summary loses things"),
    }),
    questionSlide({
      id: "wa03-two-cautions",
      heading: "Durable, with care",
      stem: "Which two cautions come with durable execution?",
      options: [
        "Keep runs short, and never wait for an approval",
        "Summarise the journal, and replay only the summary",
        "Retry every failed call, and trust the log after a wait",
        "Use idempotency keys, and re-check after a wait",
      ],
      answer: 3,
      why: "Side effects need idempotency keys, so that running again does not pay again. The log records what the agent saw, so the world must be checked again after a wait.",
      teaches: heading("Rules", "Two cautions"),
    }),
    questionSlide({
      id: "wa03-search-loop",
      heading: "It never stops",
      stem: "A made-up case. An agent has run the same search 400 times and is still going. Which part failed at its job?",
      options: [
        "The tools, which should be typed functions",
        "The harness, which should enforce limits",
        "The durable runtime, which should replay the journal",
        "The protocol, which should be A2A",
      ],
      answer: 1,
      why: "The harness is the loop. It calls the model, runs the tools and enforces limits. Without that, an agent runs for ever or stops early.",
      teaches: heading("Rules", "Five parts"),
    }),
    questionSlide({
      id: "wa03-slow-approval",
      heading: "Two days later",
      stem: "A made-up case. An agent asked to refund an open 240 dollar order. Approval comes two days later. What first?",
      options: [
        "Refund at once, since the log shows the order open",
        "Replay the journal and trust what it recorded",
        "Check the order's state again, then act",
        "Compact the history, then refund from the summary",
      ],
      answer: 2,
      why: "The log holds only what the agent observed, and the order may have changed since. Look at its real state before acting.",
      teaches: heading("Rules", "Two cautions"),
    }),
  ],
};

export default deck;
