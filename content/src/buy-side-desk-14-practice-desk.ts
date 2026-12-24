import {
  figure,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  DAY,
  aud,
  dayPnl,
  practiceFillPrice,
  practiceGrossPercent,
} from "./buy-side-desk/book";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
  rule,
} from "./buy-side-desk/common";
import { practicePiecesDrawing } from "./buy-side-desk/figures";

/**
 * Session 14 of the buy-side desk course: a day on your practice desk.
 * Principle: the daily loop as a routine of about half an hour, with no real money. Rules: the
 * pieces, three stages, the limits of a simulator, what paper trading cannot teach and honest
 * backtests. Cases: one ordinary Tuesday, the Friday and month end, and what to check before
 * opening an account. The sums are computed by `buy-side-desk/book.ts`, and every fact is in
 * `buy-side-desk/sources.md`.
 */

const CAPITAL_TUESDAY = 10_084_000;
/** Today's trading P&L and position P&L are those of the worked day of session 8. */
const tuesday = dayPnl(DAY);
const total = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const signed = (dollars: number) => `${dollars > 0 ? "+" : ""}${aud(dollars)}`;
const carry = tuesday.interest + tuesday.borrowFee + tuesday.commission;
const grossAfter = Math.round(
  practiceGrossPercent(140, 400_000, CAPITAL_TUESDAY),
);

/** A row whose first cell has a note in small print under its name, to fit a phone. */
const noted = (name: string, note: string, rest: string) => [
  `${name}<br><span class="small">${note}</span>`,
  rest,
];

// The two new questions: the numbers are ours, and the book computes them.
const BUY = 600_000;
const newGross = Math.round(practiceGrossPercent(140, BUY, CAPITAL_TUESDAY));
const [CLOSE, OPEN, COST] = [20, 20.1, 30];
const price = (n: number) => `A$${n.toFixed(2)}`;
const fill = practiceFillPrice(OPEN, COST);

