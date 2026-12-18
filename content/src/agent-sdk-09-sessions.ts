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
 * Part 9 of the Agent SDK course: sessions, state and output. Principle: know what persists and
 * what can be undone before the agent acts. Rules: continue, resume and fork; where a session
 * lives; one message or a stream; structured output and checking it; and what a file rewind
 * undoes. Cases: the morning after, two forks in one directory, and a shell command that no
 * rewind undoes. Every fact is in `agent-sdk/sources-08-10.md`.
 */

const SOURCE_SES = `<span class="small">Agent SDK docs, Work with sessions</span>`;
const SOURCE_OUT = `<span class="small">Agent SDK docs, Get structured output from agents</span>`;
const SOURCE_CHK = `<span class="small">Agent SDK docs, Rewind file changes with checkpointing</span>`;

/** The one snippet of the part: the shape of a request for structured output. */
const OUTPUT_FORMAT = code(`outputFormat: {
  type: "json_schema",
  schema: {
    type: "object",
    properties: {
      cause: { type: "string" },
      safe_to_restart: { type: "boolean" },
    },
    required: ["cause"],
  },
}`);

const deck: DeckSource = {
  id: "agent-sdk-09-sessions",
  version: 2,
  title: "Sessions, state and output",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Part 9 of 10. Sessions, state and output: know what persists and what can be undone before the agent acts. Facts as of December 2026.",
      "Welcome to part nine of ten. The on-call assistant can now investigate, and delegate. This part is about what it leaves behind: the conversation it keeps, the files it changes, and the answer your code reads. First the principle, then the rules for sessions, input, structured output and rewinding files. Three cases follow, from the morning after the incident. Five questions close the part.",
    ),

    principle(
      "Two things persist, separately",
      `<p>A session is the conversation: “your prompt, every tool call the agent made, every tool result, and every response”. The SDK writes it to disk automatically.</p>` +
        env(
          "note",
          `“Sessions persist the conversation, not the filesystem.”<br>${SOURCE_SES}`,
        ) +
        `<p>Files have their own safety net, and it covers only some changes.</p>`,
      "Think of what an agent leaves behind. First, the conversation. A session is the history the SDK accumulates while the agent works: your prompt, every tool call, every tool result, every response. The SDK writes it to disk automatically, so you can come back to it later. But the docs are blunt. Sessions persist the conversation, not the filesystem. The files are a separate problem, with a separate tool, file checkpointing, and that tool covers only some kinds of change. So there are two safety nets, one for each kind of state, and neither covers everything the agent can touch.",
    ),
    principle(
      "Know before it acts",
      env(
        "warning",
        `“rewindFiles() doesn't undo what sed -i or another Bash command did to a file”, with one exception.<br>${SOURCE_CHK}`,
      ) +
        `<p>${hl("Our principle: before the agent acts, know what persists and what can be undone.")}</p>` +
        `<p class="small">Our guidance: put a permission rule or a git commit in front of what no rewind covers.</p>`,
      "Here is the principle. Before the agent acts, know what persists, and what can be undone. The docs give a sharp example. Rewinding files does not undo what a sed command, or another shell command, did to a file, unless a tool like Write or Edit had modified that file in the main conversation. So the rewind you are counting on may cover less than you think. Decide before the run which actions have a way back. For the ones that do not, put a permission rule or a git commit in front of them.",
    ),

    rule(
      "Continue, resume, fork",
      table(
        1,
        "Three ways back into a session.",
        ["Option", "Which session"],
        [
          ["Continue", "the most recent in this directory"],
          ["Resume", "the one whose ID you pass"],
          ["Fork", "a new one, with a copy of the history"],
        ],
      ) +
        `<p>With a fork, “The original stays unchanged.” The ID is on every result message.</p>` +
        SOURCE_SES,
      "Three words to keep apart. Continue and resume both pick up an existing session and add to it. Continue finds the most recent session in the current directory, so you track nothing, which suits an app that runs one conversation at a time. Resume takes a specific session ID, so you track the ID. You need that when you have several sessions, or want one that is not the latest. The ID comes on every result message. Fork is different. It creates a new session that starts with a copy of the history, and the original stays unchanged.",
    ),
    rule(
      "Where a session lives",
      `<p>On disk, on the machine that ran the agent: “Session files are local to the machine that created them.”</p>` +
        `<p>To resume on another host:</p>` +
        steps([
          "Attach a session store, which mirrors transcripts to your backend",
          "Or move the session file yourself",
          "Or start fresh and pass in the results you need",
        ]) +
        `<p class="small">The last is “often more robust than shipping transcript files around”.</p>`,
      "Where does a session live? On disk, as a file, on the machine that created it. The docs are explicit: session files are local to the machine that created them. That matters for containers, CI workers and serverless functions. To resume on another host you have three options. Attach a session store, so the SDK mirrors transcripts to your own backend. Or move the session file yourself. Or skip resuming altogether: capture the results you need, as application state, and pass them into a fresh session's prompt. The docs say that is often more robust than shipping transcript files around.",
    ),
    rule(
      "One message, or a stream",
      `<p><b>Single-shot</b>: one prompt string. “The call ends after Claude answers it.” It fits one task, such as a serverless function.</p>` +
        `<p><b>Streaming input</b>: keeps the session open for more messages. It fits a chat interface.</p>` +
        `<p>Streaming also lets you attach images, interrupt a response, or switch the model or permission mode.</p>` +
        SOURCE_SES.replace(
          "Work with sessions",
          "Send messages to a running agent",
        ),
      "How does your code talk to a running agent? Two ways. A single shot call passes one prompt string, and the call ends after Claude answers. That fits one task, like a serverless function. Streaming input keeps the session open, so your application can send more than one message while it runs. It fits a chat interface, and it is the way to attach images, to interrupt a response, or to switch the model or the permission mode in mid session. One timing detail: a message sent during tool calls reaches Claude only after those tool calls finish.",
    ),
    rule(
      "A program reads the answer",
      OUTPUT_FORMAT +
        `<p>The result message then carries <b>structured_output</b>, “validated data matching your schema”. The SDK validates it, “re-prompting on mismatch”.</p>` +
        SOURCE_OUT,
      "When a program, not a person, reads the answer, free form text is the wrong output. The docs put it this way: agents return free form text by default, which works for chat, but not when you need to use the output programmatically. So you give the SDK a JSON Schema, in the output format option. The agent can use any tools it needs along the way, and the result message carries a structured output field with validated data matching your schema. The SDK validates against the schema, and re prompts the agent when the output does not match.",
    ),
    rule(
      "Success is not an answer",
      env(
        "warning",
        `“A success subtype doesn't by itself mean the run produced an answer.”<br>${SOURCE_OUT}`,
      ) +
        `<p>Treat a result as a failure when:</p>` +
        steps(["is_error is true", "structured_output is absent"]) +
        `<p>Past the retry limit, “the result is an error instead of structured data”.</p>`,
      "A program that reads the answer must check it first. The docs warn that a success subtype doesn't by itself mean the run produced an answer. Treat a result as a failure when its is error flag is true, for example when the last model request ended in an API error or a refusal. Treat it as a failure, too, when the structured output is absent. And if the SDK cannot get valid output within its retry limit, the result is an error instead of structured data.",
    ),
    rule(
      "What a rewind undoes",
      table(
        2,
        "Is it undone by a rewind?",
        ["Change", "Undone?"],
        [
          ["Files made or changed by Write, Edit, NotebookEdit", "Yes"],
          ["A Bash command's changes", "No*"],
          ["A subagent's edits", "No*"],
          ["Directories made, moved or removed", "No"],
          ["Remote or network files", "Not tracked"],
          ["The conversation", "No"],
        ],
      ) +
        `<p class="small">* Only in files the main conversation already edited with Write or Edit. Edits from a foreground skill with context: fork are tracked.</p>` +
        SOURCE_CHK,
      "File checkpointing is the second safety net, and it is narrow. When you enable it, the SDK backs up a file before the Write, Edit or NotebookEdit tool changes it. A rewind deletes the files the agent created and restores the ones it modified. It does not rewind the conversation. It does not undo a Bash command, or a subagent's edits, except in files the main conversation had already edited with Write or Edit. A foreground skill that forks is tracked. Directory changes are not undone, and remote or network files are not tracked.",
    ),

    example(
      "The next morning",
      env(
        "example",
        "Suppose the investigation stopped at 4 a.m. at its turn limit, half done. The code kept the session ID from the result.",
        { number: 1 },
      ) +
        steps([
          "At 8 a.m. the engineer resumes that ID, with a higher limit",
          "The agent keeps the files it read, the analysis, the decisions",
          "If the container is gone, so is the file, unless a store mirrored it",
        ]),
      "First case, the morning after. Suppose the investigation stopped at four in the morning, because the agent reached its turn limit with the work half done. The code saved the session ID from the result message. At eight, the engineer resumes that session with a higher limit, and the agent has full context: the files it already read, the analysis it already performed, the decisions it already made. One caution. The session file lives on the machine that ran the agent. If the container was replaced overnight, the file went with it, unless a session store had mirrored the transcript.",
    ),
    example(
      "Two fixes, one directory",
      env(
        "example",
        "Suppose the cause is found, with two possible fixes: roll back the release, or raise a pool limit. The team forks the session once for each.",
        { number: 2 },
      ) +
        `<p>Forking “branches the conversation history, not the filesystem.” If both forks edit files, “those changes are real and visible to any session working in the same directory”.</p>` +
        `<p class="small">Our guidance: let each fork propose its fix, and edit once, after the choice.</p>`,
      "Second case. Suppose the cause is found, and there are two possible fixes: roll back the release, or raise a connection pool limit. The team forks the session once for each, so each fork starts with a copy of the investigation, and the original stays unchanged. The histories are independent. But the docs say forking branches the conversation history, not the filesystem. If both forks edit files in the same directory, those changes are real, and visible to every session working there. Our guidance: let each fork propose its fix, and make the edit once, after the choice.",
    ),
    example(
      "A shell command no rewind undoes",
      env(
        "example",
        "Suppose checkpointing is on. The agent edits the gateway config with Edit, then runs sed -i on a second file and deletes a stale folder.",
        { number: 3 },
      ) +
        `<p>A rewind brings back the config. The sed change stays. So does the missing folder.</p>` +
        `<p class="small">Our guidance: gate such commands with a permission rule, and commit to git first.</p>`,
      "Third case, the one that surprises people. Suppose file checkpointing is on, and the agent edits the gateway configuration with the Edit tool. Then it runs a sed command on a second file that the main conversation never edited, and deletes a stale folder. The engineer rewinds. The configuration comes back. The sed change does not, because rewinding doesn't undo what a Bash command did, unless Write or Edit had modified that file. And the folder stays deleted, because directories are not undone. For the rest, use git, and gate such commands with a permission rule.",
    ),

    questionSlide({
      id: "sdk9-resume-by-id",
      heading: "Back to my session",
      stem: "An engineer must return to their own incident session, which is not the most recent one in the directory. Which option does that?",
      options: [
        "Continue, which finds the most recent session",
        "Resume, with the session ID that was kept",
        "Fork the most recent session into a new copy",
        "A new query, with the notes pasted in",
      ],
      answer: 1,
      why: "Resume takes a specific session ID, so it is how you return to a session that is not the most recent. Continue would find the latest one, and a fork starts a new session from a copy.",
      say: "An engineer must return to their own incident session, which is not the most recent one in the directory. Which option does that? Tap the answer you think is right.",
      teaches: heading("Rules", "Continue, resume, fork"),
    }),
    questionSlide({
      id: "sdk9-new-host",
      heading: "The container is gone",
      stem: "The team attached a session store to the assistant. The container that ran last night's investigation was replaced, and the session file lived only inside it. What lets a new container resume that session?",
      options: [
        "Resume by session ID alone, with no store attached",
        "Continue, which looks on the new container's own disk",
        "Nothing can be done once the local file is lost",
        "Resume by session ID, with the same store attached",
      ],
      answer: 3,
      why: "A session store mirrors transcripts to your own backend, so another host can resume them. The ID alone does not help: the session file still needs to exist on the machine that resumes, and continue only looks on local disk.",
      say: "The team attached a session store to the assistant. The container that ran last night's investigation was replaced, and the session file lived only inside it. What lets a new container resume that session? Tap the answer you think is right.",
      teaches: heading("Rules", "Where a session lives"),
    }),
    questionSlide({
      id: "sdk9-success-no-answer",
      heading: "Success, but no answer",
      stem: "A run asked for structured output ends with the result subtype success, but no structured answer is attached. What should your code do?",
      options: [
        "Treat it as a failure, not an answer",
        "Trust success, and read the last assistant message instead",
        "Resume the session with an empty prompt",
        "Rewind the files and run it again",
      ],
      answer: 0,
      why: "A success subtype doesn't by itself mean the run produced an answer. A result with no structured output is a failure to handle, not data to use.",
      say: "A run asked for structured output ends with the result subtype success, but no structured answer is attached. What should your code do? Tap the answer you think is right.",
      teaches: heading("Rules", "Success is not an answer"),
    }),
    questionSlide({
      id: "sdk9-rewind",
      heading: "After the rewind",
      stem: "Checkpointing is on. The agent creates report.md and edits notes.md, both with Write or Edit tools. A subagent edits config.yml, which the main conversation never edited. After a rewind, what is true?",
      options: [
        "All three files are restored, and the conversation is kept",
        "report.md stays, and the other two are restored",
        "report.md is deleted, notes.md is restored, config.yml stays",
        "Only notes.md is restored, and the conversation is rewound too",
      ],
      answer: 2,
      why: "A rewind deletes files the agent created and restores the ones it modified with these tools. A subagent's edits are not undone, except in files the main conversation had already edited. The conversation is never rewound.",
      say: "Checkpointing is on. The agent creates report dot m d and edits notes dot m d, both with Write or Edit tools. A subagent edits config dot y m l, which the main conversation never edited. After a rewind, what is true? Tap the answer you think is right.",
      teaches: heading("Rules", "What a rewind undoes"),
    }),
    questionSlide({
      id: "sdk9-fork-files",
      heading: "Two forks, one folder",
      stem: "The team forks the incident session twice, to try two fixes. Both forks edit files in the same directory. What is true of those edits?",
      options: [
        "Each fork edits only its own private copy of the files",
        "The edits are real, visible to every session there",
        "The original session undoes them as soon as it resumes",
      ],
      answer: 1,
      why: "A fork branches the conversation history, not the filesystem. Edits a forked agent makes are real and visible to any session working in the same directory.",
      say: "The team forks the incident session twice, to try two fixes. Both forks edit files in the same directory. What is true of those edits? Tap the answer you think is right.",
      teaches: heading("Cases", "Two fixes, one directory"),
    }),
  ],
  check: [
    {
      id: "sdk9-c-persist",
      stem: "A data-pipeline agent wrote report files during a session. Someone deletes those files, then resumes the session by its ID. What does the resumed session bring back?",
      options: [
        "Both the conversation and the files",
        "The deleted files, but not the conversation",
        "The conversation, but not the deleted files",
        "Neither the conversation nor the files",
      ],
      answer: 2,
      why: "A session is the conversation: prompts, tool calls, tool results and responses. Sessions persist the conversation, not the filesystem. Files have their own safety net, checkpointing, and it covers only some changes.",
      teaches: heading("Principle", "Two things persist, separately"),
    },
    {
      id: "sdk9-c-schema",
      stem: "A billing program must read a support bot's decision as fields: refund_amount as a number, and approved as true or false. Which setup fits?",
      options: [
        "Ask for JSON in the prompt, then parse the text",
        "Pass a JSON Schema, so the SDK validates it",
        "Read the last message, and search it for numbers",
      ],
      answer: 1,
      why: "Free-form text is wrong for a program. Pass a JSON Schema in the output format option: the result then carries structured_output, validated against your schema, and the SDK re-prompts on a mismatch.",
      teaches: heading("Rules", "A program reads the answer"),
    },
    {
      id: "sdk9-c-delete-folders",
      stem: "A data-pipeline agent runs with checkpointing on. It may run shell commands that delete old output folders. What does the guidance say to do?",
      options: [
        "Rely on a rewind to bring the folders back",
        "Fork the session before every command runs",
        "Resume the session if a folder goes missing",
        "Put a permission rule and a git commit first",
      ],
      answer: 3,
      why: "A rewind does not undo a shell command or directories removed. Know before the agent acts: gate such commands with a permission rule, and commit to git first, so there is something to go back to.",
      teaches: heading("Cases", "A shell command no rewind undoes"),
    },
  ],
};

export default deck;
