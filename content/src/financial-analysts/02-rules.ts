import { cols, env, figure, hl, steps, table } from "@joes-learning-app/kits";
import { calendar } from "./charts";
import { rule } from "./common";
import { FLASH, usd } from "./harbour-roast";
import { lines } from "./the-accounts";

/** The ten rules of session 2, a month with Sam: the cycle, then requests, quarters and years. */
export const RULES = [
  rule(
    "Open with a flash",
    `<p>A ${hl("flash report")} is an early estimate, sent before the books close.</p>` +
      table(
        2,
        "The quarter to September: first the flash, then the books.",
        ["", "Flash, day 1", "Books, day 5"],
        [
          ["Sales", "about $31.6m, from the tills", usd(lines.sales)],
          ["Ingredients", "about $9.2m", usd(lines.ingredients)],
          [
            "Operating profit",
            `${usd(FLASH.low)} to ${usd(FLASH.high)}`,
            usd(lines.operatingProfit),
          ],
        ],
      ) +
      `<p>Give a range, and say what is still missing. Its job is to prevent surprises.</p>`,
    "Rule one: open with a flash. On the first working day, the books are a mess. Bills are still arriving, and nobody has checked anything. But the finance chief wants to know now: was it a good quarter, or a bad one? So Sam sends a flash report, an early estimate. The tills already know the sales, more or less. Ingredients can be estimated from the number of orders. For profit, Sam gives a range, not a number, and adds one line: supplier bills for the last week are still to come. Four days later the books are closed. Sales are a little lower than the tills said, for a reason that we will meet on day four. And the profit is inside the range. That is all a flash has to do. It does not have to be exact. It has to prevent a surprise.",
  ),
  rule(
    "Know what the close does",
    steps([
      "<b>Cut-off:</b> which sales and costs belong to September?",
      "<b>Estimates:</b> bills that have not come yet are put in anyway.",
      "<b>Matching:</b> do two systems give the same number?",
      "<b>Lock:</b> after day 5, nobody changes September.",
    ]) +
      env(
        "example",
        "September's electricity bill arrives on 12 October. The power was used in September, so the cost belongs to September. Accounting enters an estimate.",
      ) +
      `<p>Such an estimate is called an ${hl("accrual")}.</p>`,
    "Rule two: know what the close does, even though accounting does it. Closing the books takes four steps. First, the cut-off. Which sales and costs belong to September, and which to October? Second, estimates. Some bills have not arrived, so accounting puts in its best estimate. The electricity bill for September comes in the middle of October, but the power was used in September, so that is where the cost goes. Such an estimate is called an accrual. Third, matching. The tills, the bank and the ledger should all tell the same story. And last, the lock. After that, September does not change, and a mistake is corrected in October. Why does Sam need this? Because when a cost jumps, the first question is whether it really jumped, or was only entered in a different month.",
  ),
  rule(
    "Ask the people who know",
    table(
      3,
      "The spreadsheet shows what. A person knows why.",
      ["Sam sees", "Sam asks", "And learns"],
      [
        [
          "Repairs doubled in one region",
          "The region's manager",
          "Two old ovens died in one week",
        ],
        [
          "Milk use is up",
          "A café manager",
          "A new jug size: more is poured away",
        ],
        [
          "Staff costs fell",
          "The staff team",
          "Eleven jobs are empty, not a saving",
        ],
      ],
    ) +
      `<p>An explanation built only from the spreadsheet repeats the spreadsheet.</p>`,
    "Rule three: ask the people who know. When the books are closed, Sam has two or three days to explain them. The spreadsheet shows what moved. It almost never shows why. So the best tool on day six is the telephone. Repairs doubled in one region. The manager there says that two old ovens died in the same week. Milk use is up. A café manager says that the new jugs are larger, so more is poured away. Staff costs fell, which looks like good news, until the staff team says that eleven jobs are empty, and the cafés are short of people. None of that is in the numbers. New analysts often try to solve it alone, at the desk, for half a day. One call would have done it, and the person at the other end would remember that Sam asked.",
  ),
  rule(
    "No surprises in the room",
    `<p>Day 8 is the review: finance and the people who run the cafés go through the month together.</p>` +
      steps([
        "Send everyone their numbers two days before.",
        "Call anyone whose number is bad. Do it first.",
        "In the room, talk about causes and choices, not about whose number is right.",
        "Write down who does what, and by when.",
      ]) +
      `<p>A person who is surprised in front of the boss stops telling you things.</p>`,
    "Rule four: no surprises in the room. On day eight, finance sits down with the people who run the cafés, and they go through the month together. The meeting goes well or badly before it starts. Send everyone their numbers two days ahead. If somebody's number is bad, call them first, and let them tell you what happened. Then the meeting can be about causes, and about what to do. If the first half hour is spent on whose number is right, everybody has wasted the morning. At the end, write down who does what, and by when, and begin the next review with that list. Why so careful? Because Sam's whole job runs on what people choose to share. Someone who is embarrassed in front of the boss will not pick up the phone next month.",
  ),
  rule(
    "Then look ahead",
    `<p>From day 10, Sam builds the new ${hl("forecast")}: today's best estimate of the months to come.</p>` +
      table(
        4,
        "Where its inputs come from.",
        ["Input", "Who knows"],
        [
          ["Cafés that will open, and when", "The property team"],
          ["Orders per café", "The people who run the cafés"],
          ["Menu prices", "Marketing"],
          ["Staff and their pay", "The staff team"],
          ["Coffee and milk prices", "The buyers"],
        ],
      ) +
      `<p>The inputs are theirs. Putting them together, and asking “really?”, is Sam's part.</p>`,
    "Rule five: then look ahead. Explaining September is only half of the month. From day ten, Sam builds the new forecast, today's best estimate of the months to come. Almost none of its inputs are Sam's own. The property team knows which cafés will open, and how late. The people who run the cafés have a view on orders. Marketing knows about prices, the staff team knows about pay, and the buyers know what coffee will cost. Sam's part is to put them together, and to ask: really? The property team said December, but their last four cafés were all late. If the orders recover, what will make them recover? Each team answers for its own piece. Only the analyst sees whether all the pieces fit. Session six is about doing this well.",
  ),
  rule(
    "Look after one part of the business",
    cols(
      env(
        "definition",
        `<p>A ${hl("business partner")} is the analyst who looks after one team's numbers, and whom that team calls first.</p>`,
      ),
      `<p>Sam looks after the cafés in the north:</p>` +
        `<ul><li>knows every manager by name</li><li>has stood behind the counter at eight in the morning</li><li>hears about a problem weeks before it reaches the books</li></ul>` +
        `<p>The aim: they ask Sam <b>before</b> they decide.</p>`,
    ),
    "Rule six: look after one part of the business. In many companies each analyst is given a team to look after: marketing, the factories, or here, the cafés in the north. The job advert calls it a business partner. It means that those numbers are yours, and that the team calls you first. To do it well, get out of the office. Sam knows every manager in the north by name, and has stood behind a counter at eight in the morning to see the queue. So when a number looks odd, Sam often knows why already. Better still, Sam hears about a problem weeks before it reaches the books. There is a simple sign that it is working. The team asks what Sam thinks before they decide, and not only for the numbers afterwards.",
  ),
  rule(
    "Three questions before any request",
    table(
      5,
      "“Can you send me the sales by café?”",
      ["Ask", "The answer changes the work"],
      [
        [
          "What will you decide with it?",
          "“Which three cafés to close early.” Then they need profit by hour, not sales",
        ],
        ["When do you decide?", "Thursday, or some day"],
        [
          "How exact must it be?",
          "To the nearest thousand takes an hour. To the cent takes two days",
        ],
      ],
    ) + `<p>People ask for data. What they need is an answer.</p>`,
    "Rule seven: three questions before any request. All month, people ask for things. Can you send me the sales by café? A new analyst says yes, and sends a large spreadsheet. A good one asks three questions first. What will you decide with it? It turns out that they want to pick three cafés to close early in the evening. Then sales by café are no use at all. They need the profit in each hour. When do you decide? If it is Thursday, it goes to the top. If it is some day, it can wait. And how exact must it be? To the nearest thousand dollars is an hour's work. To the cent may take two days, and the decision would be the same. People ask for data. What they need is an answer, and it takes two minutes to find out to what.",
  ),
  rule(
    "When work clashes, rank it",
    steps([
      "A wrong number that people are already using",
      "A date set by law, or by the board",
      "A decision that someone makes today",
      "The monthly cycle",
      "“It would be nice to know”",
    ]) +
      `<p>If two things tie, ask their owners to choose, and tell both. Do not choose in silence.</p>` +
      `<p>The loudest person in the room is not on this list.</p>`,
    "Rule eight: when work clashes, rank it. On some days four people want something by five o'clock. Here is a usual order. First, a wrong number that people are already using. Every hour that it stays out there, someone may act on it. Second, a date that is set by law, or by the board, because it will not move. Third, a decision that someone is making today. After today, your answer is worth nothing. Fourth, the monthly cycle, which matters, but can often slip by a few hours if you say so. And last, whatever would be nice to know. If two things tie, do not choose in silence. Ask their owners which comes first, and tell both. And notice who is not on the list: the loudest person in the room.",
  ),
  rule(
    "Each quarter, the world is listening",
    table(
      6,
      "What a quarter adds, at a company listed in the US.",
      ["For", "Sam helps with"],
      [
        ["The board", "The results, and the choices ahead"],
        ["Investors", "The words and numbers of the results announcement"],
        [
          "The regulator",
          "A report for each of the first three quarters, within 40 days for larger companies, 45 for others",
        ],
      ],
    ) +
      `<p>Until the results are public, Sam knows what investors don't. That means ${hl("no trading")} in the shares, and no hints, not even at home.</p>` +
      `<p class="small">Deadlines: SEC Form 10-Q.</p>`,
    "Rule nine: each quarter, the world is listening. Every third month the cycle grows. The board wants the results, and the choices ahead. Investors get a public announcement, and Sam helps to prepare the numbers and the sentences that explain them. And the regulator gets a report. For larger companies listed in the United States, it is due within forty days of the end of the quarter, and for the others within forty-five. The fourth quarter has no report of its own, because the annual report covers it. There is one more thing that a quarter brings. For a few weeks, Sam knows what investors do not know. So Sam may not trade in the company's shares, and may not give hints. Not to a friend, not at dinner. It's lovely to have a good quarter coming is already a hint. People lose their jobs for that, and some go to prison.",
  ),
  rule(
    "Each year, the budget",
    cols(
      figure(
        calendar({
          perRow: 3,
          cells: [
            { when: "January", what: "Close the\nyear" },
            { when: "February", what: "Annual\nreport" },
            { when: "March", what: "Pay reviews" },
            { when: "April", what: "First quarter\nresults" },
            { when: "May", what: "Long-term\nplan" },
            { when: "June", what: "Half-year\ncheck" },
            { when: "July", what: "Second quarter\nresults" },
            { when: "August", what: "Budget:\ntargets", tone: "amber" },
            { when: "September", what: "Budget: first\ndrafts", tone: "amber" },
            { when: "October", what: "Third quarter\nresults" },
            { when: "November", what: "Budget: cuts", tone: "amber" },
            { when: "December", what: "Board approves", tone: "amber" },
          ],
        }),
        3,
        "A typical year, when it ends in December.",
      ),
      `<p>The ${hl("budget")} is the plan for next year that the board approves.</p>` +
        `<p>Every team asks for more than there is. Sam adds it up, and shows what each choice costs.</p>` +
        `<p>Two big parts: <b>headcount</b>, who to hire, and <b>cost targets</b>, what to spend less on.</p>`,
    ),
    "Rule ten: each year, the budget. The months repeat, and the year has a shape too. From August, on top of everything else, comes the budget, the plan for next year that the board approves. It starts with targets from the top. In September every team sends a first draft, and every team asks for more than there is. Sam adds it all up, and the total is too much. So November is about cuts: what happens if we open ten cafés and not fifteen, or hire in March and not in January? Two parts take the longest. Headcount, meaning who will be hired, because pay is one of the largest costs. And cost targets, meaning what to spend less on. In December the board approves the plan. For the next twelve months, it is the thing that Sam compares everything with.",
  ),
];
