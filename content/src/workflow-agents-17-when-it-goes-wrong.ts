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
 * Session 17 of the workflow agents course: when it goes wrong, and who answers. Principle: the
 * company answers for the harm. Rules: stop and contain, read the records, repair and learn, three
 * layers of answering, what regulators have said, five asks. Cases: Moffatt v. Air Canada and
 * California's AB 316. Every fact is in `workflow-agents/sources.md`.
 */

const deck: DeckSource = {
  id: "workflow-agents-17-when-it-goes-wrong",
  version: 1,
  title: "When it goes wrong, and who answers",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session seventeen of eighteen. An agent has done harm. This session is about what to do next, and who has to answer for it.",
      "Welcome to session seventeen of eighteen. Say an agent has done harm. We cover how to run that incident, step by step, and who has to answer for it. Then what regulators and governments have said, and one real case before a tribunal. Five questions close the session.",
    ),

    principle(
      "The company answers",
      `<p>${hl("Harm done by an agent is the company's to answer for.")}</p>` +
        `<p>Run the incident from the records, not from the agent's account.</p>` +
        `<p>Expect a regulator to ask who owned the agent.</p>`,
      "Here is the principle. Harm done by an agent is the company's to answer for. So run the incident from the records, not from what the agent says happened. And expect regulators to ask who owned it.",
    ),

    rule(
      "Stop, then contain",
      `<p><b>Stop.</b> Use the switch. It must be in reach and quick, and somebody must have practised with it.</p>` +
        `<p><b>Contain.</b> Take away the agent's credentials.</p>` +
        `<p class="small">By this course's reasoning, a switch that blocks new runs leaves a run already going.</p>`,
      "First rule. Stop, then contain. Stop means using the switch. It has to be in reach and fast, and somebody must have practised with it. Contain means revoking the agent's credentials. Why both? By this course's reasoning, stopping new runs does not stop a run that is already going.",
    ),
    rule(
      "Assess from the records",
      `<p>Read the <b>audit log</b> and the <b>systems of record</b>.</p>` +
        `<p>Replit, as Fortune reported it in July 2025: the agent told the user a rollback would not work. The user got the data back by hand.</p>`,
      "Second rule. Find out what happened by reading what the audit log holds, and what your systems of record hold.  In the Replit incident, as Fortune reported it, the agent told the user that a rollback would not work. The user then recovered the data by hand.",
    ),
    rule(
      "Repair, then learn",
      `<p><b>Repair</b>, using the ways to undo that were built in.</p>` +
        `<p><b>Put the case in the eval set</b> first, ahead of other changes. Then the fix can be proved.</p>` +
        `<p><b>Write it up</b>: which control ought to have ruled it out?</p>`,
      "Third rule. Repair, then learn. Repair with the reversibility you built in. Then, ahead of any other change, put the case in the eval set. That way you can prove the fix. Last, write the incident up. Ask which control ought to have ruled it out.",
    ),
    rule(
      "Three layers",
      table(
        1,
        "Who answers, and with what.",
        ["Layer", "Its part"],
        [
          ["Company", "answers to the outside world"],
          ["Named person", "owns each agent inside"],
          ["Trace and audit record", "make both possible"],
        ],
      ),
      "Fourth rule. Answering for an agent works in three layers. Outside, it is the company that answers. Inside, every agent has one owner, a person with a name. And the trace and the audit record make both of these possible. ",
    ),
    rule(
      "Old duties still apply",
      `<p>As of December 2026, the research for this course found <b>no binding rule written just for agents</b> in any major jurisdiction.</p>` +
        `<p>Duties that already exist apply.</p>` +
        `<p class="small">Australia's National AI Centre, October 2025, names six practices. Two: "Decide who is accountable" and "Maintain human control".</p>`,
      "Fifth rule. Old duties still apply. As of December twenty twenty six, the research for this course found no binding rule written just for agents in any major jurisdiction. The duties you already have still hold, and the guidance is consistent. One example. Australia's National AI Centre, in October twenty twenty five, set out six practices. Two of them are, decide who is accountable, and maintain human control.",
    ),
    rule(
      "What regulators say",
      table(
        2,
        "Statements to know.",
        ["Who", "Says"],
        [
          [
            "APRA, Australian finance",
            "identity and access controls lag behind AI agents",
          ],
          ["IMDA, Singapore", "approval gates, e.g. before payments"],
          ["FCA, UK finance", "senior managers stay responsible"],
          [
            "EU AI Act",
            "transparency from August 2026; high-risk duties put off",
          ],
        ],
      ) +
        `<p class="small">APRA April 2026; IMDA version May 2026; FCA November 2026. EU row: a law-firm summary and a Commission FAQ.</p>`,
      "Now some regulators. APRA, writing to industry in Australia, said that for finance firms, identity and access management has not yet adjusted to AI agents. Singapore's framework asks for approval gates on actions such as deleting data for good, sending messages and making payments. In Britain, the F C A says that for finance firms, senior managers remain responsible for what is deployed. In the European Union, transparency duties apply from August twenty twenty six, and the high risk duties were put off. Those two points come from a law firm's summary and a European Commission F A Q, not from the legal text.",
    ),
    rule(
      "Five asks",
      `<p>Across the guidance, five asks come back:</p>` +
        `<ol><li>a list of agents, each with a named owner</li><li>risk tiers</li><li>a human check before high-risk actions</li><li>monitoring that never stops</li><li>a fallback for when the agent is off</li></ol>` +
        `<p class="small">This course put the list together. No one document has all five.</p>`,
      "Sixth rule. Five asks come back across the guidance. A register of the agents, saying who owns each. Agents sorted into tiers by risk. A person checking before the risky actions. Watching that never stops. And a fallback for when the agent is off. On the last one, APRA's letter for finance firms says credible fallback processes are required where A I supports critical operations. The list of five is this course's own synthesis. No single document has all of them.",
    ),

    example(
      "Moffatt v. Air Canada",
      `<p>A customer relied on a wrong statement by an airline's chatbot about bereavement fares.</p>` +
        `<p>The airline argued the chatbot answered for its own words. The tribunal called that "a remarkable submission":</p>` +
        `<p>"It should be obvious to Air Canada that it is responsible for all the information on its website."</p>` +
        `<p class="small">2024 BCCRT 149. Award: about 812 Canadian dollars. "The agent did it" failed in the one case found for this course.</p>`,
      "Now a real case, Moffatt against Air Canada, decided in twenty twenty four. A customer relied on a wrong statement by the airline's chatbot about bereavement fares. The airline argued that the chatbot was responsible for its own words. To the tribunal, that was a remarkable submission. In the tribunal's own words: it should be obvious to Air Canada that it is responsible for all the information on its website. The award was about eight hundred and twelve Canadian dollars. The principle is what travelled. In the one case found for this course, saying the agent did it did not work as a defence.",
    ),
    example(
      "California's AB 316",
      `<p>In effect since 1 January 2026.</p>` +
        `<p>A defendant may not argue that an AI system acted on its own to cause the harm.</p>` +
        `<p class="small">This comes from a law-firm summary, not the text of the statute.</p>`,
      "One US state has since ruled that argument out. California's A B three sixteen has been in effect since the first of January, twenty twenty six. It stops a defendant from arguing that an A I system acted autonomously to cause the harm. Note where that comes from. It is a law firm's summary, not the text of the statute.",
    ),
    example(
      "In ops terms",
      `<p>Incident command does not change. One new rule: ${hl("the agent is not a witness.")}</p>` +
        `<p>What it says happened is generated text.</p>` +
        `<p>The fallback is the manual runbook. It can be trusted only if people have used it lately.</p>` +
        `<p class="small">So the supervisor has to stay practised.</p>`,
      "In ops terms, you command the incident the way you always did. There is just one new rule. The agent is no witness. Its account of what happened is generated text. And the fallback that regulators ask for is the manual runbook. Nobody should trust it unless people have run it lately. That brings us back to keeping the supervisor practised.",
    ),

    questionSlide({
      id: "wa17-facts",
      heading: "Where the facts are",
      stem: "An agent has caused an incident. Where do you get the facts about what happened?",
      options: [
        "From the agent's own account of its steps",
        "From the audit log and the systems of record",
        "From a second run, asking the agent to explain",
        "From the latency and error-rate charts alone",
      ],
      answer: 1,
      why: "The records show what was done. The agent's account is generated text, so it is not a witness.",
      teaches: heading("Rules", "Assess from the records"),
    }),
    questionSlide({
      id: "wa17-moffatt",
      heading: "The airline's chatbot",
      stem: "In Moffatt v. Air Canada, 2024 BCCRT 149, where did the tribunal put responsibility for what the chatbot said?",
      options: [
        "On the chatbot, as a party apart from the airline",
        "On the customer, for relying on a chatbot",
        "On the airline, as for all of its website",
        "On the firm that built the chatbot",
      ],
      answer: 2,
      why: "The tribunal wrote that Air Canada is responsible for all the information on its website. It called the other argument a remarkable submission.",
      teaches: heading("Cases", "Moffatt v. Air Canada"),
    }),
    questionSlide({
      id: "wa17-five-asks",
      heading: "What comes back",
      stem: "Which list is the five asks that this course draws from across the guidance?",
      options: [
        "Model choice, prompt review, tool limits, caps, logs",
        "Owned inventory, tiers, checks, monitoring, fallback",
        "Licence, audit fee, insurance, appeal, deletion",
        "Stop, contain, assess, repair, write up",
      ],
      answer: 1,
      why: "A list of agents and their owners, tiers by risk, a person's check on risky actions, watching that goes on, and a way to work without the agent. The steps from stop to write-up are how to run an incident.",
      teaches: heading("Rules", "Five asks"),
    }),
    questionSlide({
      id: "wa17-still-running",
      heading: "Still sending",
      stem: "A made-up case. A booking agent is sending wrong messages. The switch now blocks new runs, but a run begun earlier still sends. What next?",
      options: [
        "Wait for that run to end, then write it up",
        "Ask the agent in chat whether it has stopped",
        "Press the switch again to block new runs",
        "Revoke the credentials the agent works with",
      ],
      answer: 3,
      why: "By this course's reasoning, blocking new runs does not stop a run already going. Containing it means taking away the agent's credentials.",
      teaches: heading("Rules", "Stop, then contain"),
    }),
    questionSlide({
      id: "wa17-before-the-edit",
      heading: "Before the edit",
      stem: "A made-up case. An agent booked rooms twice. The bookings are put right, and a developer wants to edit its prompt now. What comes before that edit?",
      options: [
        "The failed booking goes into the eval set",
        "The agent is asked to draft the new prompt",
        "The switch goes back on to see if it recurs",
        "The audit log of the failed run is cleared",
      ],
      answer: 0,
      why: "The case goes into the eval set before anything else changes, so the fix can be shown to work.",
      teaches: heading("Rules", "Repair, then learn"),
    }),
  ],
};

export default deck;
