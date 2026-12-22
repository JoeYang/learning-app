import { code, env, hl, steps, table } from "@joes-learning-app/kits";
import { rule } from "./common";
import { NEXT } from "./forecast";
import { quarter } from "./harbour-roast";

/** A month of the December quarter's base-case sales, typed over its formula, to the thousand. */
const typedIn = (
  Math.round(quarter(NEXT.base).sales / 3 / 1000) * 1000
).toLocaleString("en-US");

/** The ten rules of session 9, the toolkit: get, shape, model, make it safe, show, and AI. */
export const RULES = [
  rule(
    "Get: from the source of truth",
    table(
      2,
      "Where each desk gets its numbers.",
      ["", "Sam, inside", "Alex, outside"],
      [
        ["Money", "The ledger, in the accounting system", "The filed accounts"],
        [
          "Activity",
          "The tills: every order in every café",
          "Results calls, visits, surveys",
        ],
        [
          "The market",
          "Rarely needed",
          "A data service: prices, peers, forecasts",
        ],
      ],
    ) +
      `<p>Before you use a number, know which system is its ${hl("source of truth")}, and take it from there.</p>`,
    "Rule one: get each number from its source of truth. Every number has one system that holds the master copy. For Sam, money comes from the ledger, in the company's accounting system, and activity from the tills, which record every order in every café. For Alex, money comes from the company's filed accounts, and activity from what the company says on its calls, plus Alex's own visits and surveys. Alex also has a data service, such as Bloomberg or FactSet: one screen with share prices, other analysts' forecasts, and the accounts of every peer. A number copied from an email, or from last month's slides, may already be out of date. So before you use a number, ask which system is its source of truth, and take it from there.",
  ),
  rule(
    "Shape: write the steps down, as a query",
    table(
      3,
      "Two ways to shape the tills' rows.",
      ["", "Copy and paste", "A query"],
      [
        ["Next month", "Done again, by hand", "Runs again"],
        ["A mistake", "Leaves no trace", "Sits in a step anyone can read"],
      ],
    ) +
      `<p>A ${hl("query")} is written steps, in SQL or Power Query, that run again.</p>` +
      env(
        "note",
        "FP&amp;A teams say 47% of their time goes on low-value work such as collecting and checking data. FP&amp;A Trends survey, 2026, paid for by a software seller.",
      ),
    "Rule two: shape the data with written steps. Raw data is never ready to use. The tills give one row for every order, millions in a quarter. They must be cleaned, joined to the list of cafés, and added up. You can do that by copying and pasting into a spreadsheet, or with a query: a list of written steps, in a language such as SQL, or in Power Query, a tool inside Excel, that says exactly what to take, how to join it, and how to add it up. Next month, the copying must be done again by hand, with new chances to slip. The query simply runs again. And if it is wrong, the mistake sits in a step that anyone can read. This matters, because getting data ready takes so long. In a 2026 survey of planning and analysis teams, paid for by a seller of planning software, they said forty-seven percent of their time went on low-value work, such as collecting and checking data.",
  ),
  rule(
    "Model: Excel for freedom, planning software for many hands",
    table(
      4,
      "Two kinds of tool for the model.",
      ["", "Excel", "Planning software"],
      [
        [
          "Built by",
          "One analyst, in an afternoon",
          "A project team, in months",
        ],
        [
          "Good for",
          "Any question, answered fast",
          "A budget that many managers fill in",
        ],
        [
          "Weak at",
          "Many hands, and knowing the latest version",
          "Questions it was not built for",
        ],
      ],
    ) +
      `<p>Sam uses planning software, such as Anaplan or Adaptive, for the budget, and Excel for the forecast and the café case. Alex works mostly in Excel.</p>`,
    "Rule three: choose the modelling tool by how many hands touch it. Excel is the analyst's main tool on both desks. One person can build almost any model in an afternoon, and change it in a minute. That freedom is also its weakness. When twelve regional managers each send back their own copy of the budget, someone must stitch twelve files together, and nobody is quite sure which version is the latest. Planning software, such as Anaplan or Workday Adaptive Planning, is built for that: everyone types into one model, with permissions and versions. But it takes a project team months to set up, and it answers only the questions it was built for. So Sam uses both: the planning software for the budget, and Excel for the forecast model and for one-off questions, such as the café case. Alex, at a broker, works almost entirely in Excel.",
  ),
  rule(
    "A safe model: inputs apart from the sums",
    `<p>Give every ${hl("input")} one labelled cell, with its unit. Formulas only point to inputs and to other formulas.</p>` +
      code(
        "Unsafe:  =C5*C6*6.80*C8\nSafe:    =Cafes*Orders*AverageOrder*Days",
      ) +
      `<p>The 6.80 is the average order, hidden in a formula. When prices change, Sam updates the inputs, and this cell keeps the old price.</p>` +
      env("note", "Many teams colour inputs blue and formulas black."),
    "Rule four begins three rules for a safe model. Keep the inputs apart from the sums. An input is a number that someone chose or measured: the number of cafés, the orders per café, the average order, the days in the quarter. Each one gets a single labelled cell, with its unit, and every formula points only to inputs and to other formulas. Look at the unsafe formula. It multiplies three cells by six dollars eighty, the average order, typed straight into the formula. When the menu prices change, Sam will update the inputs, and this cell will quietly keep the old price. Nobody will notice, because nobody reads every formula. Many teams also colour inputs blue and formulas black, so a reader can see at a glance which numbers were chosen, and which were worked out.",
  ),
  rule(
    "One formula across each row",
    table(
      5,
      "Sales by month in Sam's forecast. One cell is not like the others.",
      ["", "October", "November", "December"],
      [
        [
          "What the cell holds",
          "=B5*B6*B7*B8",
          `<b>${typedIn}</b>`,
          "=D5*D6*D7*D8",
        ],
      ],
    ) +
      `<p>November's formula was typed over with a number: it is ${hl("hard-coded")}. It looks right today, and it will not move when the inputs do.</p>` +
      `<p>With the same formula in every column, checking one cell checks the row.</p>`,
    "Rule five: one formula across each row. In a good model, every cell in a row holds the same formula, each pointing to its own column. Then checking one cell checks the whole row. Now look at November. Someone typed a number over its formula, perhaps to make the total match a figure they had been given. This is called hard-coding, and it is one of the commonest faults in real spreadsheets. Today, the number looks right. Next month, when the inputs change, October and December move, and November does not. The total is now wrong, and nothing on the screen says so. If a number really must be forced, make it a labelled input, with a note of who chose it, and why.",
  ),
  rule(
    "Checks that shout",
    table(
      6,
      "Checks at the top of Sam's model. Each should show zero.",
      ["Check", "Shown minus expected"],
      [
        ["The cafés add up to the total", "0"],
        ["The balance sheet balances", "0"],
        ["This quarter's cash starts where last quarter's ended", "0"],
      ],
    ) +
      `<p>A ${hl("check")} works out one number in two separate ways. Anything but zero turns red, on the first sheet, where nobody can miss it.</p>`,
    "Rule six: build checks that shout. A check works out the same number in two separate ways, and shows the difference, which should be zero. Do the cafés' sales, one by one, add up to the total worked out from the drivers? Does the balance sheet balance, as in session four? Does this quarter's cash start where last quarter's ended? Put the checks together, show each one as a difference, and make any difference that is not zero turn red, with a warning on the first sheet, where nobody can miss it. A check that sits quietly on the fortieth tab is a check that nobody reads. In the cases, we will watch one catch a mistake that looked right.",
  ),
  rule(
    "A second pair of eyes",
    `<p>Before a big decision, someone who did not build the model ${hl("reviews")} it:</p>` +
      steps([
        "Read the formulas, not only the answers.",
        "Try extreme inputs: no cafés, or twice the orders.",
        "Compare with last month's version: what moved, and why?",
        "Work out one key number again, by hand.",
      ]),
    "Rule seven: a second pair of eyes. The person who built a model is the worst person to check it, because they see what they meant to type. So before a big decision, someone else reviews it. Four habits help. Read the formulas, not only the answers. Try extreme inputs: set the cafés to zero, and see that sales go to zero; double the orders, and see that profit rises by about what you would expect. Compare it with last month's version, and explain everything that moved. And work out one key number again by hand, on paper. Banks and large companies often have whole teams that review models before they are used. In a small finance team, it is a colleague with an hour to spare and a doubting mind.",
  ),
  rule(
    "Show and write: the message first",
    table(
      7,
      "The reader decides the tool.",
      ["Reader", "Tool", "At Harbour Roast"],
      [
        [
          "Many people, every week",
          "A dashboard, in Power BI or Tableau",
          "Sales by café, each morning",
        ],
        ["One decision", "A few slides and a memo", "The board's 30 cafés"],
        ["Investors", "A research note", "Alex's note on the plan"],
      ],
    ) +
      `<p>A chart's title says its ${hl("message")}: "Orders fell at the 30 cafés near the rival", not "Orders by café".</p>`,
    "Rule eight: show and write with the message first. The reader decides the tool. When many people look at the same numbers every week, a dashboard, in a tool such as Power BI or Tableau, updates itself, and saves Sam from sending the same file every morning. When one group must make one decision, such as the board's choice about thirty cafés, a few slides and a short memo do better. Alex writes for investors, in a research note. Whatever the tool, put the message first. A chart's title should say what the reader is meant to see: orders fell at the thirty cafés near the rival. Not: orders by café. The same goes for a memo. The answer comes in the first line, and the evidence after it.",
  ),
  rule(
    "AI today: fast drafts, checked by you",
    table(
      8,
      "What generative AI does well today, and what to check.",
      ["Good at", "Check"],
      [
        ["Summing up a results call", "Every number, against the release"],
        ["A first draft of commentary", "That each reason is true"],
        ["Writing a formula or a query", "Test it on a case you can work out"],
      ],
    ) +
      `<p>${hl("Generative AI")} writes just as fluently when it is wrong. In the 2026 survey, 21% of FP&amp;A teams used it, and 25% planned to.</p>`,
    "Rule nine: AI today. Generative AI, the kind that writes text and code, is already useful on both desks. It can sum up a ninety-minute results call in a minute, write a first draft of the month's commentary, or turn a sentence into a formula or a query. But it writes just as fluently when it is wrong, and its mistakes look like ordinary sentences. So check what matters: every number against the company's release or the ledger, every reason against what you know to be true, and every formula on a case you can work out by hand. In the same 2026 survey of planning and analysis teams, twenty-one percent used generative AI, and another twenty-five percent planned to. As it spreads, an analyst who can tell when it is wrong becomes more valuable, not less.",
  ),
  rule(
    "AI: inside information stays inside, and you sign",
    `<p>Use only the tools your firm has approved for its data. Never paste ${hl("unpublished")} numbers into a public tool: they may be stored, or used to train it.</p>` +
      `<p>The work goes out under your name. "The AI said so" is not a source.</p>` +
      env(
        "note",
        "A summary of what the web says about a company can repeat rumours as facts. Every claim in a note must lead back to a document.",
      ),
    "Rule ten: inside information stays inside, and you sign the work. Sam's numbers before they are published, and Alex's views before the note goes out, are confidential. Paste them into a free public chatbot, and they may be stored, seen by others, or used to train the tool. So use only the tools that your firm has approved for its data. And remember who signs. Sam's memo goes to the board under Sam's name. Alex's note goes to investors under Alex's, with a statement that the views in it are Alex's own. The AI said so is not a source. For Alex there is one more trap: a summary of what the web says about a company can repeat rumours as if they were facts. Every claim in a note must lead back to a document that anyone could check.",
  ),
];
