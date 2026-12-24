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
 * Session 15 of the workflow agents course: SLOs, error budgets and change you did not make.
 * Principle: quality can carry an objective and a budget, with four breaks in the analogy. Rules:
 * the stop controls, the dial, the breaks, retirement, two habits. Cases: a made-up
 * month and the September 2025 postmortem. Every fact is in `workflow-agents/sources.md`.
 */

const MADE_UP = `<p class="small">A made-up case</p>`;

const deck: DeckSource = {
  id: "workflow-agents-15-slos",
  version: 1,
  title: "SLOs, error budgets and change you did not make",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session fifteen of eighteen. Quality can have an objective and an error budget, like availability. And the model can change when you changed nothing.",
      "Welcome to session fifteen of eighteen. Quality can have a service level objective and an error budget, the way availability does. We look at how to run one, where the comparison breaks, and what to do about change you did not make. Then a made-up month and a real postmortem. Five questions close the session.",
    ),

    principle(
      "A budget for quality",
      `<p>${hl("Treat quality like availability: give it a service level objective and an error budget.")}</p>` +
        `<p>Choose a signal of outcomes, for example how many sampled replies are judged correct. Give it a target and watch how fast the budget goes.</p>` +
        `<p>A Grafana post: "If you're aiming for 95%, the other 5% isn't a failure. It's a budget."</p>` +
        `<p class="small">The comparison is good enough to work with. Four places where it fails are worth knowing.</p>`,
      "Here is the principle. Treat quality like availability, and give it a service level objective and an error budget. Choose a signal of outcomes, for example how many sampled replies are judged correct. Give it a target, and watch how fast the budget goes. A Grafana post puts it this way. If you're aiming for ninety five percent, the other five percent isn't a failure. It's a budget. The comparison is good enough to work with, and there are four places where it fails.",
    ),

    rule(
      "Controls to turn it down",
      `<p>Google's SRE organisation runs operations agents of its own, and describes the controls on them:</p>` +
        `<ul><li>set levels of autonomy</li><li>a request can be moved down a level automatically</li><li>a "Red Button" that stops agents</li><li>dry-run flags on tools</li></ul>`,
      "First rule. Have controls that turn an agent down. Google's site reliability organisation runs operations agents of its own, and it describes the controls on them. Set levels of autonomy. A request can be moved down a level automatically. A red button stops agents. And tools have dry run flags.",
    ),
    rule(
      "Tie the dial to the budget",
      `<p>Each slice has a quality budget. Use it all, and that slice goes from automatic down to approval. It stays there until it recovers.</p>` +
        `<p>Think of a release freeze, for an agent.</p>` +
        `<p class="small">This course's own suggestion, not a published practice.</p>`,
      "Second rule. Tie the autonomy dial to the budget. Each slice has a quality budget. When a slice has used all of it, that slice goes down one row, from automatic to approval, and stays there until it recovers. Think of a release freeze, for an agent. This is the course's own suggestion, not a published practice.",
    ),
    rule(
      "A noisy sensor",
      `<p>To measure availability, you count.</p>` +
        `<p>To measure quality, you ask a judge or take a sample. Both bring errors of their own.</p>` +
        `<p class="small">Break 1 of 4.</p>`,
      "Third rule, and the first place the comparison fails. The sensor is noisy. To measure availability, you count. To measure quality, you ask a judge or take a sample, and both bring errors of their own.",
    ),
    rule(
      "Failures are not equal",
      `<p>Count bad events, and a reply in a cold tone weighs as much as a refund that was wrong.</p>` +
        `<p>${hl("Give the severe kind its own budget, and make it zero.")}</p>` +
        `<p class="small">Break 2 of 4.</p>`,
      "Fourth rule, and the second break. Failures are not equal. Count bad events, and a cold reply weighs as much as a wrong refund. So give the severe kind a budget of its own, and make it zero.",
    ),
    rule(
      "Change with no deploy, and drift",
      `<p>Break 3: quality can fall when you have deployed nothing.</p>` +
        `<p>Break 4: a slow fall is hard to see, because a window of a month can soak it up.</p>` +
        `<p>${hl("Also set each week against the week before.")}</p>`,
      "Fifth rule, with the last two breaks. Quality can fall when you have deployed nothing, and the rest of this session is about that. And a slow fall is hard to see, because a window of a month can soak it up. So also set each week against the week before.",
    ),
    rule(
      "A dependency that changes",
      `<p>You depend on a model, and someone else decides when it changes.</p>` +
        `<p>Anthropic's deprecations page promises a public model <b>60 days' notice or more</b> ahead of retirement. Once retired, calls to it fail.</p>` +
        `<p class="small">So you are forced to migrate each time. The API may be compatible, yet the new model will behave differently.</p>`,
      "Sixth rule. You depend on a model, and someone else decides when it changes. Anthropic's deprecations page promises a public model at least sixty days' notice ahead of retirement. Once it is retired, calls to it fail. So you are forced to migrate each time. The interface may be compatible, yet the new model will behave differently.",
    ),
    rule(
      "Two habits",
      `<p>Releases are not the only time to test: keep a small eval set running against production, on a timetable.</p>` +
        `<p>Write on every trace which model ID and which version of the instructions were used.</p>` +
        `<p class="small">When behaviour moves, you can then see whether an input moved with it.</p>`,
      "Seventh rule. Two habits follow. Releases are not the only time to test, so keep a small set of evals running against production, on a timetable. And write on every trace which model ID and which version of the instructions were used. When behaviour moves, you can then see whether an input moved with it, or nothing did.",
    ),

    example(
      "A month that hides a decline",
      MADE_UP +
        `<p>Target 95% good. Four weekly samples of 100 replies.</p>` +
        table(
          1,
          "Good replies each week.",
          ["Week", "Good of 100"],
          [
            ["1", "98"],
            ["2", "97"],
            ["3", "96"],
            ["4", "95"],
          ],
        ) +
        `<p class="small">Month: 386 of 400 is 96.5%. Budget: 5% of 400 is 20 bad. Spent: 14, which is 70% of it. Yet each week is worse than the last.</p>`,
      "Now a made-up case. The target is ninety five percent good, and each week one hundred replies are sampled. The good ones are ninety eight, then ninety seven, ninety six and ninety five. Over the month that is three hundred and eighty six of four hundred, or ninety six point five percent. The budget is five percent of four hundred, which is twenty bad replies. Fourteen are spent, seventy percent of the budget. The month looks fine. Week on week, it has fallen every time.",
    ),
    example(
      "A postmortem of silent decline",
      `<p>In September 2025 Anthropic's postmortem covered three faults in its infrastructure. For weeks they made responses worse, while customers had changed nothing.</p>` +
        `<p>In one, part of the traffic for one model reached servers configured for something else. In the worst hour this hit <b>16% of the requests for that model</b>.</p>` +
        `<p class="small">By the company's own account, its evaluations missed what users were reporting.</p>`,
      "Now a real case. In September twenty twenty five, Anthropic's postmortem covered three faults in its infrastructure. For weeks they made responses worse, while customers had changed nothing. In one, part of the traffic for one model reached servers configured for something else. In the worst hour this hit sixteen percent of the requests for that model. By the company's own account, its evaluations missed what users were reporting.",
    ),
    example(
      "In ops terms",
      `<p>Keep the error budget policy you know: when the budget is gone, stop releases. Add one thing, this course's own suggestion: <b>reduce autonomy too</b>.</p>` +
        `<p>Run the model as you would a managed database that the provider upgrades on its own dates:</p>` +
        `<ul><li>pin the version</li><li>sign up for deprecation notices</li><li>have a migration path you have tested</li><li>send canary queries all the time</li></ul>` +
        `<p class="small">The provider can break you without a change to your code.</p>`,
      "In ops terms, keep the error budget policy you know. When the budget is gone, stop releases. And add one thing, which is this course's own suggestion: reduce autonomy too. Run the model as you would a managed database that the provider upgrades on its own dates. Pin the version. Sign up for deprecation notices. Have a migration path you have tested. And send canary queries all the time, since the provider can break you without a change to your code.",
    ),

    questionSlide({
      id: "wa15-breaks",
      heading: "Where it breaks",
      stem: "Quality gets an error budget. Which pair names two places where that comparison fails?",
      options: [
        "A target cannot be set, and nothing can be sampled",
        "Quality only falls at a deploy, and a month is too short",
        "The sensor is noisy, and failures are not equal",
        "A judge has no error, and all failures cost the same",
      ],
      answer: 2,
      why: "The four breaks: a noisy sensor, unequal failures, decline without a deploy, and slow drift that hides in a long window.",
      teaches: heading("Rules", "A noisy sensor"),
    }),
    questionSlide({
      id: "wa15-notice",
      heading: "Before retirement",
      stem: "What notice does Anthropic commit to before it retires a public model?",
      options: [
        "At least 14 days",
        "At least 30 days",
        "No set notice period",
        "At least 60 days",
      ],
      answer: 3,
      why: "The deprecations page promises 60 days or more. Once a model is retired, calls to it fail.",
      teaches: heading("Rules", "A dependency that changes"),
    }),
    questionSlide({
      id: "wa15-postmortem",
      heading: "Your release process",
      stem: "What did Anthropic's September 2025 postmortem show about your own release process?",
      options: [
        "Quality can drop with no change by you, so evals also run on a schedule",
        "Evals before each release are enough, if the eval set is large",
        "Pinning the version stops every drop in quality",
        "Users report nothing that the provider's evals have not caught",
      ],
      answer: 0,
      why: "Customers had changed nothing, yet responses were worse for weeks. So testing only at release is not enough.",
      teaches: heading("Cases", "A postmortem of silent decline"),
    }),
    questionSlide({
      id: "wa15-dial",
      heading: "One slice over budget",
      stem: "A made-up case. Target 90% good. A slice has 300 judged replies, 33 of them bad. Under this course's suggestion, what follows?",
      options: [
        "Nothing changes, since 89% good is close to the target",
        "That slice drops to approval until it recovers",
        "Every slice drops to approval until this one recovers",
        "The slice is switched off and is not turned on again",
      ],
      answer: 1,
      why: "The budget is 10% of 300, which is 30 bad replies. 33 is more, so it is spent, and that slice goes from automatic down to approval.",
      teaches: heading("Rules", "Tie the dial to the budget"),
    }),
    questionSlide({
      id: "wa15-severe",
      heading: "One wrong refund",
      stem: "A made-up case. Target 95% good, with a separate severe budget. In 200 sampled replies, 3 are cold and 1 is a wrong refund. What is the state?",
      options: [
        "Both budgets hold: 4 bad is under 10",
        "Both budgets are spent by the refund",
        "Overall budget holds; severe is broken",
        "Overall budget is spent; severe holds",
      ],
      answer: 2,
      why: "The overall budget is 5% of 200, which is 10, and 4 bad is under it. The severe kind has a budget of zero, and one wrong refund breaks it.",
      teaches: heading("Rules", "Failures are not equal"),
    }),
  ],
};

export default deck;
