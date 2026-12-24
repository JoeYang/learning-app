import {
  env,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  MANDATE,
  SPI_POINT,
  aud,
  betaNetAfterBuy,
  daysToLiquidate,
  exposure,
  futuresToSell,
  type Leg,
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

/**
 * Session 6 of the buy-side desk course: exposure and the pre-trade check. Principle: the whole
 * book is tested as if the trade had filled. Rules: the exposure numbers, shorting, the borrow
 * fee, liquidity and the two kinds of check. Cases: a book 20% net long that behaves like 34%,
 * its hedge of 17 futures, one liquidity test, and the practice desk. Every number shown is
 * computed by `buy-side-desk/book.ts` or is a fact of `buy-side-desk/sources.md`.
 */

const count = (n: number) => n.toLocaleString("en-US");
/** A share as "34%" or "10.4%". */
const percent = (share: number) =>
  `${String(Number((share * 100).toFixed(1)))}%`;
/** Dollars as "A$3.4m". */
const millions = (dollars: number) =>
  `A$${String(Number((dollars / 1_000_000).toFixed(2)))}m`;

// The book of the worked case, after a morning's trading.
const LONG: Leg = { value: 8_000_000, beta: 1.1 };
const SHORT: Leg = { value: 6_000_000, beta: 0.9 };
const book = exposure(MANDATE.capital, [LONG], [SHORT]);
const INDEX = 8_000;
const contract = SPI_POINT * INDEX;
const futures = futuresToSell(book.betaNet.dollars, INDEX);
const [POSITION, TRADED] = [500_000, 4_000_000];
const days = daysToLiquidate(POSITION, TRADED, MANDATE.volumeShare);

// The guide's check questions.
const SMALL = exposure(
  5_000_000,
  [{ value: 5_500_000, beta: 1 }],
  [{ value: 4_000_000, beta: 1 }],
);
const EVEN = exposure(1, [{ value: 1, beta: 1.2 }], [{ value: 1, beta: 0.8 }]);
const slow = daysToLiquidate(1_200_000, 2_000_000, 0.15);

// The two new questions: the numbers are ours, and the book computes them.
const OTHER = exposure(
  20_000_000,
  [{ value: 10_000_000, beta: 1.3 }],
  [{ value: 8_000_000, beta: 1 }],
);
const other = futuresToSell(OTHER.betaNet.dollars, INDEX);
const [NOW, BUY, BUY_BETA] = [0.08, 150_000, 1.6];
const after = betaNetAfterBuy(NOW, BUY, BUY_BETA, MANDATE.capital);

const deck: DeckSource = {
  id: "buy-side-desk-06-exposure",
  version: 1,
  title: "Exposure and the pre-trade check",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session six of fifteen. An order is checked before it goes, by asking what the book would look like with it done: how much is at work, which way it leans, and whether it can get out.",
      "Welcome to session six of fifteen: exposure and the pre-trade check. The question is what happens before the order leaves. First the principle, then the rules, then one book worked through, and a note for a practice desk. Five questions close the session.",
    ),

    principle(
      "Test the book, not the order",
      `<p>Suppose the order has filled. Does the ${hl("whole book")} still fit the mandate?</p>` +
        `<p>Ask that before it is sent.</p>` +
        `<p>The numbers tested:</p>` +
        steps([
          "Gross, net and beta-adjusted net",
          "Concentration",
          "Liquidity",
        ]),
      "Here is the principle. Do not judge an order on its own. Pretend it has already filled, look at every position together, and hold that picture against the mandate. All of this happens before anything is sent. Five things are measured. Three are exposures: gross, net, and net adjusted for beta. Then comes concentration. Then comes liquidity.",
    ),

    rule(
      "Four exposure numbers",
      table(
        1,
        "What each shows.",
        ["Number", "What it is"],
        [
          [
            `Gross<br><span class="small">at work; borrowed</span>`,
            "Longs plus shorts",
          ],
          [
            `Net<br><span class="small">first guess at direction</span>`,
            "Longs minus shorts",
          ],
          [
            `Beta-adjusted net<br><span class="small">the real market bet</span>`,
            "Weighted by beta",
          ],
          ["Concentration", "Largest names and sectors"],
        ],
      ) + `<p class="small">Beta: see session 1.</p>`,
      "Start with exposure, in four numbers. Add the longs to the shorts and you have gross, which shows the money working and the money borrowed. Take the shorts from the longs and you have net, a rough first idea of which way the book points. Now weight both sides for how hard they move when the market moves. That is beta adjusted net, and it is the bet you really hold on the market. Last, concentration asks how big the biggest names and sectors are.",
    ),
    rule(
      "Selling short",
      `<p>The fund ${hl("borrows the shares")} through its prime broker and pays a fee.</p>` +
        `<p>Shares that are hard to borrow cost many times the average.</p>` +
        `<p>The lender can ask for them back ${hl("at any time")}. That can force the fund to buy at a bad moment.</p>`,
      "Next, selling short. To do it, a fund takes a loan of the stock, arranged by its prime broker, and there is a charge for that. Some shares are scarce, and borrowing those costs a multiple of the usual rate. There is a second risk. The loan can be recalled whenever the lender likes, and then the fund may have to buy back at a poor time.",
    ),
    rule(
      "The fee and the report",
      table(
        2,
        "Average fee to borrow, a year, Q3 2026 (S&P Global).",
        ["Shares", "Fee"],
        [
          ["All", "0.84%"],
          ["Asia-Pacific", "1.66%"],
        ],
      ) +
        `<p>Australia (ASIC): to be covered, a short sale needs shares lent under an arrangement. Short positions above a set level must be reported.</p>`,
      "What is the usual rate? S and P Global, in its securities finance review, puts the average across all shares at nought point eight four per cent a year, for the third quarter of twenty twenty six. Shares in Asia Pacific averaged more, at one point six six. In Australia, covered short selling depends on an arrangement to borrow the stock. Once a short position passes a set size, the regulator, ASIC, has to be told.",
    ),
    rule(
      "Can you get out?",
      `<p><b>Liquidity</b>: the time needed to leave a position and not push the price.</p>` +
        env(
          "definition",
          "Days to liquidate = position ÷ (your share of daily volume × average daily volume)",
        ) +
        `<p class="small">Your share: the part of a day's volume you are willing to be.</p>`,
      "Liquidity is about the exit. If you had to leave, how many days would you need, without your own selling pushing the price? Choose the most of a day's trading that you are prepared to be. Multiply that share by the usual daily volume, and you have what you can sell in one day. Divide the position by it, and you have the days.",
    ),
    rule(
      "Two kinds of check",
      table(
        3,
        "Two kinds of pre-trade check.",
        ["Check", "What it asks"],
        [
          [`Exchange and broker side`, "Typing slips and credit"],
          [
            `Buy-side, in the order management system`,
            "With this trade done, is the whole portfolio within its rules?",
          ],
        ],
      ),
      "There are two layers of checking. Exchanges and brokers check the order for typing slips and for credit. The buy side puts another layer in its own order management system. That one looks past the order to the portfolio, and asks if the mandate still holds once the trade is done.",
    ),

    example(
      "The book after a morning",
      `<p>A made-up book. Capital ${millions(MANDATE.capital)}. The mandate allows a beta-adjusted net of ±${percent(MANDATE.netMax)}.</p>` +
        table(
          4,
          "After a morning's trading.",
          ["Side", "Value and average beta"],
          [
            ["Longs", `${millions(LONG.value)} at ${String(LONG.beta)}`],
            ["Shorts", `${millions(SHORT.value)} at ${String(SHORT.beta)}`],
          ],
        ),
      "Now the case, with a made up book. The fund has ten million Australian dollars of capital. After a morning of trading it holds eight million of longs, with betas averaging one point one, and six million of shorts, with betas averaging nought point nine. Its mandate lets the beta adjusted net sit anywhere up to ten per cent, long or short.",
    ),
    example(
      "Looks 20, behaves 34",
      table(
        5,
        "Percent of capital; working in small print.",
        ["Measure", "Result"],
        [
          [
            `Gross<br><span class="small">8 + 6</span>`,
            `${millions(book.gross.dollars)}, ${percent(book.gross.share)}`,
          ],
          [
            `Net<br><span class="small">8 − 6</span>`,
            `${millions(book.net.dollars)}, ${percent(book.net.share)}`,
          ],
          [
            `Beta-adjusted net<br><span class="small">8 × 1.1 − 6 × 0.9</span>`,
            `${millions(book.betaNet.dollars)}, ${percent(book.betaNet.share)}`,
          ],
        ],
      ) +
        `<p>The longs are livelier than the shorts. ${percent(book.betaNet.share)} is past ±${percent(MANDATE.netMax)}: ${hl("a breach")}.</p>`,
      "Now measure it. Eight plus six makes a gross of fourteen million, which is a hundred and forty per cent of capital. Eight less six leaves a net of two million, or twenty per cent. Then weight by beta: eight times one point one, less six times nought point nine, is three point four million, or thirty four per cent. In plain dollars the book is twenty per cent long. It moves as though it were thirty four per cent long, since what it owns swings harder than what it has sold. That is far outside ten, so the mandate is broken.",
    ),
    example(
      "The hedge: 17 futures",
      `<p>SPI 200 future: A$${String(SPI_POINT)} a point (ASX contract specification).</p>` +
        `<p>Take the index at ${count(INDEX)}, used here for illustration:</p>` +
        steps([
          `One contract covers ${aud(contract)}`,
          `${millions(book.betaNet.dollars)} ÷ ${aud(contract)} = <b>${String(futures)} contracts</b> to sell`,
          "Beta-adjusted net: zero",
        ]),
      "So hedge it with index futures. The ASX contract specification makes each point of the S P I two hundred future worth twenty five Australian dollars. Put the index at eight thousand, a round number used here for illustration. Each contract is then two hundred thousand dollars of market. To get to zero you remove all of it, three point four million, which is seventeen of those. Sell seventeen, and the beta adjusted net comes down to zero.",
    ),
    example(
      "One position, getting out",
      `<p>A position of ${aud(POSITION)}. The stock trades ${millions(TRADED)} a day. Limit: ${percent(MANDATE.volumeShare)} of volume, ${String(MANDATE.sellDays)} days.</p>` +
        steps([
          `${percent(MANDATE.volumeShare)} of ${millions(TRADED)} is ${aud(TRADED * MANDATE.volumeShare)} a day`,
          `${count(POSITION)} ÷ ${count(TRADED * MANDATE.volumeShare)} = <b>${String(days)} days</b>`,
          `Inside the ${String(MANDATE.sellDays)}-day limit`,
        ]),
      "Then check the exit. Take one holding of five hundred thousand dollars in a share where four million changes hands daily. If you will be no more than a tenth of that, you can sell four hundred thousand in a day. The holding needs one day and a quarter. The limit is two days, so it passes.",
    ),
    example(
      "On your practice desk",
      `<p>On the order ticket, give ${hl("each limit three readings")}:</p>` +
        steps(["Where it stands", "Where the trade puts it", "The cap"]) +
        env(
          "note",
          "Past a hard limit: the ticket will not send. Past a guideline: the trader types why.",
        ),
      "On your practice desk, build this into the ticket. For every limit, show where the book stands, where this trade would put it, and where the cap is. If the trade would break a hard limit, do not let it go. If it would cross a guideline, let it go only with a reason typed in. One screen like this will teach you more about the buy side than a chart will.",
    ),

    questionSlide({
      id: "bsd6-gross-net",
      heading: "Gross and net",
      stem: "A fund has A$5 million of capital. It is long A$5.5 million and short A$4.0 million. What are its gross and net, as percent of capital?",
      options: [
        "Gross 30%, net 190%",
        "Gross 110%, net 30%",
        `Gross ${percent(SMALL.gross.share)}, net ${percent(SMALL.net.share)}`,
        "Gross 95%, net 15%",
      ],
      answer: 2,
      why: `Gross is longs plus shorts, 9.5 ÷ 5 = ${percent(SMALL.gross.share)}. Net is longs minus shorts, 1.5 ÷ 5 = ${percent(SMALL.net.share)}.`,
      teaches: heading("Rules", "Four exposure numbers"),
    }),
    questionSlide({
      id: "bsd6-matched-book",
      heading: "Free of the market?",
      stem: "A book is 100% long and 100% short, as percent of capital. Is it free of market risk?",
      options: [
        "Only if the betas of the two sides match",
        "Yes: the net is zero",
        "No: 200% gross is itself the market bet",
        "Yes, if the two sides hold as many names",
      ],
      answer: 0,
      why: `Beta-adjusted net weights each side. With longs at a beta of 1.2 and shorts at 0.8, it behaves like a ${percent(EVEN.betaNet.share)} long position.`,
      teaches: heading("Rules", "Four exposure numbers"),
    }),
    questionSlide({
      id: "bsd6-days",
      heading: "Days to liquidate",
      stem: "You hold A$1.2 million of a share that trades A$2 million a day, and will be no more than 15% of that. How many days to get out?",
      options: ["0.6 days", "0.25 days", "6 days", `${String(slow)} days`],
      answer: 3,
      why: `15% of A$2 million is A$300,000 a day. A$1.2 million ÷ A$300,000 = ${String(slow)} days.`,
      teaches: heading("Rules", "Can you get out?"),
    }),
    questionSlide({
      id: "bsd6-hedge",
      heading: "How many futures?",
      stem: `A made-up case. Capital A$20 million, longs A$10 million at a beta of 1.3, shorts A$8 million at 1.0. SPI 200 at ${count(INDEX)}, A$${String(SPI_POINT)} a point. How many futures sold bring beta-adjusted net to zero?`,
      options: ["10", String(other), "65", "625"],
      answer: 1,
      why: `Beta-adjusted net is 10 × 1.3 − 8 × 1.0 = ${millions(OTHER.betaNet.dollars)}. One contract covers ${aud(contract)}, so ${String(other)} contracts. Plain net would hedge too little.`,
      teaches: heading("Cases", "The hedge: 17 futures"),
    }),
    questionSlide({
      id: "bsd6-as-if-filled",
      heading: "May it leave?",
      stem: `A made-up case. Capital ${millions(MANDATE.capital)}, beta-adjusted net ${percent(NOW)} long, limit ±${percent(MANDATE.netMax)}. An order would buy ${aud(BUY)} of a stock with a beta of ${String(BUY_BETA)}. What does the pre-trade check find?`,
      options: [
        `A breach: ${percent(after)} of capital after the trade`,
        "No breach: 9.5% of capital after the trade",
        `No breach: the book is at ${percent(NOW)} now`,
        "No breach: the order is only 1.5% of capital",
      ],
      answer: 0,
      why: `The book is tested as if the order had filled. ${aud(BUY)} × ${String(BUY_BETA)} is 2.4% of capital, so ${percent(NOW)} becomes ${percent(after)}, past ${percent(MANDATE.netMax)}.`,
      teaches: heading("Principle", "Test the book, not the order"),
    }),
  ],
};

export default deck;
