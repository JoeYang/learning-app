import {
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  CAPITAL,
  DAY,
  FUND_YEARS,
  PAID_IN,
  aud,
  dayPnl,
  investorResult,
  timeWeighted,
  type Day,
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
 * Session 8 of the buy-side desk course: booking, P&L and NAV.
 * Principle: the fund's official value is its NAV, and each day's P&L is explained line by line.
 * Rules: four sources of daily P&L, the P&L explain, marks, NAV, and two ways to state a return.
 * Cases: one day's P&L, two returns from one fund, and the practice desk. Every number shown is
 * computed by `buy-side-desk/book.ts`, and every fact is in `buy-side-desk/sources.md`.
 */

const count = (n: number) => Math.abs(n).toLocaleString("en-US");
const price = (n: number) => n.toFixed(2);
/** A return as "+8.0%" or "−7.5%". */
const signed = (share: number) =>
  `${share < 0 ? "−" : "+"}${Math.abs(share * 100).toFixed(1)}%`;
const whole = (share: number) =>
  `${share < 0 ? "−" : "+"}${String(Math.round(Math.abs(share) * 100))}%`;
/** Millions of dollars, as "A$9.18m". */
const millions = (dollars: number) =>
  `A$${String(Number((Math.abs(dollars) / 1e6).toFixed(2)))}m`;

const day = dayPnl(DAY);
const [abc, xyz] = DAY.positions;
const [def] = DAY.trades;
if (!abc || !xyz || !def) {
  throw new Error("the worked day must hold two positions and one trade");
}
const [abcPnl = 0, xyzPnl = 0] = day.position;
const [defPnl = 0] = day.trading;
const dayBps = ((day.total / CAPITAL) * 10_000).toFixed(1);
const [UP = 0, DOWN = 0] = FUND_YEARS;
const [FIRST = 0, MORE = 0] = PAID_IN;
const fund = timeWeighted(FUND_YEARS);
const investor = investorResult(FUND_YEARS, PAID_IN);

/** A row whose first cell has a note in small print under its name, to fit a phone. */
const noted = (name: string, note: string, value: string) => [
  `${name}<br><span class="small">${note}</span>`,
  value,
];

// The two new questions: the numbers are ours, and the book computes them.
const PURCHASE: Day = {
  positions: [{ shares: 8_000, from: 5, to: 5.5 }],
  trades: [{ shares: 2_000, fill: 5.8, close: 5.5 }],
  borrowedCash: { amount: 0, rate: 0 },
  borrowedShares: { amount: 0, rate: 0 },
  commissionBps: 0,
};
const purchase = dayPnl(PURCHASE);
const [held = 0] = purchase.position;
const [bought = 0] = purchase.trading;
const LATER = [-0.2, 0.3];
const laterFund = timeWeighted(LATER);
const laterInvestor = investorResult(LATER, PAID_IN);

const deck: DeckSource = {
  id: "buy-side-desk-08-booking-and-nav",
  version: 1,
  title: "Booking, P&L and NAV",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session eight of fifteen. A fund's official figure is its net asset value, and every day's gain or loss needs an explanation, line by line.",
      "Welcome to session eight of fifteen: booking, profit and loss, and net asset value. The question of this part of the course is: what did the trade cost, and what do we own? First the principle, then the rules, then one day's profit and loss and one fund's two returns, and a note for a practice desk. Five questions close the session.",
    ),

    principle(
      "Explained line by line",
      `<p>Net asset value, or NAV, is a fund's ${hl("official truth")}.</p>` +
        `<p>Every day, each line of the profit and loss (P&amp;L) needs an explanation.</p>` +
        `<p>Money nobody can account for is a problem: a gain ${hl("as much as a loss")}.</p>`,
      "Here is the principle. A fund has one official truth: its net asset value, called N A V. Every day, the profit and loss must be accounted for, one line at a time. If nobody can account for a gain, that is a problem, just as much as a loss would be.",
    ),

    rule(
      "Four sources of daily P&L",
      table(
        1,
        "Every line of a day falls in one of four.",
        ["Source", "What it counts"],
        [
          ["<b>Position</b>", "Yesterday's positions × today's price moves"],
          ["<b>Trading</b>", "Today's trades, from fill price to close"],
          [
            "<b>Carry</b>",
            "Dividends in and out, interest on borrowed money, borrow fees",
          ],
          ["<b>Costs</b>", "Commission and other charges"],
        ],
      ) +
        `<p class="small">If you are short, you owe the dividend to whoever lent the shares. It is carry.</p>`,
      "Daily profit and loss has four sources. Position P and L is yesterday's positions, times today's price moves. Trading P and L is today's trades, from the fill price to the close. Carry is dividends received, dividends paid on shorts, interest on borrowed money, and fees for borrowed shares. Costs are commission and other charges. One point on shorts: if the stock pays a dividend, whoever is short owes it to the lender of the shares.",
    ),
    rule(
      "The P&L explain",
      steps([
        "<b>Bottom up</b>: add the four sources",
        "<b>Top down</b>: the change in the fund's value",
        `The two ${hl("must match")}`,
      ]) +
        `<p>A gap means a wrong booking or a wrong price.</p>` +
        `<p>A surprise gain counts too: a record or price is off, or there is a risk never measured.</p>`,
      "Add up the four sources. Separately, take how far the fund's value moved. The two figures should match, and operations name this check the P and L explain. A gap means a wrong booking or a wrong price. A surprise gain counts as well. Somewhere a record or a price is off, or the book carries a risk that was never measured.",
    ),
    rule(
      "Realised and unrealised",
      `<p>Closing a position makes its gain <b>realised</b>.</p>` +
        `<p>Before that, the gain rests on a valuation price: the ${hl("mark")}.</p>` +
        steps([
          "Listed shares: marked at the close, no argument",
          "Thinly traded holdings: the mark is a judgement",
        ]) +
        `<p>So hard-to-price holdings get close scrutiny from auditors and investors.</p>`,
      "Closing a position is what makes a gain realised. Before that, the gain rests on the price chosen to value the holding, and that price is the mark. With listed shares the closing price serves, without argument. With something that rarely trades, somebody has to judge. So auditors and investors examine closely how such holdings are valued.",
    ),
    rule(
      "Net asset value",
      `<p>${hl("NAV = assets − liabilities")}</p>` +
        steps([
          "The administrator works it out",
          "Fees accrue in it daily",
          "Investors deal at this value",
        ]) +
        `<p>So an error in NAV moves money between investors.</p>`,
      "Net asset value is assets minus liabilities. The administrator works it out. The fees accrue inside it, a little each day. Investors deal at this value, so if it is wrong, money moves from some investors to others.",
    ),
    rule(
      "Two ways to state a return",
      table(
        2,
        "They can disagree even on direction.",
        ["Return", "What it measures"],
        [
          noted(
            "<b>Time-weighted</b>",
            "Leaves out the timing of flows",
            "The manager, who has no say over flows",
          ),
          noted(
            "<b>Money-weighted</b>",
            "Each dollar, for as long as it was in",
            "The investor's actual experience",
          ),
        ],
      ),
      "A return can be stated in two ways. Time weighted leaves out the timing of money arriving and leaving. The manager does not control those flows, so this is the fair test of the manager. Money weighted gives every dollar weight for as long as it was in the fund. This is the investor's actual experience. The two can disagree even on direction.",
    ),

    example(
      "Prices and trades",
      `<p>One day of a book with ${millions(CAPITAL)} of capital.</p>` +
        table(
          3,
          "Position P&amp;L, then trading P&amp;L.",
          ["Line", "A$"],
          [
            noted(
              `Long ${count(abc.shares)} ABC`,
              `up from ${price(abc.from)} to ${price(abc.to)}`,
              aud(abcPnl),
            ),
            noted(
              `Short ${count(xyz.shares)} XYZ`,
              `up from ${price(xyz.from)} to ${price(xyz.to)}`,
              aud(xyzPnl),
            ),
            noted(
              `Bought ${count(def.shares)} DEF`,
              `at ${price(def.fill)}, closed ${price(def.close)}`,
              aud(defPnl),
            ),
          ],
        ),
      "Now the case: one day's profit and loss explained, for a book with ten million Australian dollars of capital. The book is long twenty thousand shares of A B C, which goes from twenty five dollars to twenty five dollars forty. That makes eight thousand dollars. It is short ten thousand shares of X Y Z, which goes up from forty dollars to forty dollars thirty. That loses three thousand. Those two lines are position P and L. Then it buys five thousand shares of D E F at ten dollars ten, and they close at ten dollars five. That loses two hundred and fifty, and it is trading P and L.",
    ),
    example(
      "Carry, cost and the total",
      table(
        4,
        "Rates are round numbers chosen for teaching. One day is 1/365 of a year's rate.",
        ["Line", "A$"],
        [
          noted(
            "Interest",
            `${millions(DAY.borrowedCash.amount)} borrowed at 4.4% a year`,
            aud(day.interest),
          ),
          noted(
            "Borrow fee",
            `${aud(DAY.borrowedShares.amount)} of shares at 3% a year`,
            aud(day.borrowFee),
          ),
          noted(
            "Commission",
            `${String(DAY.commissionBps)} bps on the DEF purchase`,
            aud(day.commission),
          ),
          noted(
            "<b>Total</b>",
            "all six lines of the day",
            `<b>${aud(day.total)}</b>`,
          ),
        ],
      ) + `<p>That is ${dayBps} basis points on ${millions(CAPITAL)}.</p>`,
      "Then the other three lines. Interest on one million dollars borrowed at four point four per cent a year costs a hundred and twenty one dollars for the day. The fee on four hundred thousand dollars of borrowed shares, at three per cent a year, costs thirty three. Those two are carry. Commission on the D E F purchase, at five basis points, is twenty five dollars, and that is cost. The total of all six lines is four thousand, five hundred and seventy one dollars. That is four point six basis points on ten million. The rates are round numbers chosen for teaching.",
    ),
    example(
      "One fund, two years",
      `<p>A fund makes ${whole(UP)} in year one and ${whole(DOWN)} in year two.</p>` +
        `<p>Time-weighted: 1.2 × 0.9 − 1 = ${hl(signed(fund.total))}, or ${signed(fund.yearly).slice(1)} a year.</p>` +
        `<p>The manager's record looks fine.</p>`,
      "Now two returns from one fund. A fund makes twenty per cent in year one, and loses ten per cent in year two. For the time weighted return, chain the two years: one point two, times nought point nine, minus one. That is plus eight per cent over the two years, or three point nine per cent a year. The manager's record looks fine.",
    ),
    example(
      "The investor's money",
      steps([
        `${millions(FIRST)} → ${millions(FIRST * (1 + UP))} in the good year`,
        `Plus ${millions(MORE)} = ${millions(FIRST * (1 + UP) + MORE)}`,
        `Less 10% = ${millions(investor.value)}, of ${millions(investor.paidIn)} put in`,
      ]) +
        `<p>Money-weighted: ${hl(`${signed(investor.yearly)} a year`)}. The investor is down ${millions(investor.gain)}.</p>` +
        `<p>Most of the money arrived just in time for the loss.</p>`,
      "Same fund, one investor. They put in one million dollars at the start, and nine million more after the good year. So ten million went in, and nine point one eight million is there at the end. The money weighted return is minus seven and a half per cent a year, and the investor is down eight hundred and twenty thousand dollars. Most of the money arrived just in time for the loss.",
    ),
    example(
      "On your practice desk",
      `<p>Run ${hl("a ledger of your own")}, apart from any broker screen: trades, positions, cash, prices.</p>` +
        steps([
          "Each evening, add up the P&amp;L lines",
          "Work it out again from how the value moved",
          "The day stays open until both match to the dollar",
        ]),
      "On a practice desk, run a ledger of your own, apart from any broker screen. It holds your trades, positions, cash and prices. Every evening, work out the profit and loss twice, once by adding the lines and once from how the value moved. The day stays open until both match, to the dollar.",
    ),

    questionSlide({
      id: "bsd8-short-dividend",
      heading: "Who pays whom?",
      stem: "A short position's stock pays a dividend. Who pays whom?",
      options: [
        "The lender of the shares pays the short seller",
        "The company pays the short seller",
        "Nobody: the fall in the price settles it",
        "The short seller pays the lender of the shares",
      ],
      answer: 3,
      why: "Whoever is short owes it to whoever lent the shares. For the short it is part of carry.",
      teaches: heading("Rules", "Four sources of daily P&L"),
    }),
    questionSlide({
      id: "bsd8-unexplained-gain",
      heading: "A happy surprise?",
      stem: "A risk manager sees a gain that no line explains. Why worry?",
      options: [
        "A gain raises the fees, which investors then dispute",
        "Records or prices are wrong, or a risk is unmeasured",
        "Only realised gains may be counted in a day's P&L",
        "It should not: only an unexplained loss is a fault",
      ],
      answer: 1,
      why: "Somewhere a record or a price is off, or the book carries a risk never measured. A surprise gain is a fault too.",
      teaches: heading("Rules", "The P&L explain"),
    }),
    questionSlide({
      id: "bsd8-up-yet-lost",
      heading: "Up, and yet down",
      stem: "A record shows +8% over two years, but the average investor is down. How?",
      options: [
        "Fees build up in NAV, and the +8% leaves them out",
        "The +8% counts only the positions already closed",
        "Most money arrived after the gains, before the losses",
        "Money-weighted returns ignore when money came in",
      ],
      answer: 2,
      why: "Time-weighting leaves out when money arrived. The investors lived it: most of their money came in after the rise and before the fall.",
      teaches: heading("Rules", "Two ways to state a return"),
    }),
    questionSlide({
      id: "bsd8-purchase-pnl",
      heading: "The day's P&L",
      stem: `A made-up case. You held ${count(8_000)} shares that closed yesterday at ${price(5)}. Today you buy ${count(2_000)} more at ${price(5.8)}, and the close is ${price(5.5)}. No carry or costs. What is today's P&L?`,
      options: [
        aud(held),
        aud(held - bought),
        aud(purchase.total),
        aud(10_000 * 0.5),
      ],
      answer: 2,
      why: `Position: ${count(8_000)} × ${price(0.5)} = ${aud(held)}. Trading: ${count(2_000)} × (${price(5.5)} − ${price(5.8)}) = ${aud(bought)}. Together ${aud(purchase.total)}.`,
      teaches: heading("Cases", "Prices and trades"),
    }),
    questionSlide({
      id: "bsd8-money-after-loss",
      heading: "Loss first",
      stem: `A made-up case. A fund makes ${whole(LATER[0] ?? 0)} in year one and ${whole(LATER[1] ?? 0)} in year two. An investor put in ${millions(FIRST)} at the start and ${millions(MORE)} after year one. What is true?`,
      options: [
        `The investor beat the fund's ${whole(laterFund.total)} record`,
        "Year one was a loss, so the investor lost",
        "Both returns match, as it is the same fund",
        "Money-weighted is the lower return",
      ],
      answer: 0,
      why: `Time-weighted: 0.8 × 1.3 − 1 = ${whole(laterFund.total)}. Most of the money arrived just before the gain, so the investor is up ${millions(laterInvestor.gain)}: ${millions(FIRST * 0.8)} + ${millions(MORE)}, × 1.3 = ${millions(laterInvestor.value)} on ${millions(laterInvestor.paidIn)}. So the money-weighted return is the higher one.`,
      teaches: heading("Cases", "The investor's money"),
    }),
  ],
};

export default deck;
