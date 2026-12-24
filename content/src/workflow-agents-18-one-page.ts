import {
  hl,
  questionSlide,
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
 * Session 18 of the workflow agents course, the last one: the whole course on one page.
 * Principle: the course comes down to five moves. Rules: one slide a move, then the checklist
 * before the first real ticket. Cases: a made-up run through the moves, and the human test.
 * Every fact is in `workflow-agents/sources.md`.
 */

const MADE_UP = `<p class="small">A made-up case</p>`;

const list = (items: readonly string[]): string =>
  `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;

const deck: DeckSource = {
  id: "workflow-agents-18-one-page",
  version: 1,
  title: "The whole course on one page",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session eighteen of eighteen, the last one. Five moves, a checklist for the first real ticket, and a test with four people in it.",
      "Welcome to session eighteen of eighteen, the last one. It puts the whole course on one page. First the five moves. Then a checklist to finish before the first real ticket. Then a test with four people in it. Five questions close the course.",
    ),

    principle(
      "Five moves",
      `<p>${hl("Seventeen sessions come down to five moves.")}</p>` +
        list([
          "Pick work you can check",
          "Use the smallest box",
          "Set autonomy per action",
          "Control from outside the model",
          "Earn each step with a number",
        ]) +
        `<p class="small">If you keep nothing else from this course, keep these.</p>`,
      "Here is the principle. Seventeen sessions come down to five moves. Pick work with a checkable result. Keep the model in a small box. Set autonomy per action. Build the controls outside the model. And let a number earn each step of autonomy. If you keep nothing else from this course, keep these.",
    ),

    rule(
      "Work you can check",
      `<p>${hl("Choose work where you can tell whether the answer was right.")}</p>` +
        list(["High volume", "Clear inputs", "A written policy"]) +
        `<p class="small">If the people doing this work would not agree on an answer, an agent has no target.</p>`,
      "Move one. Pick work with a checkable result. Look for high volume, clear inputs and a written policy. And there has to be a way to tell whether the answer was right. Try it on the people who do this work today. If two of them would judge one result differently, an agent has no target.",
    ),
    rule(
      "The smallest box",
      `<p>${hl("Give the model no more room than the job needs.")}</p>` +
        list([
          "A fixed workflow with one agent step is better than a free agent",
          "One writer",
          "Named outcomes",
        ]),
      "Move two. Make the model's box as small as the job allows. A fixed workflow with one agent step is better than a free agent. Keep one writer. And give the run named outcomes.",
    ),
    rule(
      "Autonomy per action",
      `<p>${hl("Decide for each action, not for the whole agent.")}</p>` +
        list([
          "Reads: run",
          "Internal writes you can undo: run, and are logged",
          "Money, messages to the outside, anything permanent: ask first",
          "Some things: no tool at all",
        ]),
      "Move three. Set autonomy per action. Reads just run. Internal writes that can be undone also run, with a log entry. Anything that moves money, sends a message outside or cannot be reversed has to ask first. And some things have no tool at all.",
    ),
    rule(
      "Controls outside the model",
      `<p>${hl("An instruction in a prompt is guidance, not a control.")}</p>` +
        list([
          "Credentials with a narrow scope",
          "A gate on every tool call",
          "Caps in code",
          "Idempotency keys and soft deletes",
          "A switch",
        ]),
      "Move four. Build the controls outside the model. Give it credentials with a narrow scope. Put a gate on every tool call. Write the caps in code. Use idempotency keys and soft deletes. And have a switch. An instruction in a prompt is only guidance.",
    ),
    rule(
      "A number for each step",
      `<p>${hl("Autonomy is earned, one step at a time.")}</p>` +
        list([
          "First: shadow",
          "Then: a person approves everything",
          "Then: a narrow slice on its own",
        ]) +
        `<p>Version everything. Sample to measure quality. Error budget spent? Drop a level.</p>` +
        `<p class="small">Tying autonomy to an error budget is this course's own idea.</p>`,
      "Move five. Earn each step of autonomy with a number. Start in shadow. Then a person approves everything. Then the agent does a narrow slice on its own. Version everything, and measure quality by sampling. When the error budget is spent, drop a level. Linking autonomy to an error budget is this course's own reasoning.",
    ),

    rule(
      "Before the first ticket: rules",
      list([
        "A named owner, and a named person who reviews the work weekly",
        "Written down: what it does alone, what needs approval, what has no tool",
        "Its own identity and task-scoped credentials, out of the model's reach",
        "A gate that logs each tool call before it runs, and fails closed",
        "A cap on turns and on spend for every run",
      ]),
      "Now the checklist before the first real ticket. Name an owner, and a person who reviews the agent's work each week. Put in writing which actions it takes by itself, which wait for a yes, and which it has no tool to do. Give it its own identity and credentials, scoped to the task, where the model cannot read them. Add a gate that logs every tool call before it runs, and that fails closed. And limit the turns and the spend of every run.",
    ),
    rule(
      "Before the first ticket: people",
      list([
        "An approval card: action, evidence, amount. A rule for no answer",
        "A way to reach a person, and an honest AI label",
        "30 test cases from real work, 3 runs each, pass bar agreed first",
        "A tested switch back to shadow mode",
        "A manual fallback that someone used recently",
      ]),
      "The second half. The approval card shows the action, the evidence and the amount, and there is a rule for when nobody answers. The customer can reach a person, and is told honestly that this is an AI. Thirty test cases from real work are run three times each, against a pass bar agreed beforehand. The switch back to shadow mode has been tested. And there is a manual fallback that someone has used recently.",
    ),

    example(
      "The refund desk in five moves",
      MADE_UP +
        list([
          "Work: refunds judged by a written policy",
          "Box: a fixed workflow with one agent step",
          "Actions: looking up an order runs; paying money asks first",
          "Control: the refund cap is in code",
          "Steps: shadow first; a number earns each step up",
        ]),
      "Here is a made-up case, the refund desk seen through the five moves. The work is refunds, judged by a written policy. The box is a fixed workflow with one agent step. Looking up an order just runs, and paying money asks first. The refund cap sits in code. And for the steps, the desk starts in shadow, and a number earns each step up.",
    ),
    example(
      "The human test",
      `<p><b>Requester:</b> got an answer or a person, and knew which?</p>` +
        `<p><b>Approver:</b> is the card enough to decide in 10 seconds? Do they sometimes say no?</p>` +
        `<p><b>Builder:</b> which evidence raised the agent's level?</p>` +
        `<p><b>Supervisor:</b> on Monday, was last week good, and what should change?</p>`,
      "Last, the human test. Ask it of four people. The requester: did they get an answer or a person? And was it clear to them which one? The approver: is the card enough to decide in ten seconds, and do they sometimes say no? The builder: can they name the evidence that raised the agent's level? And the supervisor: on Monday morning, can they tell whether last week was good, and what to change?",
    ),

    questionSlide({
      id: "wa18-urgent-mail",
      heading: "Two clerks, two answers",
      stem: "A made-up case. Two clerks often disagree on which supplier emails are urgent. There is much mail, and a team wants an agent to sort it. What does move one say?",
      options: [
        "Start, since the high volume will repay the work",
        "Not yet: the agent has nothing to aim at",
        "Start, and let one clerk approve every result",
        "Start, and let the model settle what is urgent",
      ],
      answer: 1,
      why: "When the people doing the work would not agree on the answer, an agent has no target. High volume alone is not enough.",
      teaches: heading("Rules", "Work you can check"),
    }),
    questionSlide({
      id: "wa18-mailroom",
      heading: "A mailroom job",
      stem: "A made-up case. A mailroom job logs each letter, picks its team and files it. Only picking the team needs judgment. Which design fits move two?",
      options: [
        "A free agent with all three tools",
        "Three agents that all write to the same file",
        "A free agent with the three steps in its prompt",
        "A fixed workflow with one agent step",
      ],
      answer: 3,
      why: "Make the model's box as small as the job allows. A fixed workflow with one agent step is better than a free agent, and there is one writer.",
      teaches: heading("Rules", "The smallest box"),
    }),
    questionSlide({
      id: "wa18-gym-desk",
      heading: "Three actions",
      stem: "A made-up case. An agent at a gym desk can read a booking, add a staff note that can be undone, and email the member. By move three, which asks first?",
      options: [
        "The note and the email",
        "All three of them",
        "Only the email",
        "None, if the model is sure",
      ],
      answer: 2,
      why: "Reads run. Internal writes that can be undone run and are logged. A message to the outside asks first.",
      teaches: heading("Rules", "Autonomy per action"),
    }),
    questionSlide({
      id: "wa18-delete-tool",
      heading: "A rule in the prompt",
      stem: "A made-up case. The prompt says never delete a customer record, but the delete tool removes records for good. Which fix follows move four?",
      options: [
        "Soft deletes, and a gate on every tool call",
        "The same rule in capitals at the top of the prompt",
        "A second request to the model to confirm",
        "A better model that follows the prompt",
      ],
      answer: 0,
      why: "An instruction in a prompt is guidance. The control is built outside the model: soft deletes and a gate on every tool call.",
      teaches: heading("Rules", "Controls outside the model"),
    }),
    questionSlide({
      id: "wa18-budget-spent",
      heading: "The error budget is gone",
      stem: "A made-up case. An agent handles a narrow slice on its own. Sampling shows poor quality, and the error budget is spent. What does move five require?",
      options: [
        "Keep the level and rewrite the prompt",
        "Drop a level of autonomy",
        "Widen the slice to get more samples",
        "Pause the sampling until the next version",
      ],
      answer: 1,
      why: "Each step of autonomy is earned with a number. When the error budget is spent, the agent drops a level.",
      teaches: heading("Rules", "A number for each step"),
    }),
  ],
};

export default deck;
