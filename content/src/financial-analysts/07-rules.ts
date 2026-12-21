import { cols, env, figure, hl, steps, table } from "@joes-learning-app/kits";
import { levelBars } from "./charts";
import { rule } from "./common";
import { CAFES_BY_RIVAL, usd, usdSay } from "./harbour-roast";
import { OPENING_COST } from "./statements";
import { thousands, thousandsSay } from "./the-accounts";
import {
  FAST,
  LIFE,
  RATE,
  SLOW,
  SURVEYS,
  atRates,
  base,
  breakEvenOrders,
  yearValues,
} from "./the-case";
import { netPresentValue, paybackYears } from "./valuation";

const fast = netPresentValue(FAST.cost, FAST.perYear, RATE, FAST.years);
const slow = netPresentValue(SLOW.cost, SLOW.perYear, RATE, SLOW.years);
const signed = (amount: number) => usd(amount, { sign: true });
const rateName = (rate: number) => `${String(Math.round(rate * 100))}%`;
const [atLoan, atOurs, atRisky] = atRates as [
  (typeof atRates)[number],
  (typeof atRates)[number],
  (typeof atRates)[number],
];
/** The years that the chart of rule five shows: all ten would not fit. */
const SHOWN_YEARS = [1, 2, 4, 6, 8, 10] as const;
const quickPayback = OPENING_COST / base.beforeTax;
const near = CAFES_BY_RIVAL.near.ordersPerDay;

