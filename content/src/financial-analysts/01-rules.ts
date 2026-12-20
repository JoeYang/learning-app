import { cols, env, figure, hl, table } from "@joes-learning-app/kits";
import { chain } from "./charts";
import { rule } from "./common";

/** One kind of analyst: who reads the work, what they decide with it, and when. */
const job = (number: number, of: string, rows: readonly [string, string][]) =>
  table(number, of, ["Question", "Answer"], rows);

/** The ten rules of session 1: six kinds of analyst, then what each may know, when, and how to tell. */
export const RULES = [
  rule(
    "Inside: planning and analysis",
    cols(
      job(2, "Sam's job. Often called FP&amp;A.", [
        ["Who reads it?", "The finance chief, and the teams"],
        ["Decides what?", "What to spend, hire, open and stop"],
        ["When?", "Every month, and on the day someone asks"],
        ["Result", "An explanation, a forecast, a recommendation"],
      ]),
      `<p>${hl("FP&amp;A")} is financial planning and analysis.</p>` +
        `<p>It sees the company's own numbers, and compares them with the <b>plan</b>.</p>` +
        `<p>Sam's question: <b>why did we miss the plan, and what do we do now?</b></p>`,
    ),
    "Now six kinds of analyst. The first works inside a company, in planning and analysis. You will see it written FP and A, for financial planning and analysis. Nearly every company above a certain size has such a team, whatever it sells, so this is a very common place to find analysts. The readers are the finance chief, and the teams that spend the money. They decide what to spend, who to hire, what to open and what to stop. The analyst sees the company's own numbers, café by café, and compares them with the plan. The question is always some form of this one: why did we miss the plan, and what do we do now? This is Sam's job, and session two spends a month in it.",
  ),
  rule(
    "Outside, for many readers: the broker",
    cols(
      job(3, "Alex's job. Equity research, the “sell side”.", [
        ["Who reads it?", "Fund managers at many firms"],
        ["Decides what?", "Buy, hold or sell a share"],
        ["When?", "When news comes, above all on results day"],
        ["Result", "A note, a rating, a target price"],
      ]),
      `<p>A ${hl("broker")} helps investors to buy and sell shares. Its analysts publish research for its clients.</p>` +
        `<p>Alex sees only what is public, and compares it with what the market <b>expected</b>.</p>` +
        `<p>Alex's question: <b>what are the shares worth now?</b></p>`,
    ),
    "The second kind works outside the company, at a broker. A broker is a firm that helps investors to buy and sell shares, and it employs analysts who publish research for its clients. People call this the sell side. Alex follows a small group of companies, and Harbour Roast is one of them. The readers are fund managers, at many different firms, and they decide whether to buy the share, hold it or sell it. Alex cannot see inside the company. Alex works from what is public, and compares it with what the market expected. The question is: what are the shares worth now? The product is a short document called a note, with a rating, such as buy or sell, and a target price. Session three spends a quarter with Alex.",
  ),
  rule(
    "Outside, for one reader: the fund",
    cols(
      job(4, "The fund's own analyst, the “buy side”.", [
        ["Who reads it?", "One portfolio manager, down the hall"],
        ["Decides what?", "Whether to own it, and how much"],
        ["When?", "Any day"],
        ["Result", "An idea, in private"],
      ]),
      `<p>A ${hl("fund")} invests other people's money, such as pensions.</p>` +
        `<p>Its analyst reads the same accounts as Alex, and reads Alex too. But nothing is published, and the money is real.</p>` +
        `<p>The question: <b>should we own this, and what would make us sell?</b></p>`,
    ),
    "The third kind reads the same accounts as Alex, and has a very different life. This analyst works for a fund, a firm that invests other people's money, such as their pensions. People call it the buy side, because funds buy what brokers sell. There is one main reader, the portfolio manager, who often sits a few desks away. The work is private. Nobody outside ever sees it. And it ends in a real decision, with real money: do we own this, how much of it, and what would make us sell? The fund's analyst reads Alex's notes, and those of other brokers, and uses them as a starting point. Alex has to be interesting to many readers. The fund's analyst has to be right for one. We come back to this in session three.",
  ),
  rule(
    "The deal: investment banking",
    cols(
      job(5, "An analyst on a deal team.", [
        ["Who reads it?", "A company's chiefs and its board"],
        ["Decides what?", "To buy, sell, merge, or raise money"],
        ["When?", "By the date of the deal"],
        ["Result", "A valuation, and the presentation"],
      ]),
      `<p>An ${hl("investment bank")} is hired to get a deal done: a loan, a sale of shares, a takeover.</p>` +
        `<p>Here “analyst” is also a <b>rank</b>: the most junior one, straight from university.</p>` +
        `<p>The question: <b>how can this be done, and at what price?</b></p>`,
    ),
    "The fourth kind works on deals, in an investment bank. A company hires the bank to get something done: to borrow a large sum, to sell new shares, to buy a rival. The analyst builds the numbers behind it. What is this company worth? What would the two be worth together? How much can it borrow? The reader is the company's board, though the analyst's work reaches them through several more senior people first. The clock is the deal, so the hours can be very long, and then suddenly quiet. One thing causes confusion. In a bank, analyst is also the name of a rank, the most junior one, for people who come straight from university. So two people may both say, I am an analyst, and mean something quite different. This course does not go further into banking.",
  ),
  rule(
    "Will we be paid back? Credit",
    cols(
      job(6, "A credit analyst, at a bank or a ratings agency.", [
        ["Who reads it?", "The people who lend"],
        ["Decides what?", "To lend or not, how much, at what rate"],
        ["When?", "Before the loan, then every year"],
        ["Result", "A rating, or a yes with conditions"],
      ]),
      `<p>A ${hl("lender")} gets its money back, plus interest, and nothing more.</p>` +
        `<p>So a credit analyst cares most about the <b>worst</b> year.</p>` +
        `<p>The question: <b>will we be paid back, even in a bad year?</b></p>`,
    ),
    "The fifth kind works for lenders. It may be at the bank that makes the loan, or at a ratings agency, which gives a company a grade that lenders everywhere can use. The question is simple: will we be paid back? And it changes how you look at everything. If a company does brilliantly, its owners get rich. The lender gets the loan back, and the interest, and nothing more. But if the company fails, the lender can lose nearly everything. So there is little to win, and a lot to lose. A credit analyst spends less time on the exciting plan, and much more on the bad year. How far could sales fall before the interest could not be paid? What could we sell, if it came to that? Two people can read the same accounts, and the one who owns shares smiles while the one who lends is worried.",
  ),
  rule(
    "What if many go wrong at once? Risk",
    cols(
      job(7, "A risk analyst, inside a bank or a fund.", [
        ["Who reads it?", "The risk chief, and the board"],
        ["Decides what?", "The limits: how much, of what, in all"],
        ["When?", "Every day"],
        ["Result", "A measure, and a warning"],
      ]),
      `<p>A risk analyst looks at <b>all</b> the companies together.</p>` +
        `<p>A hundred safe loans to cafés are not safe, if one thing can hurt every café.</p>` +
        `<p>The question: <b>what could we lose, if many go wrong together?</b></p>`,
    ),
    "The sixth kind steps back. The credit analyst looks at one borrower. The risk analyst looks at everything that the bank or the fund holds, all at once. Suppose that a bank has lent to a hundred café chains. Each loan was checked, and each one looks safe. Then the price of coffee doubles, or people start to work from home, and a hundred safe loans get into trouble in the same month. Nobody who looked at them one by one would see it. So the risk analyst asks what could go wrong together, how much it would cost, and whether the bank could stand it. The reader is the risk chief, who sets limits: so much to cafés, and no more. A good day in this job is one on which nothing happens, and that makes it hard to be thanked.",
  ),
  rule(
    "Know what each one may know",
    table(
      8,
      "Who sees what, at Harbour Roast.",
      ["", "May see", "In return"],
      [
        ["Sam", "The company's own numbers", "No trading on them, no hints"],
        [
          "Its bankers, its lender",
          "What the company shows them",
          "A promise: no trading, no telling",
        ],
        [
          "Alex, and the fund",
          "What is public, and small details",
          "Free to publish, and to trade",
        ],
      ],
    ) +
      `<p>A US company with listed shares may not give a broker or a fund important news in private. This is ${hl("Regulation FD")} (fair disclosure).</p>` +
      `<p class="small">Source: 17 CFR 243.100.</p>`,
    "Rule seven: know what each one may know. Sam sees the company's own numbers, and pays for it: no trading on what is not public, and no hints. The bankers on a deal, and the lender, see what the company chooses to show them, and they promise to keep it secret, and not to trade on it. Alex, and the analyst at the fund, work from what is public. They may talk to the managers, who can explain small details, but not hand over important news. In return Alex may publish, and the fund may trade. In the United States, a rule keeps this line sharp. A listed company may not tell a broker or a fund something important in private. If it does it on purpose, it must tell the whole world at the same moment. It is called Regulation FD, for fair disclosure. So when Alex knows something before the others do, it is because Alex worked it out.",
  ),
  rule(
    "Know whose clock they work to",
    table(
      9,
      "The moment each one works towards.",
      ["Kind", "The clock"],
      [
        ["Planning and analysis", "The month's end"],
        ["Broker", "Results day, four times a year"],
        ["Fund", "The price, on any day"],
        ["Investment banking", "The day the deal is signed"],
        ["Credit", "The loan, then its yearly review"],
        ["Risk", "The end of every day"],
      ],
    ) +
      `<p>The clock explains the hours, the stress, and what counts as late.</p>`,
    "Rule eight: know whose clock they work to. It tells you more about the job than the title does. Planning and analysis works to the end of the month, so the first three weeks of each month are full, and the last one is calmer. A broker's analyst works to results day, four times a year for most companies in the United States, and those mornings start before dawn. A fund works to the price, which can move on any day. Bankers work to the day on which the deal is signed, and until then there are few free weekends. Credit works to the loan, and then looks again every year. Risk works to the end of each day. If you want to know when to ask somebody for a favour, find out what their clock is.",
  ),
  rule(
    "They share a craft",
    cols(
      figure(
        chain({
          boxes: [
            { title: "Read the accounts", lines: ["Session 4"] },
            { title: "Explain what happened", lines: ["Session 5"] },
            { title: "Say what comes next", lines: ["Session 6"] },
            { title: "Put a value on it", lines: ["Sessions 7 and 8"] },
          ],
          links: ["so you can", "so you can", "so you can"],
        }),
        3,
        "The four skills, in the order you learn them.",
      ),
      `<p>Most of them use the same four skills, in different amounts. They differ in the reader at the end.</p>` +
        `<p>So people do move: from the bank to the fund, from accounting to planning.</p>` +
        `<p>The skills travel. The ${hl("judgment about the reader")} has to be learned again.</p>`,
    ),
    "Rule nine: they share a craft. Under the six titles there are four skills, and most of these analysts use them, in different amounts. A lender's analyst reads accounts all day, and a risk analyst may hardly open them. The four build on one another. First, read the accounts. Without that, you cannot explain what happened. If you cannot explain the past, your view of the future is only a guess. And until you have a view of the future, you cannot say what anything is worth, whether it is a new café or a share. Those four are the middle of this course, sessions four to eight. Because the craft is shared, people do move between the jobs, from the bank to a fund, or from accounting into planning. The skills travel with them. What they have to learn again is the reader: what this person needs, how much detail they want, and what they will do with the answer.",
  ),
  rule(
    "Read the advert, not the title",
    table(
      10,
      "The words that give a job away.",
      ["If the advert says", "The job is"],
      [
        ["budget, forecast, business partner", "Planning and analysis"],
        ["coverage, notes, clients, rating", "Broker"],
        ["ideas, portfolio manager", "Fund"],
        ["live deals, pitch, valuation", "Investment banking"],
        ["borrowers, covenants, exposure", "Credit"],
        ["limits, stress tests, models", "Risk"],
      ],
    ) +
      env(
        "note",
        "Every one of these adverts can be headed “Financial analyst”.",
      ),
    "Rule ten: read the advert, not the title. All six of these jobs can be advertised as, financial analyst. The words underneath give it away. Budget, forecast and business partner mean planning inside a company. Coverage, notes and clients mean a broker. Coverage is the list of companies that an analyst follows. Ideas, and a portfolio manager, mean a fund. Live deals and pitch mean investment banking. A pitch is the presentation that tries to win the work. Borrowers and covenants mean credit. A covenant is a promise in a loan, such as, we will always earn at least three times our interest. And limits and stress tests mean risk. If the advert is still not clear, ask the three questions. Who reads this work? What do they decide with it? And when?",
  ),
];
