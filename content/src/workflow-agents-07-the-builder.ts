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
 * Session 7 of the workflow agents course: the builder. Principle: write down how the work is
 * done, then earn autonomy a slice at a time, on evidence. Rules: the staircase, review before
 * autonomy, what surprises builders, the bar agreed first. Cases: a made-up builder at the tea
 * shop, week by week. Every fact is in `workflow-agents/sources.md`.
 */

const MADE_UP = `<p class="small">A made-up case</p>`;

const deck: DeckSource = {
  id: "workflow-agents-07-the-builder",
  version: 1,
  title: "The builder: from a written policy to a narrow slice of autonomy",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session seven of eighteen. How does a builder get from a written policy to an agent that acts alone on one narrow kind of case?",
      "Welcome to session seven of eighteen. This one is about the builder. We look at the steps from a written policy to a narrow slice of autonomy. Then what surprises builders on the way. Then a tea shop, week by week. Five questions close the session.",
    ),

    principle(
      "Write it, then earn it",
      `<p>${hl("Most of the building work is putting on paper how the job gets done.")}</p>` +
        `<p>After that, the agent is trusted a little more at a time, as the evidence comes in.</p>`,
      "Here is the principle. Most of the work of building an agent is putting on paper how the job gets done. After that, the agent is trusted a little more at a time, as the evidence comes in.",
    ),

    rule(
      "The staircase",
      table(
        1,
        "Five steps, in order.",
        ["Step", "What happens"],
        [
          ["1", "policy in plain words"],
          ["2", "hook up its data"],
          ["3", "recommend only"],
          ["4", "read its reasoning on real cases"],
          ["5", "a narrow slice alone"],
        ],
      ) +
        `<p>At step 4, fix the <b>policy</b>, the <b>data</b> or the <b>instructions</b>.</p>` +
        `<p class="small">Ramp and Microsoft publish setup guides with roughly these steps. Step 2 is added by the study guide this course follows, not by the vendors named here.</p>`,
      "The first rule is a staircase of five steps. One, put the policy in plain words. Ramp's setup lets you start from a template, a policy you already have, or a file you upload, and an admin checks what comes out. Two, hook up the data that the policy talks about: orders, entitlements and history. Three, recommend only: the agent says what it would do, and does nothing. Four, study how it reasoned about real cases, then repair the policy, the data or the instructions. Five, let it act alone on a narrow slice. Ramp and Microsoft publish setup guides with roughly these steps. Step two is added by the study guide this course follows, not by the vendors named here.",
    ),
    rule(
      "Review first, then a slice",
      `<p>Microsoft, on its operations agent:</p>` +
        `<p>“Start with review mode. Observe what the agent recommends for two to four weeks. When you find patterns you consistently approve, switch those specific triggers to Autonomous.”</p>` +
        `<p class="small">For example: one category under one amount.</p>`,
      "Microsoft's guidance for its operations agent puts the last two steps clearly. Start with review mode. Observe what the agent recommends for two to four weeks. When you find patterns you consistently approve, switch those specific triggers to Autonomous. So a slice is narrow, for example one category under one amount.",
    ),
    rule(
      "The paper is not ready",
      `<p><b>Unwritten rules.</b> LangChain asked 1,106 practitioners (November and December 2026): for 41%, business logic took the most time before going live.</p>` +
        `<p><b>Messy content.</b> At Salesforce, old pages disagreed with new ones. It also found its sales agent, asked about a lead, answering “I don't know” some 30% of the time; after a data clean-up, below 10%.</p>` +
        `<p class="small">LangChain's is a vendor's own survey. The Salesforce rate is its own figure.</p>`,
      "Now what surprises builders. First, the rules are often not written anywhere. LangChain asked eleven hundred and six practitioners, in November and December of twenty twenty six. For forty one percent of them, business logic took the most time before going live. That is a vendor's own survey. Second, the content is messy. At Salesforce, old pages disagreed with new ones. It also found its sales agent, asked about a lead, answering, I don't know, some thirty percent of the time. After a data clean up, that was below ten percent. This is its own figure.",
    ),
    rule(
      "Old decisions are not the answer key",
      `<p>Ramp's engineers, it <b>is reported</b>, found that people had said yes to things the policy ruled out.</p>` +
        `<p>So they built and reviewed test sets of their own.</p>` +
        `<p>People make exceptions and mistakes.</p>` +
        `<p class="small">Secondhand: their post could not be opened.</p>`,
      "Third, what people decided in the past is not a clean answer key. It is reported that Ramp's engineers found that people had said yes to things the policy ruled out. So they built and reviewed test sets of their own. That is secondhand, because their post could not be opened.",
    ),
    rule(
      "Hard rules can backfire",
      `<p>Salesforce gave its agent a list of competitor names it must never mention.</p>` +
        `<p>The list <b>blocked legitimate answers</b>.</p>` +
        `<p>A plain instruction replaced it.</p>`,
      "Fourth, hard rules can backfire. Salesforce had a list of competitor names that the agent must never mention. The list blocked legitimate answers. It was replaced with a plain instruction.",
    ),

    example(
      "Agree the bar before you build",
      `<p>Anthropic, on its customer work: settle the <b>acceptance criteria</b> at design time, ahead of any building.</p>` +
        `<p>“a bar that keeps moving is a common reason a go-live is delayed”</p>` +
        `<p class="small">Go-lives also fail with no single decider, or no named owner or rollback trigger for operations.</p>`,
      "A real example, from Anthropic's account of how its engineers build agents for customers. Settle the acceptance criteria at design time, ahead of any building. As the account puts it, a bar that keeps moving is a common reason a go-live is delayed. Go lives also fail with no single decider, or no named owner or rollback trigger for operations.",
    ),
    example(
      "Weeks 1, 2",
      MADE_UP +
        `<p>A builder at the tea shop.</p>` +
        `<p><b>Week 1.</b> She puts the returns policy in four short sections. Nobody had settled partial refunds or gifts, so she asks the owner and notes the answers.</p>` +
        `<p><b>Week 2.</b> Five tools, a gate, a database. The agent shadows each new ticket: a draft and a record, with nothing sent to the customer.</p>`,
      "Now a made up case, the builder at the tea shop. In week one she puts the returns policy in four short sections. Nobody had settled partial refunds or gifts. So she asks the owner, and notes the answers. In week two there are five tools, a gate and a database. The agent shadows each new ticket. It makes a draft and a record, and sends the customer nothing.",
    ),
    example(
      "Week 3: the disagreements",
      MADE_UP +
        `<p>She and Sam compare 100 shadow cases with the staff's real choices.</p>` +
        table(
          2,
          "The 12 that disagree.",
          ["Cause", "Cases"],
          [
            ["policy gaps", "7"],
            ["bad order data", "3"],
            ["the agent wrong", "2"],
          ],
        ),
      "In week three she and Sam compare one hundred shadow cases with the choices staff really made. Twelve disagree. Seven are gaps in the policy. Three are bad order data. Two are the agent being wrong.",
    ),
    example(
      "Weeks 4, 6",
      MADE_UP +
        `<p><b>Week 4.</b> A refund now arrives as a card to approve. For small ones, damaged on arrival, Sam hardly ever changes a thing.</p>` +
        `<p><b>Week 6.</b> ${hl("Only that slice, below 30 dollars, runs by itself.")}</p>` +
        `<p>The rest still waits on a card.</p>`,
      "In week four a refund now arrives as a card to approve. For the small ones, damaged on arrival, Sam hardly ever changes a thing. In week six, only that slice, below thirty dollars, runs by itself. The rest still waits on a card.",
    ),
    example(
      "In ops terms",
      `<p>Treat it like putting a new service live:</p>` +
        `<ul><li>the runbook comes first</li><li>then dashboards, then traffic</li><li>shadow, canary, full load</li><li>a rollback that was tried out</li></ul>` +
        `<p class="small">McKinsey quotes a business leader: “Onboarding agents is more like hiring a new employee versus deploying software.” For an SRE it is both.</p>`,
      "In ops terms, treat it like putting a new service live. The runbook comes first. Dashboards go up before traffic arrives. Shadow traffic, then a canary, then full load. And the rollback is one you have tried out. McKinsey quotes a business leader. Onboarding agents is more like hiring a new employee versus deploying software. For an SRE it is both: a new hire whose work ships through the release process.",
    ),

    questionSlide({
      id: "wa07-staircase",
      heading: "Five steps",
      stem: "Which is the staircase of five steps, in order?",
      options: [
        "Data, policy, full autonomy, recommend only, review",
        "Policy, data, recommend only, read reasoning, narrow slice",
        "Policy, data, narrow slice, recommend only, read reasoning",
        "Tools, model, recommend only, full autonomy, audit",
      ],
      answer: 1,
      why: "First the policy and its data. Then advice with no action, then a study of real cases, and last a narrow slice.",
      teaches: heading("Rules", "The staircase"),
    }),
    questionSlide({
      id: "wa07-past-decisions",
      heading: "An answer key",
      stem: "Ramp's engineers are reported to have met what problem with past human decisions as an answer key?",
      options: [
        "The past cases were too few to measure anything",
        "Staff refused to have their old decisions reviewed",
        "People had said yes to things the policy ruled out",
        "The agent copied old decisions word for word",
      ],
      answer: 2,
      why: "People make exceptions and mistakes, so the engineers built test sets of their own. Secondhand: their post could not be opened.",
      teaches: heading("Rules", "Old decisions are not the answer key"),
    }),
    questionSlide({
      id: "wa07-bar",
      heading: "Before building",
      stem: "In Anthropic's account of delivering agents for customers, what should be agreed before building starts?",
      options: [
        "The acceptance criteria",
        "The final wording of the instructions",
        "The model and its price per ticket",
        "The date for full autonomy",
      ],
      answer: 0,
      why: "They are settled at design time. A target that shifts is a common cause of a late go-live.",
      teaches: heading("Cases", "Agree the bar before you build"),
    }),
    questionSlide({
      id: "wa07-disagree",
      heading: "Nine that differ",
      stem: "A made-up case. Of 40 cases, the agent and staff differ on 9: 5 lack a policy rule, 3 had wrong data, 1 is an agent error. Which work fixes most?",
      options: [
        "Telling the agent to copy staff",
        "Cleaning the order data",
        "Going live and watching",
        "Writing the missing rules",
      ],
      answer: 3,
      why: "Most of the 9 are policy gaps. Studying real cases shows what to fix: policy, data or instructions.",
      teaches: heading("Rules", "The staircase"),
    }),
    questionSlide({
      id: "wa07-slice",
      heading: "What goes automatic",
      stem: "A made-up case. In review mode, staff always approve late-delivery vouchers under 8 dollars, but often change furniture claims. What next?",
      options: [
        "Automate both, check furniture later",
        "Automate only those vouchers",
        "Automate any claim under 8 dollars",
        "Wait until furniture agrees too",
      ],
      answer: 1,
      why: "Switch on only the pattern that is consistently approved: one category under one amount. The rest stays in review.",
      teaches: heading("Rules", "Review first, then a slice"),
    }),
  ],
};

export default deck;
