import {
  cols,
  figure,
  hl,
  questionSlide,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { RULES } from "./financial-analysts/09-rules";
import { chain } from "./financial-analysts/charts";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
} from "./financial-analysts/common";
import { NEXT } from "./financial-analysts/forecast";
import { pct, quarter, usd, usdSay } from "./financial-analysts/harbour-roast";
import {
  NEW_ROWS,
  QUERY_BUILD_HOURS,
  QUERY_MINUTES,
  changeOnAverage,
  changeOnSum,
  checkGap,
  copyMinutes,
  hoursAYear,
  rowsTotal,
} from "./financial-analysts/the-toolkit";

/**
 * Session 9 of the financial analysts course: the toolkit, and how it goes wrong. Principle: each
 * tool does one step, and the model sits in the middle, so its mistakes travel furthest. Rules:
 * get, shape, model, three rules for a safe model, review, show and write, and two on AI. Cases:
 * the tools of both desks, one report done three ways, a total that misses the new cafés, Alex's
 * results day with AI, and JPMorgan's spreadsheet in 2012. The rules are in `09-rules.ts`,
 * the sums in `the-toolkit.ts`.
 */

const shown = rowsTotal(NEXT.base.cafes - NEW_ROWS);
const expected = quarter(NEXT.base).sales;
const gap = checkGap(shown, expected);
const copyHours = Math.round(copyMinutes / 60);
const copyYear = Math.round(hoursAYear(copyMinutes));
const queryYear = hoursAYear(QUERY_MINUTES);

