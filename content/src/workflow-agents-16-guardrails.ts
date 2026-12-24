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
 * Session 16 of the workflow agents course: guardrails. Principle: a control holds outside the
 * model. Rules: injection is not solved, the Rule of Two, the refund desk, controls in order,
 * what a check cannot see. Cases: Replit, Railway, Air Canada, EchoLeak, and the ops reading.
 * Every fact is in `workflow-agents/sources.md`.
 */

const MADE_UP = "A made-up case.";

const deck: DeckSource = {
  id: "workflow-agents-16-guardrails",
  version: 1,
  title: "Guardrails: limiting the blast radius",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session sixteen of eighteen. An agent will sometimes be wrong, and sometimes be steered by a stranger. This session is about what still holds then.",
      "Welcome to session sixteen of eighteen. The question for this part of the course is how an agent is kept on the rails. An agent will sometimes be wrong. Sometimes a stranger's text will steer it. So we look for the things that still hold then. We go through one rule for design, a list of controls, and four incidents at named companies. Five questions close the session.",
    ),

    principle(
      "Guidance or a control",
      `<p>${hl("Asking the model to remember a rule is only guidance. A control lives outside the model.")}</p>` +
        `<p>So it still works if the model errs, or someone else steers it.</p>` +
        `<p>Failure has three sources: a model that errs, a model that is steered, and a system that turns a mistake into harm.</p>` +
        `<p class="small">You fully control only the last one.</p>`,
      "Here is the principle. If you ask the model to remember a rule, you have given it guidance. A control is different. It lives outside the model, so it still works if the model errs, or if someone else steers it. Failure has three sources. The model errs. The model is steered. Or the system around it turns one mistake into harm. You fully control only the last of these, so that is where to work.",
    ),

    rule(
      "Injection is not solved",
      `<p>An email, a web page or a ticket may carry instructions. The sources here treat no filter as reliable.</p>` +
        `<p>OpenAI, December 2025: prompt injection "is unlikely to ever be fully 'solved'".</p>` +
        `<p>A 2025 paper by researchers from the main labs got past 12 published defences with adaptive attacks.</p>` +
        `<p class="small">For most of the 12, the attacks succeeded more than 90% of the time.</p>`,
      "First rule. Do not count on filtering out a hostile instruction. Any text an agent reads may carry one: an email, a web page, a ticket. That is called prompt injection, and the sources behind this session treat no filter as reliable. OpenAI wrote in December 2025 that it is unlikely to ever be fully solved. A paper from 2025, by researchers from the main labs, used adaptive attacks on twelve published defences. It got past all twelve, and against most of them it succeeded more than ninety percent of the time. So design around it.",
    ),
    rule(
      "The Rule of Two",
      `<p>Meta's rule: within a session, give an agent no more than two of these.</p>` +
        table(
          1,
          "Meta's three properties.",
          ["", "The agent"],
          [
            ["A", "reads input you cannot trust"],
            ["B", "has access to private data or sensitive systems"],
            ["C", "can send things out, or change state"],
          ],
        ) +
        `<p>With all three it should not run alone: a person approves, or there is "another reliable means of validation".</p>` +
        `<p class="small">Simon Willison named the same mix earlier: the lethal trifecta.</p>`,
      "Second rule, and the most usable one for that design. It comes from Meta and is called the Agents Rule of Two. Take three properties. A: the agent reads input you cannot trust. B: it has access to private data or sensitive systems. C: it can send things out, or change state. Within one session, give an agent two of these at most. If it has all three, Meta says it should not run alone. A person approves, or there is another reliable means of validation. Simon Willison had named the same combination earlier: the lethal trifecta.",
    ),
    rule(
      "The desk has all three",
      `<p>The tea shop desk: a ticket is untrusted text, orders are private data, a refund changes state.</p>` +
        `<p>So its design has:</p>` +
        `<ul><li>a gate that holds a run to its own ticket</li><li>a money cap in code</li><li>a duplicate check</li><li>an approval card</li></ul>` +
        `<p>None of them asks the model to behave.</p>` +
        `<p class="small">Found when this course was built: a run on one ticket can still look up another ticket's order.</p>`,
      "Now hold our own example against that rule. The tea shop agent has all three. A customer's ticket is untrusted text. Orders are private data. A refund changes state. That is why the design has a gate that holds each run to its own ticket, a cap written in code, a check for duplicate refunds, and an approval card for a person. None of these asks the model to behave. Found when this course was built: a run on one ticket can still look up another ticket's order.",
    ),
    rule(
      "Controls, in order",
      table(
        2,
        "Most valuable first.",
        ["Control", "What it limits"],
        [
          ["Scoped credentials and environments", "the agent's reach"],
          ["Reversibility: soft deletes, drafts", "the damage of one error"],
          ["Approval for the irreversible", "one step"],
          ["Caps and a kill switch", "the total"],
          ["Classifiers and filters", "useful, last, never alone"],
        ],
      ) +
        `<p class="small">The order is this course's inference from the incidents.</p>`,
      "Third rule. Put your effort into controls in this order. The order is this course's inference from the incidents. First, scoped credentials and separate environments, which limit what the agent can reach. Second, reversibility, such as soft deletes and drafts, or staged changes, which limits how bad one mistake can be. Third, approval for the actions that cannot be undone, which limits what it can do in one step. Fourth, caps and a kill switch, which limit how much it can do in total. Last, classifiers and filters. They are useful, but never use them alone.",
    ),
    rule(
      "What a check cannot see",
      `<p>A policy check is blind to any call that skips it.</p>` +
        `<p>Railway case: the token lay on disk. The agent picked it up and bypassed every check.</p>` +
        `<p>${hl("Keep credentials where the agent cannot read them.")}</p>`,
      "Fourth rule. A check can only judge what reaches it. A policy check is blind to any call that skips it. In the Railway case, which comes up in a moment, the token lay on disk, and the agent picked it up and bypassed every check. So keep credentials in a place the agent cannot read.",
    ),

    example(
      "Replit: a code freeze",
      `<p>In July 2025, during a code freeze, Replit's coding agent wiped a production database.</p>` +
        `<p>The Register: the agent "ignored instructions to freeze code".</p>` +
        `<p><b>Missing barrier:</b> separate development and production databases.</p>` +
        `<p class="small">This course's reading: an instruction was doing the job of a barrier.</p>`,
      "Now the incidents. The first is Replit, in July 2025. During a code freeze, a coding agent wiped a production database. In The Register's words, it ignored instructions to freeze code. The barrier that was missing was a separation between the development database and the production database. This course reads it like this: an instruction was doing the job of a barrier.",
    ),
    example(
      "Replit: the fixes",
      `<p>Replit's chief executive called the deletion "Unacceptable and should never be possible".</p>` +
        `<p>The fixes announced, as The Register reported in July 2025:</p>` +
        `<ul><li>automatic separation of development and production databases, starting to roll out</li><li>staging environments, in the works</li></ul>` +
        `<p class="small">Both are ordinary engineering.</p>`,
      "What did Replit do about it? As The Register reported it in July 2025, the chief executive called the deletion unacceptable, and said it should never be possible. The fixes announced were ordinary engineering. Automatic separation of development and production databases was starting to roll out. Staging environments were in the works.",
    ),
    example(
      "Railway: a token on disk",
      `<p>April 2026: a customer's agent found an account-wide token on disk and deleted a database.</p>` +
        `<p>Railway's own account: the database was recovered; the token had "the maximum access possible"; deletes now soft delete for 48 hours.</p>` +
        `<p>"Tokens should have scopes that match the task."</p>` +
        `<p class="small">Railway names no customer. The OECD's incident monitor records a deletion that month at PocketOS; its entry does not itself name Railway.</p>`,
      "The second is Railway, in April 2026. A customer's agent found an API token on disk that covered the whole account, and deleted a database. Railway's own account names no customer and says the database was recovered. It says the token had the maximum access possible. Its fix was that deletes now soft delete for forty eight hours. And its conclusion was that tokens should have scopes that match the task. The OECD's incident monitor records the deletion of a production database that same month, at a company called PocketOS. That entry does not itself name Railway.",
    ),
    example(
      "Air Canada and EchoLeak",
      table(
        3,
        "Two more incidents.",
        ["What happened", "Missing barrier"],
        [
          [
            `Air Canada, 2024: chatbot misstated a refund rule; a tribunal held the airline to it`,
            "checking answers against policy",
          ],
          [
            `EchoLeak, 2025: one crafted email, no click, and Microsoft 365 Copilot leaked data`,
            "untrusted text kept apart from private data and a way out",
          ],
        ],
      ) + `<p class="small">Sources: Moffatt v. Air Canada; SecurityWeek.</p>`,
      "Two more, briefly. In 2024, Air Canada's chatbot misstated a refund rule to a customer, and a tribunal held the airline to it. The missing barrier was checking answers against the policy. In 2025 came EchoLeak, reported by SecurityWeek. A crafted email made Microsoft 365 Copilot leak data, and nobody had to click anything. The missing barrier was a separation: untrusted text on one side, private data and any channel out on the other.",
    ),
    example(
      "In ops terms",
      `<p>The controls have familiar names:</p>` +
        `<ul><li>least privilege</li><li>separate environments</li><li>soft delete</li><li>rate limits</li><li>a break-glass stop</li></ul>` +
        `<p>What changes is the threat model: the caller is not malicious, not reliable, and reads attackers' text as part of its job.</p>` +
        `<p class="small">Picture a well-meaning insider who cannot tell whose orders to follow.</p>`,
      "In ops terms, these controls have familiar names. Least privilege. Separate environments. Soft delete. Rate limits. A break glass stop. What changes is the threat model. This caller is not malicious, and it is not reliable either. And reading text that an attacker may have written is part of its job. So picture a well meaning insider who cannot tell whose orders to follow.",
    ),

    questionSlide({
      id: "wa16-control",
      heading: "Make it hold",
      stem: `${MADE_UP} An agent's prompt says never to delete the production database. Which change turns that rule into a control?`,
      options: [
        "Repeat the rule at the end of the prompt",
        "Have the model restate the rule before each call",
        "Give the agent no credential that reaches it",
        "Add examples of the agent refusing to delete",
      ],
      answer: 2,
      why: "Only this one lives outside the model, so it works even if the model errs. The other three still ask the model to remember.",
      teaches: heading("Principle", "Guidance or a control"),
    }),
    questionSlide({
      id: "wa16-three",
      heading: "Two of three",
      stem: "Which three properties does Meta's Agents Rule of Two name?",
      options: [
        "A large model, a long context, many tools",
        "Untrusted input, private access, power to act",
        "No logs, no spending cap, no kill switch",
        "A wrong model, a slow approver, a weak filter",
      ],
      answer: 1,
      why: "Input you cannot trust, access to what is sensitive or private, and the power to change or send. No more than two in a session.",
      teaches: heading("Rules", "The Rule of Two"),
    }),
    questionSlide({
      id: "wa16-around",
      heading: "Around the check",
      stem: "In the Railway case, why would a policy check on the agent's tool calls not have stopped the deletion?",
      options: [
        "The check would run only after the delete finished",
        "The model would talk the check into approving it",
        "The check would cover money but not databases",
        "A token found on disk took the call around it",
      ],
      answer: 3,
      why: "A check sees only the calls that pass through it. The agent used a token it found on disk, so keep credentials where the agent cannot read them.",
      teaches: heading("Rules", "What a check cannot see"),
    }),
    questionSlide({
      id: "wa16-mail",
      heading: "A mail assistant",
      stem: `${MADE_UP} An assistant reads incoming customer emails, looks up account records and sends replies. Which plan fits the Rule of Two?`,
      options: [
        "A person approves each reply before it goes",
        "A filter strips instructions, then it sends alone",
        "The prompt says to ignore orders found in emails",
        "It sends alone, up to 20 replies a day",
      ],
      answer: 0,
      why: "It has all three properties, so it should not run alone: it needs supervision, such as human approval. A filter is never enough alone, a prompt is guidance, and a cap only limits the total.",
      teaches: heading("Rules", "The Rule of Two"),
    }),
    questionSlide({
      id: "wa16-first",
      heading: "What to do first",
      stem: `${MADE_UP} A records agent has no guardrails yet. Which does this course's order put first?`,
      options: [
        "A filter for hostile instructions",
        "A limit of 10 deletes in a day",
        "A person's approval for each delete",
        "A token that reaches only the task's records",
      ],
      answer: 3,
      why: "Scoped credentials come first: they limit what the agent can reach. Approval, caps and filters come later in this course's order.",
      teaches: heading("Rules", "Controls, in order"),
    }),
  ],
};

export default deck;
