import {
  cols,
  env,
  figure,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { RULES } from "./financial-analysts/02-rules";
import { calendar, levelBars } from "./financial-analysts/charts";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
} from "./financial-analysts/common";
import {
  ORDERS_BY_TIME,
  usd,
  usdSay,
} from "./financial-analysts/harbour-roast";
import { OPENING_COST } from "./financial-analysts/statements";
import {
  brief,
  expansion,
  flow,
  payback,
  september,
} from "./financial-analysts/the-accounts";
import { actual } from "./financial-analysts/the-quarter";

/**
 * Session 2 of the financial analysts course: a month with Sam, who works in planning and
 * analysis inside Harbour Roast. Principle: the calendar decides the day. Rules: the flash, the
 * close, the explanation, the review, the forecast, then requests, clashes, the quarter and the
 * year. Cases: four days of one October, a typical day, and the early results of Starbucks. The
 * rules are in `02-rules.ts`, and the real facts in `sources.md`.
 */

/** Gift cards that the tills counted as sales. */
const GIFT_CARDS = 220_000;

const { morning, lunch, later } = ORDERS_BY_TIME;
const byTime = (name: string, t: { plan: number; actual: number }) => [
  name,
  String(t.plan),
  String(t.actual),
  `${t.actual > t.plan ? "+" : "−"}${String(Math.abs(t.actual - t.plan))}`,
];