const deck: DeckSource = {
  id: "financial-analysts-09-toolkit",
  version: 1,
  title: "The toolkit, and how it goes wrong",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 9 of 10. Each tool does one step of the work. The tools Sam and Alex use, how each step goes wrong, and how to make a model safe.",
      "Welcome to session nine: the toolkit, and how it goes wrong. You asked what tools analysts use. The honest answer is: fewer than you might think, and mostly the same ones on both desks. What matters more is which step of the work each tool does, and how each step goes wrong. Sam and Alex will show us. First two principles, then ten rules, then five cases. The last is a real mistake inside a very expensive loss, from the public reports on it. Five questions close the session.",
    ),

    principle(
      "Each tool does one step",
      cols(
        figure(
          chain({
            boxes: [
              {
                title: "Get",
                lines: ["the ledger, the tills, filings, a data service"],
              },
              { title: "Shape", lines: ["SQL, Power Query"] },
              { title: "Model", lines: ["Excel, planning software"] },
              {
                title: "Show and write",
                lines: ["Power BI, Tableau, PowerPoint, Word"],
              },
            ],
            links: ["raw rows", "clean tables", "forecasts and values"],
          }),
          1,
          "The steps of the work, and their tools.",
        ),
        `<p>Get the data, shape it, model it, then show and write it for the reader.</p>` +
          `<p>Name the step, and you know the tool, and ${hl("where a mistake can start")}.</p>`,
      ),
      "Here is the principle. Each tool does one step of the work. First, get the data: from the ledger and the tills inside a company, or from filings and a data service outside it. Second, shape it: clean it, join it, add it up, with a tool such as SQL or Power Query. Third, model it: turn it into forecasts and values, almost always in Excel, sometimes in planning software. Last, show it and write it for the reader, in charts, slides and memos. Tools change every few years. The steps do not. So when you meet a tool you do not know, ask which step it does. That tells you what it is for, and what can go wrong in it.",
    ),
    principle(
      "The model sits in the middle, so its mistakes travel furthest",
      table(
        1,
        "What Sam's forecast model feeds.",
        ["Built on the model", "Read by"],
        [
          ["The monthly pack", "The managers"],
          ["The guidance for next quarter", "Investors, and Alex"],
          ["The case for 30 cafés", "The board and the bank"],
        ],
      ) +
        `<p>A wrong row of data is often caught when the model is checked. A wrong formula in the ${hl("model")} flows into all of these at once.</p>`,
      "A second principle. The model sits in the middle, so its mistakes travel furthest. Look at what Sam's forecast model feeds: the monthly pack that managers read, the guidance that the company gives investors, and the case for thirty cafés that went to the board and the bank. A wrong row in the data is often caught, because the model's totals no longer match the ledger. But a wrong formula inside the model flows into every one of those at once, and each reader trusts it, because it came from finance. That is why most of the craft of the tools is about the model: how to build it so that mistakes are hard to make, and easy to see.",
    ),

    ...RULES,

    example(
      "Two desks, one toolkit",
      table(
        9,
        "The tools of each desk, by step.",
        ["Step", "Sam, inside", "Alex, outside"],
        [
          ["Get", "The ledger, the tills", "Filings, calls, a data service"],
          ["Shape", "SQL, Power Query", "Downloads from the data service"],
          ["Model", "Excel and planning software", "Excel"],
          ["Show and write", "A dashboard, board slides, a memo", "A note"],
        ],
      ) +
        `<p>Both live in ${hl("Excel")}, PowerPoint, Word and email. US job data lists SQL, Power BI and Tableau among their tools too.</p>`,
      "Now the cases. First, the two desks side by side. Sam gets numbers from the ledger and the tills, shapes them with queries, models them in Excel and in the planning software, and shows them in a dashboard, in slides for the board, and in memos. Alex gets numbers from filings, calls and a data service, downloads them straight into Excel, and writes notes. The middle is the same on both desks: Excel, PowerPoint, Word, and a great deal of email. The American government's database of jobs lists those for financial analysts, and also SQL, Power BI and Tableau. If you want to work on either desk, Excel is the one tool you cannot do without.",
    ),
    example(
      "The same report, three ways",
      table(
        10,
        "Sam's monthly sales by café, three ways. Made up.",
        ["Way", "Time", "Risk", "Best when"],
        [
          [
            "Copy and paste",
            `About ${String(copyHours)} hours a month`,
            "Slips, and no trace",
            "Once, for one question",
          ],
          [
            "A query",
            `${String(QUERY_BUILD_HOURS / 8)} days to build, then ${String(QUERY_MINUTES)} minutes`,
            "Breaks if a source changes",
            "Every month",
          ],
          [
            "A planning tool",
            "A project of months",
            "Answers only what it was built for",
            "Many people type in",
          ],
        ],
      ) +
        `<p>Over a year, copying takes about ${String(copyYear)} hours, and the query ${String(queryYear)}, after ${String(QUERY_BUILD_HOURS)} to build it.</p>`,
      `Case two: the same report, done three ways. Every month, Sam's team reports sales for each of the ${String(NEXT.base.cafes)} cafés. By copy and paste, one export per café at three minutes each, it takes about ${String(copyHours)} hours a month, and every paste is a chance to slip, with no trace of what was done. A query takes two days to build and then ten minutes a month to run and check. Over a year, that is about ${String(copyYear)} hours against ${String(queryYear)}, plus the ${String(QUERY_BUILD_HOURS)} to build it. It can break when a source changes. Often it breaks loudly, with an error; sometimes it quietly drops rows, so keep a check on the total. A planning tool takes a project of months, and pays off only when many people must type into the same numbers, as in the budget. None of the three is always right. Copying is fine for a question asked once. For anything that comes back every month, write the query.`,
    ),
    example(
      "A total that misses the new cafés",
      table(
        11,
        "Sam's forecast of the quarter to December, base case.",
        ["", "Sales"],
        [
          ["The sum of the café rows", usd(shown)],
          ["Cafés × orders × average order × days", usd(expected)],
          ["<b>The check</b>", `<b>${usd(gap, { sign: true })}</b>`],
        ],
      ) +
        `<p>The ${String(NEW_ROWS)} cafés that open in October were added below the sum. The total matched last quarter's sales, so it ${hl("looked right")}. The check turned red.</p>`,
      `Case three: a total that misses the new cafés. Early in October, before results day, Sam's team adds the ${String(NEW_ROWS)} new cafés to the forecast sheet, one row each, at the bottom. But the sum above them still ends where it ended before. So the total shows ${usdSay(shown)}, exactly last quarter's sales. The colleague who added the rows never looks at the total, and to everyone else it looks familiar. Then the check, which works out the same sales a second way, from cafés times orders times the average order times the days, shows ${usdSay(expected)}. The difference, ${usdSay(-gap)}, turns red on the first sheet, and Sam finds the rows in a minute. The mistake was ordinary. What saved the forecast was a check built months before, by someone who expected that one day a row would be missed.`,
    ),
    example(
      "Alex's results day, with AI",
      table(
        12,
        "After the call: the AI's summary, and the transcript.",
        ["", "The AI's summary", "The transcript"],
        [
          [
            "Where orders fell",
            "Across the chain",
            "Mostly at about 30 cafés, near a new rival",
          ],
          [
            "By how much",
            "4%, the company said",
            "4% was in Alex's question; the company gave no figure",
          ],
        ],
      ) +
        `<p>Two plausible sentences, two errors that matter: one ${hl("changes the story")}, and one puts Alex's own estimate in the company's mouth.</p>`,
      "Case four: Alex's results day, with AI. After the call, Alex asks the broker's approved AI tool to sum up the transcript. A minute later, it says: orders fell across the chain, by four percent, the company said. It reads well. But Alex checks it against the transcript. The four percent was in Alex's own question, worked out from prices and sales; the company gave no figure. And the answer said that the lost orders were mostly at about thirty cafés, where a rival had opened, not across the chain. Two plausible sentences, and two errors that matter. One changes the story, from a chain losing customers everywhere to a local problem with a rival. The other puts Alex's own estimate in the company's mouth, which Alex must never publish. The tool saved twenty minutes of reading. Checking took ten. It was worth using, as long as the checking was done.",
    ),
    example(
      "A real one: JPMorgan, 2012",
      table(
        13,
        "The slip, on a made-up change from 2.0 to 2.2.",
        ["", "Divide the change by", "Change"],
        [
          ["Meant", "the average, 2.1", pct(changeOnAverage(2, 2.2))],
          ["Written", "the sum, 4.2", pct(changeOnSum(2, 2.2))],
        ],
      ) +
        `<p>In 2012, trades at JPMorgan Chase lost at least $6.2bn. Its new risk model, run in Excel by copying and pasting, made them look safer: one formula divided by the sum, which likely halved the swings it measured.</p>` +
        `<p class="small">Sources: JPMorgan Chase Task Force report, January 2013; US Senate inquiry, March 2013.</p>`,
      "Last case, real. In twenty twelve, a unit of JPMorgan Chase, the largest bank in America, lost at least six point two billion dollars on trades in credit derivatives, contracts that pay out when companies fail to pay their debts: the trades of the so-called London Whale. The bank's own task force published a report, and so did a committee of the US Senate. Among many failures, it found that a new model for measuring the risk of these trades ran through a series of Excel spreadsheets, filled in by hand, by copying and pasting data from one to the next. In one step, a formula was meant to divide a change by the average of the old and new values. It divided by their sum. Look at the table: a change from two to two point two is about nine and a half percent of the average, and under five percent of the sum. Always exactly half. The task force said this likely muted the swings by a factor of two, and lowered the measured risk. The spreadsheet did not make the trades, and the report put the main blame on the traders. But it made the trades look safer than they were. And there was a sign: according to the Senate report, the new model at once cut the measured risk by half, from 132 million dollars to 66 million. A comparison with the old model helps only if someone asks why a number moved so much.",
    ),

    questionSlide({
      id: "fa9-tills",
      heading: "Every month",
      stem: "Every month, a shop chain's analyst needs sales by shop, from the tills of 200 shops. Today each shop's file is copied in by hand. What is the best change?",
      options: [
        "Ask each shop manager to email a total",
        "Write a query that takes and adds up the tills' data",
        "Buy planning software for the whole company",
        "Keep copying, but more carefully",
      ],
      answer: 1,
      why: "The task comes back every month and its steps are always the same: written steps run again, and leave a trace. Planning software is for many people typing into one model.",
      say: "Every month, a shop chain's analyst needs sales by shop, from the tills of 200 shops. Today each shop's file is copied in by hand. What is the best change? Tap the answer you think is right.",
      teaches: heading("Rules", "Shape: write the steps down, as a query"),
    }),
    questionSlide({
      id: "fa9-unsafe",
      heading: "The unsafe formula",
      stem: "Which of these formulas in a profit model is unsafe?",
      options: [
        "=Sales-Costs",
        "=Profit*TaxRate",
        "=Profit*0.25",
        "=SUM(Costs)",
      ],
      answer: 2,
      why: "0.25 is the tax rate, typed into the formula. If the rate changes, the input is updated and this cell is not. The others point only to named inputs and sums.",
      say: "Which of these formulas in a profit model is unsafe? Tap the answer you think is right.",
      teaches: heading("Rules", "A safe model: inputs apart from the sums"),
    }),
    questionSlide({
      id: "fa9-typed",
      heading: "One cell in a row",
      stem: "In a row of monthly costs, every month holds a formula except March, which holds a number someone typed in. The total is right today. What is the risk?",
      options: [
        "None, as long as the total is right today",
        "Excel will flag March when the inputs change",
        "The total counts March twice",
        "March won't move when the inputs do",
      ],
      answer: 3,
      why: "A typed-in number does not move with the inputs, so the row and its total go quietly wrong later. With one formula across the row, checking one cell checks them all.",
      say: "In a row of monthly costs, every month holds a formula except March, which holds a number someone typed in. The total is right today. What is the risk? Tap the answer you think is right.",
      teaches: heading("Rules", "One formula across each row"),
    }),
    questionSlide({
      id: "fa9-summary",
      heading: "A summary from AI",
      stem: "An AI tool sums up a company's results call and says that profit rose 12%. Alex wants to quote it in a note. What should Alex do first?",
      options: [
        "Quote it: the tool read the whole call",
        "Ask the tool whether it is sure",
        "Check it in the company's release",
        "Round it to 10%, to be safe",
      ],
      answer: 2,
      why: "AI writes just as fluently when it is wrong. A number goes into a note only after it is checked against its source.",
      say: "An AI tool sums up a company's results call and says that profit rose 12 percent. Alex wants to quote it in a note. What should Alex do first? Tap the answer you think is right.",
      teaches: heading("Rules", "AI today: fast drafts, checked by you"),
    }),
    questionSlide({
      id: "fa9-chatbot",
      heading: "The board memo",
      stem: "Sam wants help drafting the board memo on a plan that is not yet announced. Which is acceptable?",
      options: [
        "A free public chatbot, if the plan's name is left out",
        "A free public chatbot, if Sam deletes the chat afterwards",
        "Any tool, as long as Sam checks the result",
        "The AI tool the company has approved for its own data",
      ],
      answer: 3,
      why: "Unpublished plans are confidential. Only a tool approved for the company's data may see them; a public tool may store what it is given.",
      say: "Sam wants help drafting the board memo on a plan that is not yet announced. Which is acceptable? Tap the answer you think is right.",
      teaches: heading(
        "Rules",
        "AI: inside information stays inside, and you sign",
      ),
    }),
  ],
};

export default deck;
