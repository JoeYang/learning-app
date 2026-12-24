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
 * Session 14 of the workflow agents course: evals, a test suite for behaviour. Principle: tasks
 * with known good results, run several times, graded on what the agent produced. Rules: the
 * words, grade the result, more than one trial, the first set, three graders, read transcripts.
 * Cases: 0.75 three times, calibrating a judge, a judge and answer order. Every fact is in
 * `workflow-agents/sources.md`.
 */

const MADE_UP = "A made-up case.";

const deck: DeckSource = {
  id: "workflow-agents-14-evals",
  version: 1,
  title: "Evals: a test suite for behaviour",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session fourteen of eighteen. Did your last change make the agent better? Tasks with known good results, run several times, are how to tell.",
      "Welcome to session fourteen of eighteen. It is about evals, a test suite for how an agent behaves. We cover the words, what to grade, why one run is not enough, and how to build a first set. Then the judges, with one real example. Five questions close the session.",
    ),

    principle(
      "Test the behaviour",
      `<p>${hl("An eval is a set of tasks with known good results.")}</p>` +
        `<p>Each task is run several times. The grade is for what the agent produced.</p>` +
        `<p>With no eval, you cannot say whether a change helped or hurt.</p>`,
      "Here is the principle. An eval is a set of tasks where the good result is already known. You run each task several times, and you grade what the agent produced. With no eval, you cannot say whether a change made things better.",
    ),

    rule(
      "Five words",
      table(
        1,
        "The terms, as Anthropic's guide to agent evals fixes them.",
        ["Word", "Meaning"],
        [
          ["task", "a single test case"],
          ["trial", "a single try at a task"],
          ["grader", "what gives the score"],
          ["transcript", "what the agent did"],
          ["outcome", "the world afterwards"],
        ],
      ),
      "First, the words, taken from Anthropic's guide to agent evals. Each test case is called a task. Each try at a task is a trial. The grader is what gives the score. The transcript records what the agent did, and the outcome is how the world stands when it has finished.",
    ),
    rule(
      "Grade the result",
      `<p>Anthropic's guide: "it's often better to grade what the agent produced, not the path it took".</p>` +
        `<p>For the tea shop: after the run, check the <code>approvals</code> and <code>drafts</code> tables.</p>` +
        `<p>Do not check that tools were called in an expected order.</p>` +
        `<p class="small">The research benchmark tau-bench compares the final database with the expected one.</p>`,
      "Second, grade the result. Anthropic's guide says it's often better to grade what the agent produced, not the path it took. For the tea shop, that means looking at the approvals table and the drafts table after the run. It does not mean checking that the tools were called in the order you expected. A research benchmark called tau bench grades the same way. It compares the final database with the expected one.",
    ),
    rule(
      "Run it more than once",
      `<p>An input that passed once may fail next time. One run proves little.</p>` +
        `<p>${hl("pass^k")}: the chance that all of k trials succeed.</p>` +
        `<p>It falls quickly as k grows.</p>` +
        `<p class="small">For work that customers see, this course takes pass^k as the honest number, not the single trial rate.</p>`,
      "Third, run it more than once. An input that passed once may fail the next time, so one run proves little. What you want to know is how likely it is that every one of k trials succeeds. It is written pass to the k, and it falls quickly. For work that customers see, this course takes that as the honest number, not the rate of a single trial.",
    ),
    rule(
      "The first set",
      `<p>Anthropic's guide advises: start with 20 to 50 tasks from real failures.</p>` +
        `<p>A good task: two people who know the job would agree on the answer.</p>` +
        `<p>Add some where the agent should do nothing, or hand over.</p>` +
        `<p>Reset the database before each trial.</p>` +
        `<p class="small">For the desk: thirty tickets, each with its expected outcome and expected <code>approvals</code> rows. Run each three times on a fresh copy of the schema.</p>`,
      "Fourth, the first set. Anthropic's guide advises starting with twenty to fifty tasks, taken from real failures. A good task is one where two people who know the job would agree on the answer. Add some cases where the agent should do nothing, or hand over. And reset the database before each trial. For the refund desk, that means thirty tickets. Each one has its expected outcome and its expected rows in the approvals table. Each one runs three times, on a fresh copy of the schema.",
    ),
    rule(
      "Three graders",
      table(
        2,
        "Which automatic grader for which job.",
        ["Grader", "Use it for"],
        [
          ["code", "facts: check the state"],
          ["model judge", "tone and helpfulness"],
        ],
      ) +
        `<p>The third kind of grader is a person.</p>` +
        `<p>A model judge must be calibrated.</p>` +
        `<p class="small">Graders are sensors, and sensors drift.</p>`,
      "Fifth, there are three kinds of grader. Code, which checks the state. A model, which judges the text. And a person. Wherever the result is a fact, use code. For tone and helpfulness, use a model judge, and calibrate it. Think of graders as sensors, and sensors drift.",
    ),
    rule(
      "Read the transcripts",
      `<p>Husain and Shankar's evals FAQ names error analysis "the most important activity in evals".</p>` +
        `<p>Go through 100 real traces or more. Note each fault in everyday words. Choose your measures after that, not before.</p>` +
        `<p class="small">The FAQ also recommends pass or fail over scores, and one accountable expert whose judgment defines "good".</p>`,
      "Sixth, read the transcripts. Hamel Husain and Shreya Shankar wrote an FAQ on evals. It names error analysis the most important activity in evals. Go through a hundred real traces or more. Note each fault in everyday words. Choose your measures after that, not before. The same FAQ recommends pass or fail judgments over scores. It also recommends one accountable expert, whose judgment defines what good means.",
    ),

    example(
      "0.75 three times",
      `<p>One trial passes 75% of the time. How often do three in a row pass?</p>` +
        `<p>0.75 × 0.75 = 0.5625</p>` +
        `<p>0.5625 × 0.75 = 0.421875</p>` +
        `<p>${hl("About 42% of the time.")}</p>` +
        `<p class="small">That is less than half the time.</p>`,
      "Now the cases, and first a sum. An agent succeeds in seventy five percent of single trials. How often does it succeed three times in a row? Multiply zero point seven five, times zero point seven five, times zero point seven five. The result is about forty two percent. So it gets three in a row less than half the time.",
    ),
    example(
      "Calibrating a judge",
      `<p>Shopify reports on its first model judge, measured by Cohen's kappa.</p>` +
        table(
          3,
          "Agreement, as Cohen's kappa.",
          ["Who with whom", "Kappa"],
          [
            ["first judge and humans", "0.02"],
            ["after work on its instructions", "0.61"],
            ["two humans together", "0.69"],
          ],
        ) +
        `<p class="small">0.02 is barely better than chance.</p>`,
      "A real example. Shopify reports that its first model judge matched human reviewers hardly more often than chance would. The score used is called Cohen's kappa, and it was zero point zero two. Then they worked on the judge's instructions, and it reached zero point six one. For comparison, two humans reached zero point six nine with each other.",
    ),
    example(
      "Swap the answers",
      `<p>An audit of model judges, a preprint, swapped the order of the two answers.</p>` +
        `<p>One of the stronger judge models tested still changed ${hl("14.7% of its verdicts")} on one benchmark.</p>` +
        `<p class="small">One model on one benchmark. Do not read it as a rate for every judge.</p>`,
      "One more warning about judges. An audit, which is a preprint, swapped the order of the two answers that a judge compared. One of the stronger judge models it tested still changed fourteen point seven percent of its verdicts on one benchmark. That is one model on one benchmark, so do not read it as a rate for every judge.",
    ),
    example(
      "In ops terms",
      `<p>Think of evals as integration tests whose results vary by their nature.</p>` +
        `<p>A test that passes only three times in four would be rejected. So this course says: report the rate, and gate releases on pass^k.</p>` +
        `<p>A model judge is like a probe in monitoring: it has a false-positive rate.</p>` +
        `<p class="small">Check it against ground truth, like any other probe.</p>`,
      "In ops terms, think of evals as integration tests whose results vary by their nature. A test that passes only three times in four would be rejected. So this course says to report the rate, and to gate releases on pass to the k. The sum is the one you use for dependencies in series. And a model judge is like a monitoring probe. It has its own false positive rate, so check it against ground truth, like any other probe.",
    ),

    questionSlide({
      id: "wa14-path-or-result",
      heading: "What to grade",
      stem: "A trial on the refund desk ends. Following Anthropic's advice as this session applies it, what should the grader check?",
      options: [
        "That the tools were called in the expected order",
        "The rows left in the approvals and drafts tables",
        "That the last message says the task is done",
        "That the run made as few tool calls as it could",
      ],
      answer: 1,
      why: "Score the state the run left behind, not the route. For the tea shop that is the approvals and drafts tables after the run.",
      teaches: heading("Rules", "Grade the result"),
    }),
    questionSlide({
      id: "wa14-three-in-a-row",
      heading: "Three in a row",
      stem: "For each single trial, an agent has a 75% chance to pass. About what is its chance to pass all of three trials?",
      options: ["About 75%", "About 56%", "About 42%", "About 25%"],
      answer: 2,
      why: "0.75 × 0.75 × 0.75 is 0.421875, about 42%. 56% is only two in a row.",
      teaches: heading("Cases", "0.75 three times"),
    }),
    questionSlide({
      id: "wa14-why-calibrate",
      heading: "Why check the judge",
      stem: "Shopify reports that its first model judge matched humans hardly more often than chance would. Why does a model judge need calibrating?",
      options: [
        "It has its own error rate, like any sensor",
        "It can only grade facts that code cannot read",
        "It stays exact once a strong model is chosen",
        "It grades the path, so the result is missed",
      ],
      answer: 0,
      why: "A judge is a sensor with its own error rate. A preprint audit also saw one of the stronger judge models it tested change 14.7% of verdicts on one benchmark when the answers were swapped.",
      teaches: heading("Cases", "In ops terms"),
    }),
    questionSlide({
      id: "wa14-ninety",
      heading: "A better agent",
      stem: `${MADE_UP} An agent passes 90% of single trials. What is its pass^3, by the same sum as in this session?`,
      options: ["About 90%", "About 81%", "About 70%", "About 73%"],
      answer: 3,
      why: "0.9 × 0.9 × 0.9 is 0.729, about 73%. 81% is only two trials, and 70% takes 10 points off three times.",
      teaches: heading("Cases", "0.75 three times"),
    }),
    questionSlide({
      id: "wa14-all-refunds",
      heading: "A gap in the set",
      stem: `${MADE_UP} All 40 tasks in a first eval set end in a refund. What should be added?`,
      options: [
        "Tasks that fix the order of tool calls",
        "Tasks where to hand over or do nothing",
        "Tasks that experts disagree about",
        "Tasks that reuse the last database",
      ],
      answer: 1,
      why: "A set should also test doing nothing and handing over.",
      teaches: heading("Rules", "The first set"),
    }),
  ],
};

export default deck;
