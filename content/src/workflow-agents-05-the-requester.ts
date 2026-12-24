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
 * Session 5 of the workflow agents course: the requester. Principle: a good agent feels like a
 * good ticket desk. Rules: start where the request is, answer with something to check, say it
 * is an AI, show work and ask once at most, keep a way to a person, hand over early. Cases:
 * Mia and the dented tin (invented), the Taobao experiment. Every fact is in
 * `workflow-agents/sources.md`.
 */

const MADE_UP = `<p class="small">A made-up case</p>`;

const deck: DeckSource = {
  id: "workflow-agents-05-the-requester",
  version: 1,
  title: "The requester: asking and getting an answer",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session five of eighteen. What is it like to ask an agent for something? It should feel like a good ticket desk.",
      "Welcome to session five of eighteen. This one looks at the person who asks. We cover where the request starts, what comes back, what the person needs to see, and when a human takes over. Then an invented case and a field experiment. Five questions close the session.",
    ),

    principle(
      "A good ticket desk",
      `<p>${hl("To the asker, a good agent is like a well run ticket desk.")}</p>` +
        `<ul><li>It says what it is</li><li>It shows it is working</li><li>It returns something you can check</li><li>It gets you to a person when it should</li></ul>`,
      "Here is the principle. Think of a ticket desk that is run well. To the one asking, a good agent should feel the same. It says what it is. It shows that it is working. It comes back with something you can check. And it gets you to a person when it should.",
    ),

    rule(
      "Start where people are",
      `<p>Take the request where people already work.</p>` +
        `<p>Stripe says its run “starts in a Slack message and ends in a pull request which passes CI”.</p>` +
        `<p class="small">The request is one sentence. What returns can be reviewed: a drafted reply, a ticket update, a pull request.</p>`,
      "First rule. Take the request where people already work. The deployments in this course do that. Stripe describes how its coding agents run. A run starts in a Slack message, and it ends in a pull request that passes its automatic checks. So the person asks in one sentence. What comes back is a piece of work that somebody can review.",
    ),
    rule(
      "Answer with an artefact",
      `<p>Send something a person can check, not a claim of “done”.</p>` +
        `<p>Uber's finance agent replies in Slack. It gives the number, a table and the query behind them.</p>` +
        `<p class="small">Cognition's engineers: “We review the PR, not the logs.” A PR is a pull request.</p>`,
      "Second rule. Answer with an artefact, something a person can look at and check. A claim that the job is done cannot be checked. Uber's finance agent replies in Slack. It gives the number, a table, and the query behind them. So the reader can check where the number came from. Cognition's engineers put it this way about their own coding agent. We review the pull request, not the logs.",
    ),
    rule(
      "Say it is an AI",
      `<p>Cursor, April 2025: a support bot invented a policy, and Fortune reported users cancelling.</p>` +
        `<p>After that, the firm promised that email replies from AI would be “clearly labeled as such”.</p>` +
        `<p class="small">EU AI Act, Article 50: transparency duties apply from 2 August 2026. Date from a Commission FAQ, not from the legal text.</p>`,
      "Third rule. The person should see that they are talking to an AI. In April twenty twenty five, a support bot at the coding tool Cursor invented a policy. Fortune reported users cancelling their subscriptions. The firm then promised to label its AI email replies clearly. There is law too. Transparency duties in Article fifty of the EU AI Act apply from the second of August, twenty twenty six. That date is taken from a European Commission page of questions and answers, not from the legal text.",
    ),
    rule(
      "Show work, ask once",
      `<p><b>Show that it is working.</b> A status line beats silence.</p>` +
        `<p><b>Ask one question back at most.</b></p>` +
        `<p class="small">With more than one, the person is doing the agent's job.</p>`,
      "Fourth rule, in two halves. First, show that it is working. A status line beats silence. Second, ask at most one question back. Once you ask more than one, the person is doing the agent's job for it.",
    ),
    rule(
      "A way to a person",
      `<p>Gartner surveyed 3,566 customers: <b>87%</b> said access to a human is essential.</p>` +
        `<p>A second release from the same survey: only <b>27%</b> would try a chatbot again after a negative experience.</p>`,
      "Fifth rule. Always give a way to a person. Gartner surveyed about three and a half thousand customers. Eighty seven percent of them said that access to a human is essential. A second release from the same survey gives the other side. Only twenty seven percent of customers would try a chatbot again after a negative experience.",
    ),
    rule(
      "Hand over early",
      `<p>Pass the person on <b>early</b>, with the context. Do not hold them in a loop first.</p>` +
        `<p>On Salesforce's help site, people get about 4% of conversations. The company calls that share “purposeful”.</p>` +
        `<p class="small">The share is its own figure.</p>`,
      "Sixth rule. When a person is needed, hand over early, and hand over the context. Do not hold someone in a loop first. Salesforce says that on its help site, people get about four conversations in a hundred. It calls that share purposeful. That is the company's own figure.",
    ),

    example(
      "Mia and the dented tin",
      MADE_UP +
        `<p>Mia, a customer of the tea shop, writes: her tin arrived dented, the seal broken.</p>` +
        `<p>At once: an AI assistant is looking, and a person can step in.</p>` +
        `<p>The order and the returns policy answer its questions, so it asks her <b>nothing</b>.</p>`,
      "Now a made-up case, from the tea shop. Mia writes that her tin arrived dented and the seal is broken. Straight away she gets a note. It says an AI assistant is looking at it, and that a person can step in. Next, the agent looks up the order and reads the policy on returns. Those two tell it what it needs, so there are no questions for Mia.",
    ),
    example(
      "What Mia gets back",
      MADE_UP +
        `<p>Two minutes later, a reply:</p>` +
        `<ul><li>it quotes the policy section</li><li>24 dollars is going back to her card</li><li>the tin is hers to keep</li></ul>` +
        `<p>Final line: send “person” to reach staff.</p>` +
        `<p class="small">An angry Mia, or a gap in the policy: staff take over and see all that happened.</p>`,
      "Two minutes later she gets her reply. It quotes the section of the policy it rests on, so she can check it. It says that twenty four dollars is on its way back to her card, and that the tin is hers to keep. One last line tells her to send the word person if she wants staff. Mia has no need of it. Had she been angry, or had the policy left her case open, somebody on the team would have taken over, and seen everything so far.",
    ),
    example(
      "A field experiment",
      `<p>Alibaba's Taobao: 647 service staff, about 680,000 chats. Handed-over chats against matched ones people took from the start.</p>` +
        table(
          1,
          "Ratings of handed-over chats.",
          ["Why handed over", "Rating"],
          [
            ["technical reasons", "about the same"],
            ["customer upset", "about 0.93 lower"],
          ],
        ) +
        `<p class="small">Five-point scale. A preprint. The guide's own reading: early handover costs little; looping people first does the damage.</p>`,
      "Now a real study, a field experiment at Alibaba's Taobao. It had six hundred and forty seven service staff and about six hundred and eighty thousand chats. Chats that the agent handed to a person were compared with matched chats that people handled from the start. Handed over for technical reasons, they were rated about the same. Handed over because the customer was upset, the score was about nought point nine three points lower, on a scale of five. It is a preprint. The guide's own reading is that an early handover costs little, and the damage comes from holding people in a loop first.",
    ),
    example(
      "In ops terms",
      `<p>The asker's contract is that of any queue:</p>` +
        `<p>${hl("acknowledge, show status, resolve or escalate")}</p>` +
        `<p>A loop that keeps a customer is a queue with no dead-letter path. Gartner calls these “containment traps”.</p>` +
        `<p class="small">Count escalations as a healthy outcome, not a failure.</p>`,
      "In ops terms, this is the contract of any queue. Acknowledge the request. Show its status. Then resolve it or escalate it. An agent that keeps a customer going round in a loop is like a queue with no dead letter path. Gartner's release of September twenty twenty six calls these containment traps. So measure escalations as a healthy outcome, not as a failure of the automation.",
    ),

    questionSlide({
      id: "wa05-four-things",
      heading: "What the asker sees",
      stem: "Besides a result to check, which four things should the asker get?",
      options: [
        "It is an AI, it is working, one question at most, a way to a person",
        "It is an AI, its full logs, its model name, a way to a person",
        "It is working, its cost, its confidence score, one question at most",
        "Its plan, its full logs, every question it has, a way to a person",
      ],
      answer: 0,
      why: "The person needs to know it is an AI and that it is working, to be asked one question at most, and to have a way to a person.",
      teaches: heading("Rules", "Show work, ask once"),
    }),
    questionSlide({
      id: "wa05-taobao",
      heading: "When it hurt",
      stem: "In the field experiment at Alibaba's Taobao, a preprint, which handed-over chats were rated clearly lower than chats people took from the start?",
      options: [
        "All chats that were handed over, for any reason",
        "Those handed over for technical reasons",
        "Those handed over because the customer was upset",
        "Those handed over very early, in the first messages",
      ],
      answer: 2,
      why: "With an upset customer, the rating fell by about 0.93 on a scale of five. Technical handovers scored about the same.",
      teaches: heading("Cases", "A field experiment"),
    }),
    questionSlide({
      id: "wa05-artefact",
      heading: "Why an artefact",
      stem: "Why should the answer come back as something like a reply, a table with its query or a pull request?",
      options: [
        "So the agent uses fewer words",
        "So a person can check it",
        "So the request can stay one sentence",
        "So nobody needs a way to a person",
      ],
      answer: 1,
      why: "An artefact can be reviewed. A claim of “done” cannot.",
      teaches: heading("Rules", "Answer with an artefact"),
    }),
    questionSlide({
      id: "wa05-late-parcel",
      heading: "No rule for this",
      stem: "A made-up case. A cross customer asks an agent for 40 dollars for a late parcel. The policy says nothing on lateness. What should the agent do?",
      options: [
        "Ask more until a rule fits",
        "Repeat that there is no rule",
        "Ask them to write to staff afresh",
        "Hand over now, with history",
      ],
      answer: 3,
      why: "Hand over early, with the context. The guide's own reading is that looping people first does the damage.",
      teaches: heading("Cases", "What Mia gets back"),
    }),
    questionSlide({
      id: "wa05-zero-target",
      heading: "A new target",
      stem: "A made-up case. 60 of an agent's 1,000 chats went to a person. A manager wants zero. Best reply?",
      options: [
        "Agree: each handover is a failure",
        "Keep it: handing over is healthy, and loops are not",
        "Agree: retry many times first",
        "Stop counting handovers",
      ],
      answer: 1,
      why: "Escalating is a proper end of a request. A zero target pushes the agent to keep people looping.",
      teaches: heading("Cases", "In ops terms"),
    }),
  ],
};

export default deck;
