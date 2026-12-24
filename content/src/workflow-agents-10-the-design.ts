import {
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
} from "./workflow-agents/common";
import { DESIGNED_DECISIONS } from "./workflow-agents/figures";

/**
 * Session 10 of the workflow agents course: the refund desk, design. Principle: before any code,
 * decide what the agent may touch, where each action sits on the dial, where a wait lives and how
 * to turn it off. Rules: the model asks, the map of decisions, the switch, the wait, the ticket,
 * the data. Cases from the running example. Every fact is in `workflow-agents/sources.md`; what
 * the program does is run by `test/refund-desk.test.ts`.
 */

const MADE_UP = `<p class="small">A made-up case</p>`;

const deck: DeckSource = {
  id: "workflow-agents-10-the-design",
  version: 1,
  title: "The refund desk, part 1: design",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session ten of eighteen. Tidewater Tea, a made-up shop on the web, hears about orders and refunds. Before any code, its desk is designed on paper.",
      "Welcome to session ten of eighteen. The shop is Tidewater Tea, which is invented. Customers write to its desk about orders and refunds, and an agent will work those tickets. This session is the design, before any code. We cover the tools, the switch, the wait and the data. Then some cases, and five questions.",
    ),

    principle(
      "Four things before any code",
      `<p>${hl("Decide four things before any code.")}</p>` +
        table(
          1,
          "The design in four decisions.",
          ["Decide", "For the desk"],
          [
            ["what it may touch", "five tools"],
            ["each action's row on the dial", "act, or depends"],
            ["where an approval waits", "a row in a table"],
            ["how to turn it off", "one mode switch"],
          ],
        ),
      "Here is the principle. Before any code, decide four things. First, what the agent may touch. Second, which row of the dial each action sits in. The dial is from session four. Third, where a pending approval lives. And fourth, how you turn it all off. For this desk the answers are five tools, a rule for each, a row in a table, and one mode switch.",
    ),

    rule(
      "The model asks, code decides",
      `<p>A run takes a single ticket. The agent reads the order and the policy, drafts a reply, and may ask for a refund the policy allows.</p>` +
        `<p>It has no tool for sending mail, editing an order or handling payment data.</p>` +
        `<p>The model never issues a refund. It calls <code>request_refund</code>.</p>` +
        `<p>${hl("Asking is the model's part. Granting belongs to code and people.")}</p>`,
      "Each run of the agent takes a single ticket. It reads it, finds the order, looks at the policy and writes a draft. Where the policy allows money back, it asks. Sending mail, editing orders and handling payment data are out of reach, since it has no tool for any of them. And here is the main idea of the design. The model never issues a refund. It calls a tool named request refund, and code decides what that request becomes. Asking is the model's part. Granting is for code and people.",
    ),
    rule(
      "Where each decision is made",
      figure(DESIGNED_DECISIONS, 1, "Where each decision is made.") +
        `<p class="small">SOP: the agent's standing instructions.</p>`,
      "Here is the whole desk, top to bottom. A worker takes a ticket from the table, one run per ticket. The agent works to its SOP, with at most twelve turns and fifty cents. Before each tool call, a gate hook asks: is this the run's own ticket? Every call is recorded. Then come the five tools. Request refund checks the amount, duplicates, the mode and the limit. A person may approve or reject on a card. And pay refund checks the order again, then pays once.",
    ),
    rule(
      "One switch, three modes",
      table(
        2,
        "What request_refund does.",
        ["Mode", "What it does, and when"],
        [
          ["shadow", "records, pays nothing<br><small>first weeks</small>"],
          ["approve", "queues every request<br><small>after shadow</small>"],
          [
            "auto_small",
            "pays a small first one<br><small>after approve</small>",
          ],
        ],
      ) +
        `<p class="small">Small: 30 dollars or less, no refund yet. Else queued.</p>` +
        `<p>Rollback: back to <code>shadow</code>, from the next ticket.</p>` +
        `<p class="small">Found when this course was built: a request already waiting can still be approved and paid.</p>`,
      "One switch has three modes. In shadow, a request is recorded and nothing is paid. Use it in the first weeks, to compare with staff. In approve, every request is queued for a person. In the third, auto small, a first refund of thirty dollars or less is paid, and the rest are queued. The mode is an environment variable, read when the worker starts. So the rollback is to set it back to shadow, and it applies from the next ticket. Found when this course was built: a request already waiting can still be approved and paid.",
    ),
    rule(
      "The wait lives in a row",
      `<p>Sign-off may be hours away, so the request waits as <b>a row in a table</b>, not a paused run.</p>` +
        `<p>A row survives restarts; a paused process may not.</p>` +
        `<p>The run ends with outcome <code>refund_requested</code>.</p>` +
        `<p>After a yes, code checks the order again, then pays. Only <code>pay_refund</code> moves money.</p>` +
        `<p class="small">The SDK can also pause a run to ask a person, or defer, meant for long waits. Both suit a tool someone sits in front of. The defer path was not tested.</p>`,
      "Where does the wait live? Sign-off may be hours away, too long to hold a run open. So the waiting request is stored as a row in a table, and no process is left paused. The run ends, with the outcome refund requested. Later Sam says yes, and plain code looks at the order once more before paying. That path is the only one that moves money. Policy or a person can set it off. The model cannot. The SDK can also pause a run, or defer it. For this desk a row is the simpler choice, and a restart does not lose it. The defer path was not tested.",
    ),
    rule(
      "The ticket and the log",
      `<p>Ask the refund tool about an order from some other ticket and it says no. What counts is the ticket record, whatever the customer wrote.</p>` +
        `<p>The gate writes every tool call to <code>audit_log</code> <b>before</b> it runs.</p>` +
        `<p class="small">So the record does not rest on what the model says later.</p>`,
      "Two more decisions. First, which order is in play. Ask the refund tool about an order from some other ticket and it says no. What counts is the ticket record, whatever the customer wrote. Second, the log. Every tool call is written to the audit log by the gate, before it runs. So whatever the model later says about what it did, the record of its calls is already there.",
    ),
    rule(
      "Six small tables",
      `<p><code>tickets</code>, <code>orders</code>, <code>policy</code>, <code>drafts</code>, <code>approvals</code>, <code>audit_log</code></p>` +
        `<p>The key of <code>approvals</code> is an idempotency key: order, amount, and shadow or live.</p>` +
        `<p>A repeat is not filed again. What shadow recorded cannot stop a live request.</p>` +
        `<p class="small">SQLite keeps the example small. A working desk should use Postgres and claim tickets with FOR UPDATE SKIP LOCKED.</p>`,
      "The data is six small tables: tickets, orders, policy, drafts, approvals and the audit log. One detail matters. The approvals table uses an idempotency key as its primary key. The key is made of three things: which order, how much, and shadow or live. A repeat of a refund is therefore turned away, while anything recorded in shadow leaves the later live request free to go through. SQLite is enough for the example. A working desk should move to Postgres, and claim tickets so two workers never take the same one. The slide names the clause for that.",
    ),

    example(
      "Five tools on the dial",
      table(
        3,
        "Each tool placed on the dial.",
        ["Tool", "Row on the dial"],
        [
          ["get_ticket<br><small>read</small>", "act"],
          ["lookup_order<br><small>read</small>", "act"],
          ["search_policy<br><small>read</small>", "act"],
          ["save_draft_reply<br><small>write, reversible</small>", "act"],
          [
            "request_refund<br><small>money, goes out</small>",
            "depends: mode, amount",
          ],
        ],
      ),
      "Now the desk's five tools, placed on the dial. Reading a ticket, looking up an order and searching the policy are reads, and the agent just acts. Saving a draft reply is a write, but it is internal and reversible, so it also just acts. The last one is different. Request refund is a write, it is money, and it goes outside. Its row depends on the mode and the amount. That last row holds the design's main idea.",
    ),
    example(
      "Turning the switch",
      MADE_UP +
        `<p>Two first refunds, on two orders: 18 dollars and 45.</p>` +
        table(
          4,
          "Stage by stage.",
          ["Mode", "18 and 45"],
          [
            ["shadow", "both only recorded"],
            ["approve", "both queued"],
            ["auto_small", "18 paid, 45 queued"],
          ],
        ) +
        `<p class="small">Back to shadow: the next ticket is only recorded.</p>`,
      "A made up case. Two customers each ask for a first refund, one of eighteen dollars and one of forty five. In the first weeks the desk is in shadow, so both are only recorded, and staff compare. When that looks right, the mode goes to approve, and both wait for a person. When approvals show a safe slice, auto small pays the eighteen dollars and queues the forty five. If something looks wrong, set it back to shadow. The next ticket is only recorded.",
    ),
    example(
      "A refund that waits overnight",
      MADE_UP +
        `<p>Order total 70 dollars. A refund of 40 is queued, and the run ends.</p>` +
        `<p>Overnight, 50 is refunded on the order by another route.</p>` +
        `<p>Sam approves. <code>pay_refund</code> checks again: only 20 is left. The request is marked <b>stale</b> and nothing is paid.</p>` +
        `<p class="small">On an order that had not changed, pressing approve twice still pays once.</p>`,
      "Another made up case. An order of seventy dollars. The agent asks for forty back, the request is queued, and the run ends. Overnight, fifty dollars is refunded on that order by another route. In the morning Sam presses approve. Pay refund checks the order again, finds only twenty left, marks the request stale and pays nothing. And on an order that had not changed, pressing approve twice would still pay only once.",
    ),
    example(
      "In ops terms",
      `<p>It is a small sequencer: reading is wide, writing has one path.</p>` +
        table(
          5,
          "The same parts.",
          ["Ops", "Desk"],
          [
            ["propose", "the agent"],
            ["commit", "one fixed path"],
            ["before the write", "key and re-check"],
            ["feature flag", "the mode switch"],
          ],
        ) +
        `<p>You can try the way back before the desk goes live.</p>`,
      "Seen from operations, this is a small sequencer. Reading is wide, and writing has one path. The agent only proposes. One deterministic path does the commit, after checking again, and it carries an idempotency key. The mode works as a feature flag, so you can try the way back on the very first day.",
    ),

    questionSlide({
      id: "wa10-refund-due",
      heading: "A refund is due",
      stem: "The model concludes that a customer should get money back. What is its move?",
      options: [
        "It pays it, if the amount is under the limit",
        "It calls request_refund, and code decides",
        "It writes to the order, then logs the change",
        "It emails staff and waits for their reply",
      ],
      answer: 1,
      why: "The model only asks. Code decides whether the request is recorded only, queued for a person, or paid.",
      teaches: heading("Rules", "The model asks, code decides"),
    }),
    questionSlide({
      id: "wa10-where-wait",
      heading: "Where it waits",
      stem: "Where does a pending approval live in this design, and why?",
      options: [
        "In a paused run, which keeps the whole context",
        "In the model's memory, so it can follow up",
        "In the ticket text, where staff will see it",
        "In a database row, which survives restarts",
      ],
      answer: 3,
      why: "The wait can last hours. A row survives restarts, where a paused process may not.",
      teaches: heading("Rules", "The wait lives in a row"),
    }),
    questionSlide({
      id: "wa10-rollback",
      heading: "Turning it off",
      stem: "The desk runs in auto_small and something looks wrong. What is the design's rollback?",
      options: [
        "Tell the model in its prompt to stop refunding",
        "Delete the rows that wait in the approvals table",
        "Set the mode back to shadow, from the next ticket",
        "Lower the automatic limit and keep the mode",
      ],
      answer: 2,
      why: "The mode is read when a worker starts, one process per ticket, so shadow applies from the next ticket.",
      teaches: heading("Rules", "One switch, three modes"),
    }),
    questionSlide({
      id: "wa10-stale",
      heading: "A changed order",
      stem: "A made-up case. A 35 dollar refund waits on a 90 dollar order. Then 60 is refunded on that order. Sam presses approve. What happens?",
      options: [
        "Nothing is paid; the request is marked stale",
        "35 is paid, since Sam has approved it",
        "30 is paid, which is what is left",
        "35 is paid, since the check ran when it was filed",
      ],
      answer: 0,
      why: "pay_refund checks the order again after the wait. Only 30 is left, less than 35, so it pays nothing and marks the request stale.",
      teaches: heading("Cases", "A refund that waits overnight"),
    }),
    questionSlide({
      id: "wa10-after-shadow",
      heading: "After the shadow weeks",
      stem: "A made-up case. Shadow mode recorded a 15 dollar refund. In approve mode, the same refund is asked. What happens?",
      options: [
        "It is called a duplicate and dropped",
        "It is queued for a person",
        "It is paid, as shadow saw it",
        "It is only recorded again",
      ],
      answer: 1,
      why: "The key holds shadow or live as well as order and amount, so a shadow record never blocks a real request. Approve mode queues it.",
      teaches: heading("Rules", "Six small tables"),
    }),
  ],
};

export default deck;