const deck: DeckSource = {
  id: "buy-side-desk-14-practice-desk",
  version: 1,
  title: "A day on your practice desk",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session fourteen of fifteen. How you practise with no real money: a short daily routine, three stages, and what paper trading cannot teach.",
      "Welcome to session fourteen of fifteen: a day on your practice desk. How do you practise with no real money? First the principle, then the pieces and the rules, then one ordinary Tuesday, and a check to make before you open any account. Five questions close the session.",
    ),

    principle(
      "The daily routine",
      `<p>The practice desk is the daily loop of session 2, made into a routine of ${hl("about half an hour a day")}.</p>` +
        `<p><b>No real money</b> is involved, whatever the stage.</p>`,
      "Here is the point. The practice desk is the loop from session two, turned into a routine of about half an hour a day. And whatever the stage, no real money is involved.",
    ),

    rule(
      "The pieces",
      figure(
        practicePiecesDrawing(),
        1,
        "Centre: ledger and reconciliation, two records compared. The row below reports on them.",
      ) +
        `<p class="small">A lone record has nothing to be tested against.</p>`,
      "Here are the pieces, from the top down. Prices and reference data, and idea cards. Then sizing in risk units, pre-trade checks against your mandate, and an order ticket that says pass, flag or block. The order goes to a paper broker, or your own fill simulator, with your cost model. Then the ledger of trades, positions and cash, and the reconciliation of that ledger against the broker statement. At the centre sit that ledger and its reconciliation. What comes under them reports on them: the profit and loss and net asset value, the risk report, and the review.",
    ),
    rule(
      "Three stages",
      table(
        2,
        "Each useful alone.",
        ["Stage", "What you get"],
        [
          noted(
            "1: spreadsheet",
            "or notebook; no account",
            "Orders fill at the next open plus your cost model",
          ),
          noted(
            "2: paper account",
            "a broker's test system",
            "Outside fills and a statement to reconcile",
          ),
          noted(
            "3: your own engine",
            "open-source ones exist",
            "Same strategy code on history and paper",
          ),
        ],
      ) +
        `<p class="small">Stage 1 covers sessions 3 to 12; limits need only positions, prices, volumes. Stay two weeks or more.</p>`,
      "There are three stages, and each is useful by itself. Stage one is a spreadsheet or a notebook, with no account anywhere. You use end-of-day prices and you are your own broker. An order gets the price at which the next day opens, and your cost model is added on top. That is enough for sessions three to twelve. Limits need only positions, prices and volumes. Stay here for at least two weeks. Stage two is a paper account with a broker's test system. Now the fills and the statement come from someone else, which gives your ledger a real record to be checked against. Stage three is an event driven engine that you own. One piece of strategy code serves both the test on history and the paper account. Open source engines of this kind exist. The parts worth your time there are the portfolio, the limits, the ledger and the reports.",
    ),
    rule(
      "Know your simulator",
      `<p class="small">As their own documentation described them in December 2026:</p>` +
        table(
          3,
          "Two paper accounts.",
          ["Broker", "Its limits"],
          [
            noted(
              "A well-known retail broker",
              "open only with a funded live account",
              "Fills only from the best bid and offer",
            ),
            noted(
              "An API broker",
              "paper-only, with an email address; US$100,000 pretend",
              "States no market impact, queue position, dividends or borrow fees",
            ),
          ],
        ) +
        `<p>Know the limits of the simulator you pick.</p>`,
      "Each simulator has limits, and you should know those of yours. Here are two, going by what each broker's own documentation said in December twenty twenty-six. The first is a well-known retail broker. You need a funded live account there to open a paper one, and its fills come from nothing but the best bid and offer. The second is an API broker. An email address gets you an account that is paper only, holding a hundred thousand pretend US dollars. It says itself that four things are left out of the simulation: market impact, queue position, dividends and borrow fees.",
    ),
    rule(
      "What paper cannot teach",
      table(
        4,
        "The gap, and what to do.",
        ["Missing", "What to do"],
        [
          noted(
            "Your own impact",
            "a real order moves it",
            "Use the cost model of session 7",
          ),
          noted(
            "Real borrow",
            "on shorts",
            "Assume a fee, and that some can't be borrowed",
          ),
          noted("Fear", "pretend losses", "Obey the mandate; never reset"),
        ],
      ) +
        `<p>The drawdown rules are the lesson; a reset removes the one consequence a paper book has.</p>` +
        `<p class="small">Journal a reset as a fund closing.</p>`,
      "Three lessons are missing on paper. One is the impact of your own orders. The simulator gives you a price that a real order of yours would have pushed away, so apply the cost model of session seven. Two is borrow. Charge yourself a fee for each short, and suppose that for some stocks no borrow can be found. Three is fear. A loss of pretend money does not hurt, so tie your own hands before it happens: the mandate rules, and the account is not to be reset. The drawdown rules are what you are there to learn, and a reset takes away the only consequence a paper book carries. Treat a reset like a fund that closes, and enter it in the journal that way.",
    ),
    rule(
      "Honest backtests",
      `<p>Most false results come from four errors:</p>` +
        steps([
          "<b>Looking ahead</b>: a number used before it was out",
          "<b>Survivors only</b>: today's index members, no failed firms",
          "<b>No costs</b>: spread, impact, borrow, financing left out",
          "<b>Many tries</b>: the best of twenty versions kept",
        ]) +
        `<p>Discount for every try, as in session 10.</p>`,
      "Testing an idea on history can fool you, and four errors are behind most false results. The first is looking ahead: the test uses a figure that had not yet been published at that time. The second is survivors only: you test the stocks that sit in the index today, so the firms that failed are missing. The third is no costs: spread, impact, borrow and financing are all left out. The fourth is many tries: you run twenty versions and report the winner. So keep a count of your tries, and mark the result down for them, as session ten does.",
    ),

    example(
      "7:40, the morning page",
      table(
        5,
        "A Tuesday, on the train. Capital A$10,084,000.",
        ["Line", "Now"],
        [
          ["Yesterday", signed(tuesday.total)],
          ["Drawdown (flag −3%)", "−0.6%"],
          ["Gross (limit 200%)", "140%"],
          ["Net beta (limit 10%)", "2%"],
          ["VaR (limit 1%)", "0.6%"],
        ],
      ) +
        `<p class="small">Yesterday: positions ${signed(total(tuesday.position))}, trading ${signed(total(tuesday.trading))}, carry and costs ${signed(carry)}.</p>` +
        `<p class="small">Today: results at one holding, one short ex-dividend. No breaks. Net beta, VaR: sessions 6, 11.</p>`,
      "Take an ordinary Tuesday. It is seven forty and you are on the train, with two minutes for a single screen. The question for it: where am I, and is anything wrong? The capital stands at ten million and eighty-four thousand Australian dollars. Yesterday added four thousand, five hundred and seventy-one. Positions made five thousand, trading gave up two hundred and fifty, and carry with costs a further hundred and seventy-nine. The drawdown from the peak is nought point six percent, where the flag sits at three. Gross exposure reads a hundred and forty, limit two hundred. Net beta reads two, limit ten. Value at risk reads nought point six, limit one. For today, there are results due at a company you hold, and one of your shorts goes ex-dividend. No break is open.",
    ),
    example(
      "The order ticket",
      `<p><b>7:45</b>, idea card: why, disproof, holding time. Most days: a note on a position you hold.</p>` +
        table(
          6,
          "7:50, buy DEF. Capital A$10,084,000.",
          ["Line", "Change"],
          [
            noted("Position", "limit A$500,000", "0 → A$400,000"),
            noted("Gross", "limit 200%", `140% → ${String(grossAfter)}%`),
            noted("Net beta", "limit ±10%", "2% → 6%"),
            noted("Days to sell", "limit 2.0", "0.2"),
          ],
        ) +
        `<p>Cost about 30 bps. <b>Pass</b>.</p>`,
      "At seven forty-five comes one idea card. In two sentences it says why. It names what would show you to be wrong, and the time you expect to stay in. On most mornings no new idea turns up, so the card is a note about something you already own. At seven fifty you open the order ticket and enter just two things, the stock and whether you buy or sell. From your risk budget it suggests a size, and it sets the book as it is beside the book as it would be. Here the order is to buy D E F. The position would rise from zero to four hundred thousand dollars, with five hundred thousand allowed. Gross would go from a hundred and forty percent to a hundred and forty-four, with two hundred allowed. Net, adjusted for beta, would go from two to six, and the band is ten on each side. Selling it would take nought point two days, against two. Cost is expected near thirty basis points. The ticket says pass. You send it, and it reaches the paper broker, or the simulator you built.",
    ),
    example(
      "During the day, and the close",
      `<p><b>By day: do nothing.</b> The lab teaches concepts; it is no screen to watch. A simple schedule works the orders.</p>` +
        `<p>Peeked at prices over lunch? Raise it on Friday.</p>` +
        `<p><b>Evening, ten minutes:</b></p>` +
        steps([
          "The fills arrive",
          "Reconcile: all ticks, or fix the break",
          "Explain the P&amp;L; print the risk report",
          "One line for the journal",
        ]),
      "Through the day, leave it alone. The point of this lab is the concepts, so there is nothing to sit and watch, and the orders run to a plain schedule. Should you catch yourself looking up prices over lunch, take that to the Friday review as something you found. The close takes ten minutes in the evening. In come the fills. Reconciling gives you ticks all down the line, or else a break that needs fixing. The profit and loss is explained and it adds up, the risk report comes off the printer, and the journal gets its one line.",
    ),
    example(
      "Friday and month end",
      `<p><b>Friday, twenty minutes:</b> the review, with the three questions from session 12.</p>` +
        `<p><b>Month end:</b> the one-pager, with the table and chart from session 10, filed with last month's.</p>`,
      "On Friday, twenty minutes go to the review, with the three questions from session twelve. At month end comes the one-pager: the table and chart from session ten, filed with last month's.",
    ),
    example(
      "Before you open any account",
      `<p>Staff of banks and brokers ${hl("usually need approval")} to open a brokerage account.</p>` +
        `<p>The rule can reach paper-only accounts too.</p>` +
        steps([
          "First check the employer's personal trading policy",
          "Stage 1 asks for no account",
        ]),
      "A check to make first. People employed at a bank or a broker will usually need approval to open a brokerage account, and the need can extend to one used only for paper trading. So before anything else, read the employer's rules on personal trading. Stage one asks for no account of any kind.",
    ),

    questionSlide({
      id: "bsd14-own-ledger",
      heading: "Why keep a ledger?",
      stem: "The paper broker shows your positions. Why keep a ledger too?",
      options: [
        "Practice only: at stage 2 the statement takes its place",
        "To compare two independent records; one cannot be checked",
        "To correct the broker's fills to the price you had decided on",
        "To keep the history when you reset the account after a loss",
      ],
      answer: 1,
      why: "Reconciliation means comparing two independent records. With one record there is nothing to check.",
      teaches: heading("Rules", "The pieces"),
    }),
    questionSlide({
      id: "bsd14-cheapest-stage",
      heading: "The cheapest stage",
      stem: "You want to practise pre-trade limits as cheaply as possible. Which stage is enough?",
      options: [
        "Stage 2: a paper account, for its real statement",
        "Stage 3: your own event-driven engine",
        "Stage 1: a spreadsheet or a notebook",
        "A live account with very small orders",
      ],
      answer: 2,
      why: "Limits need only positions, prices and volumes, and a spreadsheet with no account anywhere has them.",
      teaches: heading("Rules", "Three stages"),
    }),
    questionSlide({
      id: "bsd14-no-reset",
      heading: "After a bad run",
      stem: "Why should the paper account never be reset after a bad run?",
      options: [
        "The drawdown rules are the lesson; a reset removes the one consequence",
        "A reset switches on market impact and borrow fees in the simulator",
        "A reset leaves a break that can never be closed",
        "Paper brokers do not allow a reset",
      ],
      answer: 0,
      why: "Pretend losses do not hurt, so you bind yourself in advance. A reset goes in the journal as a fund closing.",
      teaches: heading("Rules", "What paper cannot teach"),
    }),
    questionSlide({
      id: "bsd14-next-open",
      heading: "What price did you get?",
      stem: `A made-up case. At stage 1 you decide in the evening to buy. That day's close was ${price(CLOSE)}, the next day's open is ${price(OPEN)}, and your cost model says ${String(COST)} basis points. At what price does the order fill?`,
      options: [
        price(CLOSE),
        price(OPEN),
        price(practiceFillPrice(CLOSE, COST)),
        price(fill),
      ],
      answer: 3,
      why: `Every order fills at the next day's open plus your cost model: ${price(OPEN)} plus ${String(COST)} basis points is about ${price(fill)}.`,
      teaches: heading("Rules", "Three stages"),
    }),
    questionSlide({
      id: "bsd14-ticket",
      heading: "What should the ticket say?",
      stem: `A made-up case, with the DEF limits. An ${aud(BUY)} buy of a new stock: gross 140% to ${String(newGross)}%, net 2% to 8%, 0.3 days to sell. What breaks?`,
      options: [
        `Gross, at ${String(newGross)}% of capital`,
        "The position limit",
        "Net beta, at 8%",
        "Nothing: it passes",
      ],
      answer: 1,
      why: `The position limit is A$500,000. Gross ${String(newGross)}% is under 200%, net 8% is within ±10%, and 0.3 days is under 2.0.`,
      teaches: heading("Cases", "The order ticket"),
    }),
  ],
};

export default deck;