/** The ten rules of session 7, is it worth the money: what to count, payback, value, the rate, the page. */
export const RULES = [
  rule(
    "Count only what changes",
    table(
      3,
      "Sam's case for 30 cafés: what goes in.",
      ["Item", "In?", "Because"],
      [
        [
          "The new cafés' sales, beans, rent and staff",
          "In",
          "They happen only if we say yes",
        ],
        ["Opening them, $800,000 each", "In", "Paid only if we say yes"],
        ["Tax on their profit", "In", "Paid only if they earn"],
        ["Head office", "Out", "The same either way"],
        ["Interest on the loan", "Out", "The rate already charges for money"],
      ],
    ) +
      `<p>Ask of every line: ${hl("would it be different")} if we said no?</p>`,
    "Rule one: count only what changes. A case compares two futures, one where we say yes, and one where we say no, and only the differences belong in it. The new cafés' sales are in, and so are their beans, rent and staff, because none of it happens if we say no. The cost of opening them is in, and so is the tax on their profit. Head office is out. It costs three million dollars a quarter with thirty more cafés or without them, so it does not change the answer. If it did grow, say with two more area managers, that growth would be in. And the interest on the loan is out, for a reason we will meet in rule seven: the rate that the case uses already charges for the money. Count it twice, and a good café looks like a bad one.",
  ),
  rule(
    "Leave out money already spent",
    `<p>Harbour Roast has already paid ${thousands(SURVEYS)} for surveys of the 30 sites. It stays spent, whatever the board decides. So it is ${hl("not in the case")}.</p>` +
      `<p>The same goes for the four cafés built in September. Whether they were worth it is history. Whether to build more is the question.</p>` +
      env(
        "note",
        "“We have spent so much already” is a common reason to keep a bad project going. It is never a good one.",
      ),
    `Rule two: leave out money that is already spent. Harbour Roast has paid ${thousandsSay(SURVEYS)} for surveys of the thirty sites. Should that count against the plan? No. Say yes or say no, the money is gone. The same is true of the four cafés that were built in September. Whether they were worth building is history. The question in front of the board is whether to build more. This money is called a sunk cost, and it causes real damage. Projects keep going for years because so much has been spent already, and stopping feels like admitting a loss. But the loss has already happened. The only question a case can answer is: from here, does the money still to be spent bring back more than it costs?`,
  ),
  rule(
    "Count cash after tax, when it moves",
    table(
      4,
      "One new café, as busy as today's average.",
      ["When", "What", "Cash"],
      [
        ["The day it opens", "Fitting it out", "−$800,000"],
        [
          `Each of ${String(LIFE)} years`,
          "Cash from running it",
          `+${thousands(base.beforeTax)}`,
        ],
        [
          "",
          `Tax on its profit of ${thousands(base.profit)}`,
          `−${thousands(base.tax)}`,
        ],
        ["", "<b>Cash it keeps</b>", `<b>+${thousands(base.cashPerYear)}</b>`],
      ],
    ) +
      `<p>Profit spreads the $800,000 over ten years. Cash says ${hl("when")} it really leaves.</p>` +
      `<p>Tax is on profit, after the $80,000 equipment charge. So the charge lowers the tax, though no cash goes on it.</p>`,
    `Rule three: count cash after tax, and count it when it moves. Profit spreads the cost of the café's equipment over ten years, eighty thousand dollars a year. That is right for judging a year. But a case is a decision about time, and in cash, all eight hundred thousand leaves on the day the builders are paid. After that, running the café brings in ${thousandsSay(base.beforeTax)} a year. Tax is charged on its profit, which is that cash less the equipment charge: ${thousandsSay(base.profit)}. At twenty-five percent, that is ${thousandsSay(base.tax)}. So the café keeps ${thousandsSay(base.cashPerYear)} a year. Notice something useful. The equipment charge is not cash, yet it lowers the tax, and the tax is cash. That is one reason why the charge matters even to people who only care about cash.`,
  ),
  rule(
    "Payback: how soon",
    `<p>${hl("Payback")} = what it costs ÷ the cash it brings in each year.</p>` +
      `<p>One café: $800,000 ÷ ${thousands(base.cashPerYear)} = <b>${base.payback.toFixed(1)} years</b>. Sam's quick answer on day 15, ${quickPayback.toFixed(1)} years, was before tax.</p>` +
      table(
        5,
        "What payback can and can't tell you.",
        ["It tells you", "It ignores"],
        [
          ["How long the money is at risk", "Everything after the payback"],
          ["Easy to explain to anyone", "That later money is worth less"],
        ],
      ),
    `Rule four: payback says how soon. Divide what the project costs by the cash that it brings in each year. For one café, eight hundred thousand divided by ${thousandsSay(base.cashPerYear)} is ${base.payback.toFixed(1)} years. On day fifteen, Sam said ${quickPayback.toFixed(1)}. That quick answer left out tax, and this is exactly the kind of thing that a full case corrects. Payback is popular because anyone can follow it, and because it says how long the money is at risk. A café that pays back in two years is safer than one that takes eight, because less can go wrong in two years. But it ignores two things. It ignores everything after the payback, so a café that closes in year five looks as good as one that lasts ten. And it treats a dollar in year three as worth the same as a dollar today.`,
  ),
  rule(
    "Later money is worth less",
    cols(
      figure(
        levelBars({
          rows: SHOWN_YEARS.map((year) => ({
            label: `Year ${String(year)}`,
            value: Math.round((yearValues[year - 1] ?? 0) / 1000),
          })),
          unit: "thousand dollars, valued today",
          show: (v) => `$${String(v)}k`,
        }),
        1,
        `The same ${thousands(base.cashPerYear)} a year, valued today at 10%: six of its ten years.`,
      ),
      `<p>A dollar today can earn 10% a year somewhere else. So a dollar in a year is worth about 91 cents today.</p>` +
        `<p>${hl("Value today")} = amount ÷ 1.1, once for each year it waits.</p>` +
        `<p>Year 10's cash is worth ${thousands(yearValues[LIFE - 1] ?? 0)} today.</p>`,
    ),
    `Rule five: later money is worth less. A dollar today can be put to work: lent out, or spent on another café, and Harbour Roast expects its money to earn about ten percent a year. So a dollar that arrives a year from now is worth about ninety-one cents today, because ninety-one cents today, earning ten percent, would grow into a dollar. Two years away, divide by one point one twice, and so on. The bars show the café's yearly cash, the same every year, valued today. The first year is worth ${thousandsSay(yearValues[0] ?? 0)}. By year ten, the same cash is worth only ${thousandsSay(yearValues[LIFE - 1] ?? 0)}. Turning later money into today's money like this is called discounting. And the later the cash, the more the rate matters.`,
  ),
  rule(
    "Net present value: worth today, minus the cost",
    table(
      6,
      `One café, at ${rateName(RATE)}.`,
      ["", "Amount"],
      [
        ["Ten years of cash, valued today", usd(base.value)],
        ["What it costs today", usd(-OPENING_COST)],
        ["<b>Net present value</b>", `<b>${signed(base.npv)}</b>`],
      ],
    ) +
      `<p>Above zero: the café earns ${hl("more than 10% a year")} on its cost. Below zero, the money would do better elsewhere.</p>`,
    `Rule six: net present value is what the future cash is worth today, minus what the project costs today. Add up all ten years of the last slide, and the café's cash is worth ${usdSay(base.value)} today. It costs eight hundred thousand. So its net present value is ${usdSay(base.npv)}. What does that mean? Above zero, the café earns more than ten percent a year on its cost, and the difference, valued today, is about four hundred thousand dollars. At exactly zero, it earns exactly ten percent. Below zero, the money would do better somewhere else, even if the café made a profit every single year. That last point surprises people. A profitable project can still be a bad use of money.`,
  ),
  rule(
    "Choose the rate for the risk",
    table(
      7,
      "One café, valued at three rates.",
      ["Rate", "Whose", "Net present value"],
      [
        [rateName(atLoan.rate), "The new loan", signed(atLoan.npv)],
        [rateName(atOurs.rate), "Harbour Roast, for cafés", signed(atOurs.npv)],
        [rateName(atRisky.rate), "A riskier project", signed(atRisky.npv)],
      ],
    ) +
      `<p>Not the loan's 7%. The owners carry more risk than the bank, and expect more. The ${hl("riskier")} the project, the higher the rate.</p>` +
      `<p>The rate is after tax, so the cash must be too.</p>`,
    `Rule seven: choose the rate for the risk. Why ten percent, when the bank lends at seven? Because the bank is paid first, and the owners are paid last. If the cafés struggle, the bank still gets its interest, and the owners get what is left. Taking more risk, they expect more. The rate for a project blends what the lenders and the owners expect, after tax, so the cash it is used on must be after tax too. And it should match the risk of the project, not of the company as a whole. A café like the hundred and eighteen it already runs gets ten percent. A café in a new country would deserve more. See what the rate does. At seven percent, the café is worth ${usdSay(atLoan.npv)} more than it costs. At fifteen, ${usdSay(atRisky.npv)}. Same café, same cash.`,
  ),
  rule(
    "Find the number that flips the answer",
    `<p>At how many orders a day is a new café worth exactly what it costs?</p>` +
      table(
        8,
        "Orders a café a day.",
        ["", "Orders"],
        [
          ["Today's average", "430"],
          ["The cafés near the rival", String(near)],
          [
            "<b>Worth exactly its cost</b>",
            `<b>${breakEvenOrders.toFixed(0)}</b>`,
          ],
        ],
      ) +
      `<p>That one number tells the board ${hl("how much room")} there is, and what to watch.</p>`,
    `Rule eight: find the number that flips the answer. Every case rests on a few assumptions, and one of them usually matters most. For the cafés it is orders. So Sam asks: at how many orders a day is a new café worth exactly what it costs, at ten percent? The answer is about ${breakEvenOrders.toFixed(0)}. Today's average is four hundred and thirty, which leaves room of about fifty orders a day. But the cafés near the rival take ${String(near)}, only about six above the line. This is more useful than any single value. It tells the board how much can go wrong before the plan stops being worth it, and it tells the managers what to watch. Readers remember one number. Make it this one.`,
  ),
  rule(
    "Payback and value can disagree",
    table(
      9,
      "Two made-up projects. Each costs $100,000, and only one can be chosen.",
      ["", "Fast", "Slow"],
      [
        [
          "Cash a year",
          `${thousands(FAST.perYear)}, for ${String(FAST.years)} years`,
          `${thousands(SLOW.perYear)}, for ${String(SLOW.years)} years`,
        ],
        [
          "Payback",
          `${paybackYears(FAST.cost, FAST.perYear).toFixed(1)} years`,
          `${paybackYears(SLOW.cost, SLOW.perYear).toFixed(1)} years`,
        ],
        [
          "Net present value at 10%",
          `+${thousands(fast)}`,
          `+${thousands(slow)}`,
        ],
      ],
    ) +
      `<p>Pick ${hl("Slow")}: it adds more value. Pick Fast only if cash is short. If the later years are unsure, lower them or raise the rate.</p>`,
    `Rule nine: payback and value can disagree, and when they do, value usually wins. Here are two made-up projects, each costing a hundred thousand dollars, and there is room for only one. Fast brings in sixty thousand a year for two years, then stops. It pays back in under two years. Slow brings in twenty-five thousand a year for ten years. It takes four years to pay back. Payback prefers Fast. But value it at ten percent, and Fast is worth only ${thousandsSay(fast)} more than it costs, while Slow is worth ${thousandsSay(slow)} more. So pick Slow, unless the company is short of cash, when getting it back quickly may matter more than getting more of it. And if you doubt the later years, do not switch to payback. Put the doubt where it belongs: lower those years, or raise the rate.`,
  ),
  rule(
    "One page, the answer first",
    `<p>A case for a busy board fits on one page, in this order:</p>` +
      steps([
        "<b>The answer.</b> Yes, no, or yes if.",
        "<b>The number</b> that it rests on.",
        "<b>The risk:</b> what could go wrong, and how much it would cost.",
        "<b>What would change my mind.</b>",
      ]) +
      `<p>The model, the sites and the sums go behind it, for anyone who asks.</p>`,
    "Rule ten: write it on one page, with the answer first. The board will read the first lines, and perhaps nothing else, so put the answer there. Yes, no, or yes if. Then the number that it rests on. Then the risk: what could go wrong, and what it would cost if it did. Last, what would change your mind. That line is the most honest one in the case, and the most useful, because it tells the reader what to watch after they decide. Everything else, the model, the site surveys, the sums, goes behind the page, for anyone who wants to check it. Many analysts write it the other way round, as the story of their work, with the answer at the end. Busy readers never get there.",
  ),
];