const deck: DeckSource = {
  id: "financial-analysts-02-inside-month",
  version: 1,
  title: "Inside: a month with Sam",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 2 of 10. Sam works in planning and analysis inside Harbour Roast, a made-up café chain. We follow one month, from the first estimate to the new forecast, and the questions that arrive in between.",
      "Welcome to session two: a month with Sam. Sam is a financial analyst inside a company, in the team that most companies call FP and A, for financial planning and analysis. The company is Harbour Roast, our made-up chain of cafés. The month is October, and Sam is explaining the quarter that ended in September. We will see what fills the days, where the time really goes, and what Sam does when four people want something at once. First the principle, then ten rules, then six cases, one of them real. Five questions close the session.",
    ),

    principle(
      "The calendar decides the day",
      cols(
        figure(
          calendar({
            perRow: 5,
            cells: [
              { when: "Day 1", what: "Flash", tone: "amber" },
              { when: "Day 2", what: "Check" },
              { when: "Day 3", what: "Check" },
              { when: "Day 4", what: "Check" },
              { when: "Day 5", what: "Books\nclose", tone: "amber" },
              { when: "Day 6", what: "Explain", tone: "blue" },
              { when: "Day 7", what: "Explain", tone: "blue" },
              { when: "Day 8", what: "Review", tone: "blue" },
              { when: "Day 9", what: "Report", tone: "blue" },
              { when: "Day 10", what: "Forecast", tone: "green" },
              { when: "Day 11", what: "Forecast", tone: "green" },
              { when: "Day 12", what: "Forecast", tone: "green" },
              { when: "Day 13", what: "Forecast", tone: "green" },
              { when: "Day 14", what: "Forecast\ndue", tone: "green" },
              { when: "Day 15", what: "Projects" },
              { when: "Day 16", what: "Projects" },
              { when: "Day 17", what: "Projects" },
              { when: "Day 18", what: "Visit\ncafés" },
              { when: "Day 19", what: "Board", tone: "amber" },
              { when: "Day 20", what: "Results\nday", tone: "amber" },
            ],
          }),
          1,
          "Sam's October, the month after a quarter.",
        ),
        `<p>A month has three parts:</p>` +
          steps([
            "Get last month's numbers right.",
            "Explain them.",
            "Look ahead.",
          ]) +
          `<p>Then projects, and whatever people ask for, on any day.</p>` +
          `<p>Tell Sam the day, and Sam can tell you the work.</p>`,
      ),
      "If you want to know what Sam is doing today, look at the calendar. The month has a shape, and it repeats twelve times a year. In the first five working days, last month's numbers are collected and checked, and then the books close. In the next four, Sam explains them: what moved, why, and what it means. From day ten, Sam turns around and looks ahead, and builds a new forecast. After that come a few quieter days, for projects and for visits to the cafés, and then it starts again. October also follows the end of a quarter, so this one ends with a board meeting, and results day. The exact days differ from one company to another, but the order hardly ever does. And on top of it, on any day, come the questions that nobody planned. So the job is a steady cycle, with surprises.",
    ),
    principle(
      "Accounting closes, Sam explains",
      table(
        1,
        "Two teams that are easy to confuse.",
        ["", "Accounting", "Planning and analysis"],
        [
          ["Asks", "What happened, exactly?", "Why, and what comes next?"],
          ["Must be", "Correct, by the rules", "Right enough, and in time"],
          ["Looks", "Back", "Back, then forward"],
          [
            "Hands over",
            "The three statements",
            "A reason, a forecast, a choice",
          ],
        ],
      ) +
        `<p>Finishing the books for a month is called ${hl("the close")}. Accounting does it. Sam helps, and waits for it.</p>`,
      "Two teams work side by side here, and people confuse them all the time. Accounting records what happened. Its work has to be correct, follow the rules, and stand up to an inspection. At the end of each month it finishes the books, and that is called the close. Sam is not an accountant. Sam takes the finished numbers and asks: why did this happen, and what comes next? That work has to be right enough, and it has to be in time. An answer that is perfect, and arrives after the decision, is worth nothing. The two teams need each other. If the books are wrong, Sam explains something that never happened. And if nobody explains them, the books are a very accurate record that no one uses.",
    ),
    principle(
      "Nearly half the time goes before the thinking",
      cols(
        figure(
          levelBars({
            rows: [
              { label: "Low-value work, such as collecting data", value: 47 },
              { label: "Insight, and support for decisions", value: 32 },
              { label: "The rest, by our subtraction", value: 21 },
            ],
            show: (v) => `${String(v)}%`,
          }),
          2,
          "How finance teams say they spend their time.",
        ),
        `<p>Nearly half goes on work like finding and checking data.</p>` +
          `<p>So part of doing the job well is ${hl("protecting the other part")}: automate, ask for less, and stop sending reports that nobody reads.</p>` +
          `<p class="small">FP&amp;A Trends Survey 2026: 475 finance people. Paid for by OneStream, which sells planning software.</p>`,
      ),
      "So where does the time go? A survey in twenty twenty-six asked four hundred and seventy-five finance people. They spend forty-seven percent of their time on what the survey calls low-value work, like collecting data and checking it. Only thirty-two percent goes to insight, and to supporting decisions, which is the part that the company is really paying for. Read it with some care. The survey was paid for by a company that sells planning software, and it would like you to think that too much is done by hand. But most people who do the job will recognise it. The lesson for Sam is to protect the second part. Automate what repeats. Ask for less data. And once a year, stop sending a report, and see whether anyone notices.",
    ),

    ...RULES,

    example(
      "Day 4: two systems disagree",
      cols(
        table(
          7,
          "The quarter's sales, in two places.",
          ["", "Sales"],
          [
            ["The tills", usd(actual.sales + GIFT_CARDS)],
            ["The ledger, the official books", usd(actual.sales)],
            ["Gap", usd(GIFT_CARDS)],
          ],
        ),
        steps([
          "Same days? Yes.",
          "Same cafés? Yes, all 118.",
          "Same meaning of “sale”? <b>No.</b>",
        ]),
      ) +
        `<p>The tills count a gift card when it is sold. The ledger counts it when someone buys coffee with it. Until then, the company owes that coffee.</p>` +
        `<p>The ledger is right.</p>`,
      `Now the cases: five days of one October, not in order, and one real company. Day four. The tills say that the quarter's sales were ${usdSay(actual.sales + GIFT_CARDS)}. The ledger, which is the company's official books, says ${usdSay(actual.sales)}. The gap is ${usdSay(GIFT_CARDS)}, and the books close tomorrow. Sam does not start by adding everything up again. Sam asks three questions, in order. Do both cover the same days? Yes. The same cafés? Yes, all of them. Do both mean the same thing by a sale? And there it is. The tills count a gift card on the day it is sold. The ledger waits until somebody uses it to buy a coffee, because until then, the company has the money, but it owes the coffee. The ledger is right. Most gaps between two systems end like this one. Nobody made a mistake. Two teams used one word for two things.`,
    ),
    example(
      "Day 8: “Your number is wrong”",
      `<p>Operations chief: “Orders are down? My managers say the cafés have never been so busy.”</p>` +
        table(
          8,
          "Orders per café per day, by time of day.",
          ["", "Plan", "Actual", "Change"],
          [
            byTime("Before 10 in the morning", morning),
            byTime("Lunch", lunch),
            byTime("The rest of the day", later),
            byTime("<b>All day</b>", {
              plan: morning.plan + lunch.plan + later.plan,
              actual: morning.actual + lunch.actual + later.actual,
            }),
          ],
        ) +
        `<p><b>Both are right.</b> Lunch is busier, and that is when managers see a queue. The mornings are quieter.</p>`,
      "Day eight, the review. Sam says that orders per café are under plan. The operations chief does not believe it. My managers say that the cafés have never been so busy. It is tempting to defend the number. Sam does something better, and takes the managers seriously. If they say it is busy, when is it busy? Sam splits the day into three. At lunch, orders are ten above plan. There is a queue, and the managers see it, because that is when they are at the counter. But before ten in the morning, orders are down from two hundred to a hundred and seventy-two. Nobody notices a person who does not come in. So both sides were right, and now they have something much more useful than a winner. They know which hours to fix. When someone says that your number is wrong, they usually know something. Find out what.",
    ),
    example(
      "Day 15: “Can we afford 30 more cafés?”",
      `<p>From the finance chief, at two. Needed by five.</p>` +
        table(
          9,
          "What Sam can know in three hours.",
          ["What", "Amount"],
          [
            [
              `Cost: ${String(expansion.cafes)} × ${brief(OPENING_COST)}`,
              brief(expansion.cost),
            ],
            ["Cash in the bank", usd(september.cash)],
            [
              "Cash from running the business, last quarter",
              usd(flow.operations),
            ],
          ],
        ) +
        env(
          "example",
          `“Not from our own cash. With a loan, perhaps: a café as busy as our average pays back in about ${payback.toFixed(1)} years. I have not checked the sites, the rate, or a bad year. Full case in two weeks.”`,
          { title: "Sam, at 16:40", label: "Answer" },
        ),
      `Day fifteen. At two o'clock the finance chief writes: can we afford thirty more cafés? I need it by five. Sam asks the three questions. What will you decide? Whether to raise it with the board next week, or to leave it. How exact? Yes, no, or perhaps. So three hours are enough. Thirty cafés at eight hundred thousand each come to ${usdSay(expansion.cost)}. There is ${usdSay(september.cash)} in the bank, and running the whole business brought in ${usdSay(flow.operations)} last quarter. So, not from our own cash. With a loan, perhaps, because a café that is as busy as the average one pays for itself in about three and a half years. Then comes the part that makes Sam good at this. Sam lists what was not checked: the sites, the interest rate, and a bad year. A quick answer is fine, if the reader can see how quick it was.`,
    ),
    example(
      "Day 6, hour by hour",
      table(
        10,
        "A typical day. Sam is made up, and the mix is usual.",
        ["Time", "Work"],
        [
          ["08:30", "Read what changed overnight"],
          ["09:00", "Refresh the report: one total looks wrong"],
          ["10:00", "Find it: a café counted twice. Fix it"],
          ["11:30", "Call two managers: repairs, milk"],
          ["13:30", "Write the explanation, one page"],
          ["15:00", "Marketing asks for a number. Ask why"],
          ["16:00", "Show the draft. Cut it by half"],
          ["17:30", "Send out the numbers for day 8"],
        ],
      ),
      "What does one ordinary day look like? Here is day six. This is a typical day, put together for the course, not a record of a real one. Half past eight: see what changed overnight. Nine: refresh the report, and one total looks wrong. By ten Sam has found it. A café was counted twice. Fix it, and tell everyone who had the old version. That is the whole morning, and nothing has been analysed yet. Half past eleven: two calls, to learn why repairs and milk went up. After lunch, the writing, one page. At three, marketing wants a number, and Sam asks what it is for. At four, the head of finance reads the draft, and half of it goes. It is better. At half past five, the numbers go out to the people in the review. Count the hours. Checking and fixing took until half past eleven, a third of the day. In the survey, it is nearly half.",
    ),
    example(
      "A real flash: Starbucks, 2024",
      table(
        11,
        "The quarter to 29 September 2024.",
        ["Day", "Date", "What came out"],
        [
          ["0", "29 Sep", "The quarter ends"],
          [
            "23",
            "22 Oct",
            "Early results: sales at cafés open over a year down 7%, $0.80 a share, down 25%. Forecast for next year suspended",
          ],
          ["31", "30 Oct", "The full results. Those figures had not moved"],
        ],
      ) +
        `<p>When the news is large, a company often tells everyone at once.</p>` +
        `<p class="small">Source: company releases filed with the SEC, 22 and 30 October 2024.</p>`,
      "A real case. Starbucks ended its financial year on the twenty-ninth of September, twenty twenty-four. The full results were due on the thirtieth of October. But on the twenty-second, eight days early, the company published what it called preliminary results. Comparable sales, which leave out cafés open for less than about a year, had fallen seven percent worldwide. Earnings were eighty cents a share, down twenty-five percent. And it suspended its guidance, the forecast that it gives to investors, for the whole of the next year. That is a flash report for the public. Inside a company, the flash goes to the boss. When the news is this large, a company often tells everyone, at the same moment. Eight days later the full results came, and those two numbers were the same. Think of the people in Sam's job there. Twenty-three days after the quarter ended, their early numbers had to be good enough to publish.",
    ),
    example(
      "Four requests, one afternoon",
      table(
        12,
        "Day 5, two o'clock. What goes first?",
        ["Request", "Place"],
        [
          [
            "The sales total that the board got this morning is wrong",
            "1: a wrong number in use",
          ],
          [
            "A regional head signs a lease at four, and needs the costs",
            "2: a decision today",
          ],
          ["Day 6's explanation", "3: the cycle"],
          ["The chief executive is curious about oat milk", "4: nice to know"],
        ],
      ) +
        `<p>The last is from the most senior person. Sam answers: “Tomorrow at noon. Sooner, if you need it to decide something.”</p>`,
      "The last case is a choice that comes every week. It is day five, two in the afternoon, and four things are waiting. The sales total in this morning's report is wrong, and the board already has it. That is first, always. Someone may be using it right now. Second, a regional head who signs a lease at four o'clock, and wants to know the costs. At five past four, Sam's answer would be history. Third, tomorrow's explanation, which is the normal work of the month. And last, the chief executive, who is curious about oat milk. This one is hard, because it comes from the most senior person. Sam does not ignore it, and does not drop everything either. One line: tomorrow at noon, or sooner if you need it to decide something. Nearly always, the reply is: tomorrow is fine.",
    ),

    questionSlide({
      id: "fa2-bill",
      heading: "The late bill",
      stem: "A hotel uses electricity in March. The bill arrives on 12 April, after March's books have closed. Where should the cost be?",
      options: [
        "In April, when the bill arrived",
        "In March, as an estimate",
        "Half in March and half in April",
        "In whichever month it is paid",
      ],
      answer: 1,
      why: "The cost belongs to the month that used the power. Accounting puts in an estimate, an accrual, before the close, and corrects the small difference later.",
      say: "A hotel uses electricity in March. The bill arrives on the twelfth of April, after March's books have closed. Where should the cost be? Tap the answer you think is right.",
      teaches: heading("Rules", "Know what the close does"),
    }),
    questionSlide({
      id: "fa2-flash",
      heading: "Day 1, nine o'clock",
      stem: "It is the first working day. The finance chief asks for last month's profit. Supplier bills are still coming in. What is the best reply?",
      options: [
        "“The books close on day 5, and nobody can say anything before then.”",
        "“$2.14m.”",
        "“It looks like a good month.”",
        "“Between $1.9m and $2.3m. The last supplier bills are missing.”",
      ],
      answer: 3,
      why: "That is a flash: early, a range, and honest about the gap. Waiting leaves the reader blind, and one exact figure claims more than anyone can know on day 1.",
      say: "It is the first working day. The finance chief asks for last month's profit. Supplier bills are still coming in. What is the best reply? Tap the answer you think is right.",
      teaches: heading("Rules", "Open with a flash"),
    }),
    questionSlide({
      id: "fa2-five-years",
      heading: "Five years of data",
      stem: "A marketing manager asks for five years of sales, by product, by shop. What should the analyst do first?",
      options: [
        "Ask what the manager will decide with it",
        "Send it, so as not to keep them waiting",
        "Refuse, because it is too much work",
        "Send one year, and see if they complain",
      ],
      answer: 0,
      why: "People ask for data when they need an answer. The decision shows which data matters, by when, and how exact. It may be one number.",
      say: "A marketing manager asks for five years of sales, by product, by shop. What should the analyst do first? Tap the answer you think is right.",
      teaches: heading("Rules", "Three questions before any request"),
    }),
    questionSlide({
      id: "fa2-cinema",
      heading: "The cinema's tills",
      stem: "A cinema's tills show $40,000 more sales than its ledger. The days and the sites match. What is the most likely reason?",
      options: [
        "The ledger was closed a week early",
        "Tickets sold for films that have not been shown yet",
        "One cinema was left out of the ledger",
        "Visitors paid by card",
      ],
      answer: 1,
      why: "If the days and the sites match, ask whether both mean the same by a sale. Money taken for a later film is owed to the visitor until the film is shown.",
      say: "A cinema's tills show forty thousand dollars more sales than its ledger. The days and the sites match. What is the most likely reason? Tap the answer you think is right.",
      teaches: heading("Cases", "Day 4: two systems disagree"),
    }),
    questionSlide({
      id: "fa2-first",
      heading: "Which one first?",
      stem: "Four things are waiting at one o'clock. Which comes first?",
      options: [
        "The monthly report, due tomorrow",
        "A director's question about a rival, “when you have time this week”",
        "A buyer who signs a contract at three and needs a cost",
        "A new chart for next month's meeting",
      ],
      answer: 2,
      why: "A decision that is made today beats the monthly cycle and whatever is nice to know. At five past three, the cost is of no use to the buyer.",
      say: "Four things are waiting at one o'clock. Which comes first? Tap the answer you think is right.",
      teaches: heading("Rules", "When work clashes, rank it"),
    }),
  ],
};

export default deck;
