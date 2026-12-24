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
import { EIGHT_BOXES } from "./workflow-agents/figures";

/**
 * Session 9 of the workflow agents course: a reference architecture in eight boxes. Principle:
 * eight parts, the model in one. Rules: the drawing, the boxes, identity, three layers on sale.
 * Cases: list prices, then 12 cents against 99 cents. Every fact is in
 * `workflow-agents/sources.md`.
 */

const deck: DeckSource = {
  id: "workflow-agents-09-eight-boxes",
  version: 1,
  title: "A reference architecture in eight boxes",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session nine of eighteen. Eight parts make up a serious agent system, and only one of them holds the model. Facts as of December 2026.",
      "Welcome to session nine of eighteen. How is an agent system put together? This session draws it as eight boxes. We walk through the boxes, stay a while on identity, and then ask whether to build or to buy. Five questions close the session.",
    ),

    principle(
      "One box holds the model",
      `<p>${hl("Serious agent systems all share eight parts.")}</p>` +
        `<p>Only one of the eight holds the model.</p>` +
        `<p>The other seven are where most of the engineering and safety work is.</p>`,
      "Here is the principle. Serious agent systems all share eight parts. Only one of the eight holds the model. The other seven are where most of the engineering and safety work is.",
    ),

    rule(
      "The eight boxes",
      figure(
        EIGHT_BOXES,
        1,
        "Boxes 6 and 8 touch all above. A synthesis of vendor designs, not a standard.",
      ),
      "Here is the drawing. A trigger starts a run. Orchestration holds the order of steps, with a human inbox beside it. The agent runtime has the model. The tool gateway leads to the sandbox and to the systems of record. Identity, and observability, touch everything above them. The model sits in box three only. This layout is a synthesis across vendor designs, not a standard.",
    ),
    rule(
      "What starts and runs it",
      `<ul><li><b>Triggers:</b> what starts a run: an event, a timetable, a message in a chat.</li>` +
        `<li><b>Orchestration:</b> a durable workflow, in charge of which step comes next, of retrying and of waiting.</li>` +
        `<li><b>Agent runtime:</b> where the model runs in its loop, with its context and caps on turns and money.</li></ul>` +
        `<p class="small">On its managed agents, LangChain reports, schedules start over 70% of runs, not a person typing. Its own figure.</p>`,
      "The first three boxes. Triggers are what start a run: an event, a timetable, or a message in a chat. Orchestration is a durable workflow. It is in charge of which step comes next, of retrying, and of waiting. The agent runtime is where the model runs in its loop, with its context and its caps on turns and money. On its managed agents, LangChain reports, schedules start over seventy percent of runs, rather than a person typing. That is its own figure.",
    ),
    rule(
      "Doors and walls",
      `<p><b>Tool gateway:</b> every call to another system goes through it. It keeps the schemas, checks policy and holds the credentials.</p>` +
        `<p><b>Sandbox:</b> the place for running code and handling files. What it may reach on disk and network is limited.</p>`,
      "Next, the door and the walls. Every call to another system goes through the tool gateway. It keeps the schemas, checks policy, and holds the credentials. The sandbox is the place for running code and handling files. What it may reach, on disk and over the network, is limited.",
    ),
    rule(
      "Rules, people, proof",
      `<p><b>Identity and policy:</b> the agent's own name, the party it acts for, and the limits on what it does.</p>` +
        `<p><b>Human inbox:</b> a person gets approvals to give, questions to answer and cases handed over.</p>` +
        `<p><b>Observability and evals:</b> traces and metrics, plus tests that a release must pass.</p>`,
      "The last three. Identity and policy covers the agent's own name, the party it acts for, and the limits on what it does. In the human inbox a person gets approvals to give, questions to answer, and cases handed over. Observability and evals means traces and metrics, plus the tests that a release must pass.",
    ),
    rule(
      "Identity is unsettled",
      `<p>Give the agent an <b>identity of its own</b>, apart from the user who launched it and from the host service.</p>` +
        `<p>An IETF draft:</p>` +
        `<p>“Static API keys are an antipattern for agent identity.”</p>` +
        `<p class="small">A draft, not a settled standard.</p>`,
      "Identity is the unsettled box. Give the agent an identity of its own, apart from the user who launched it and from the host service. The clearest wording is in a draft from the I E T F. It says: static A P I keys are an antipattern for agent identity. Remember that this is a draft, not a settled standard.",
    ),
    rule(
      "Keys stay outside the model",
      `<p>The same draft: “The Large Language Model MUST NOT have access to an agent's credentials”.</p>` +
        `<p>${hl("So the gateway keeps credentials that expire soon, and adds them to each call itself.")}</p>` +
        `<p>No token reaches the model: it gets the names of tools and what they return.</p>` +
        `<p class="small">Microsoft's agent identities add a sponsor: the person or group recorded as accountable. A vendor feature, not a standard.</p>`,
      "The same draft says the model must not be able to reach the credentials of an agent. In practice, the gateway keeps credentials that expire soon, and adds them to each call itself. No token reaches the model. It gets the names of tools, and what they return. Microsoft's agent identities add a sponsor. That is a person or a group recorded as accountable for the agent. It is a vendor feature, not a standard.",
    ),
    rule(
      "Build or buy: three layers",
      table(
        1,
        "Three layers.",
        ["You get", "You still own"],
        [
          [
            `Ready agent<br><span class="small">Managed product: Fin, Agentforce</span>`,
            "policy, content, review",
          ],
          [
            `Loop, sandbox run for you<br><span class="small">Hosted harness: vendor platforms</span>`,
            "tools, policy, approvals, evals",
          ],
          [
            `Loop as a library<br><span class="small">Claude Agent SDK</span>`,
            "everything else",
          ],
        ],
      ) +
        `<p class="small">Also LangGraph, OpenAI Agents SDK: not checked.</p>` +
        `<p class="small">Java: Spring AI 2.1, available since November 2026. LangChain4j: not checked.</p>`,
      "Build or buy? Three layers are on sale. A managed agent product comes ready to do one job, and you pay by the outcome, the conversation or the seat. You still own the policy, the content and the review. A hosted harness runs the loop and a sandbox for you. You still own the tools, the policy, the approvals and the evals. A harness library is the loop as code that you host. Everything else is yours. LangGraph and the OpenAI Agents SDK are only examples here, and were not checked. For Java, Spring AI two point one has been available since November twenty twenty six. LangChain 4 J was not checked.",
    ),

    example(
      "List prices",
      table(
        2,
        "From the vendors' pages, 24 December 2026, in US dollars.",
        ["What", "Price"],
        [
          ["Fin", "0.99 per outcome"],
          ["Salesforce Agentforce", `2 per conversation; also credits`],
          ["Claude Sonnet 5.6", "per million tokens: 2 in, 10 out"],
          [
            "Claude Haiku 5.5",
            `per million tokens: from 0.10 in, 0.50 out, for prompts to 100,000 tokens`,
          ],
        ],
      ) +
        `<p class="small">For Fin, an outcome can be: a resolution that is confirmed, no further request from the customer, or a finished procedure, a handoff at its end included.</p>`,
      "Prices show the trade. These are list prices from the vendors' pages on the twenty fourth of December, twenty twenty six. Fin charges ninety nine cents per outcome. For Fin, an outcome can be a resolution that is confirmed, a customer who asks for nothing further, or a finished procedure, with a handoff at its end included. Agentforce charges two dollars per conversation, and also sells credits per action and per user. The two Claude models are priced per million tokens, as the table shows.",
    ),
    example(
      "12 cents against 99",
      `<p>As an illustration: handling one ticket with eight calls to a mid-tier model uses about <b>12 US cents</b> of tokens, with no caching counted.</p>` +
        `<p>Fin's list price: <b>99 cents</b> per outcome.</p>` +
        `<p>${hl("The gap is what the product charges for the other seven boxes.")}</p>` +
        `<p class="small">Such as integrations, approvals, monitoring and hosting. Cheap or not depends on how many you would otherwise build. Session 11 shows the sum.</p>`,
      "Now set two numbers side by side. As an illustration, handling one ticket with eight calls to a mid-tier model uses about twelve US cents of tokens, with no caching counted. Fin's list price is ninety nine cents per outcome. The gap is what the product charges for the other seven boxes, such as integrations, approvals, monitoring and hosting. Is that cheap? It depends on how many of those boxes you would otherwise build yourself. Session eleven shows the sum behind the twelve cents.",
    ),
    example(
      "In ops terms",
      table(
        3,
        "The boxes as infrastructure.",
        ["Box", "Read it as"],
        [
          ["tool gateway", "an authorising API gateway"],
          ["orchestration", "workflow engine"],
          ["human inbox", "ticket queue"],
          ["box 8", "telemetry stack and test suite"],
          ["model", "a flaky dependency: give it a timeout and a budget"],
        ],
      ) +
        `<p class="small">Only the model's failure is new: confident wrong answers with a 200.</p>`,
      "In ops terms, read the drawing as infrastructure. Think of the tool gateway as an authorising A P I gateway, and of orchestration as a workflow engine. The inbox works like a ticket queue. Box eight is a telemetry stack plus a test suite. And the model is one more dependency you cannot fully trust, so give it a timeout and a budget. Only its way of failing is new. It returns confident wrong answers with a two hundred.",
    ),

    questionSlide({
      id: "wa09-five-boxes",
      heading: "Name five",
      stem: "Which list names five of the eight boxes?",
      options: [
        "Model, prompt, tools, context, memory",
        "Triggers, orchestration, tool gateway, sandbox, human inbox",
        "Triggers, model, API keys, sandbox, dashboard",
        "Managed product, hosted harness, library, gateway, inbox",
      ],
      answer: 1,
      why: "The eight are: triggers, orchestration, agent runtime, tool gateway, sandbox, identity and policy, human inbox, and observability and evals.",
      teaches: heading("Rules", "The eight boxes"),
    }),
    questionSlide({
      id: "wa09-never-access",
      heading: "Out of reach",
      stem: "The IETF draft says the model must not have access to what?",
      options: [
        "The names of the tools",
        "The results of its tool calls",
        "The agent's credentials",
        "Any data from a system of record",
      ],
      answer: 2,
      why: "Credentials stay in the gateway, which adds them to calls. No token reaches the model.",
      teaches: heading("Rules", "Keys stay outside the model"),
    }),
    questionSlide({
      id: "wa09-paying-for",
      heading: "Beyond tokens",
      stem: "What are you paying a managed agent product for, beyond tokens?",
      options: [
        "A model that cannot be bought by the token",
        "Writing your policy and reviewing the work",
        "The other seven boxes, such as approvals and hosting",
        "Nothing: its price is the token price",
      ],
      answer: 2,
      why: "The gap between token cost and price is what the product charges for the other seven boxes. Policy, content and review stay yours.",
      teaches: heading("Cases", "12 cents against 99"),
    }),
    questionSlide({
      id: "wa09-which-layer",
      heading: "Which layer",
      stem: "A made-up case. A team wants the loop and a sandbox run for it, and will keep its own tools, approvals and evals. Which layer fits?",
      options: [
        "A managed agent product",
        "A harness library",
        "A hosted harness",
        "A durable workflow alone",
      ],
      answer: 2,
      why: "A hosted harness runs the loop and a sandbox for you. A library is hosted by you. A managed product is a finished agent for one job.",
      teaches: heading("Rules", "Build or buy: three layers"),
    }),
    questionSlide({
      id: "wa09-the-gap",
      heading: "The gap on 300",
      stem: "A made-up case. 300 tickets each end in one Fin outcome at 0.99 dollars. Take the illustration of 12 cents in tokens a ticket, before caching. How large is the gap?",
      options: ["36 dollars", "261 dollars", "297 dollars", "333 dollars"],
      answer: 1,
      why: "0.99 less 0.12 is 0.87 dollars a ticket, and 300 tickets make 261 dollars. That gap is the charge for the other seven boxes.",
      teaches: heading("Cases", "12 cents against 99"),
    }),
  ],
};

export default deck;
