import {
  cols,
  env,
  figure,
  hl,
  questionSlide,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { RULES } from "./financial-analysts/07-rules";
import { levelBars } from "./financial-analysts/charts";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
} from "./financial-analysts/common";
import {
  CAFES_BY_RIVAL,
  pct,
  usd,
  usdSay,
} from "./financial-analysts/harbour-roast";
import { brief, expansion } from "./financial-analysts/the-accounts";
import {
  RATE,
  SITES_WITHOUT_RIVAL,
  badYear,
  base,
  breakEvenOrders,
  firstStep,
  goodSite,
  likeRival,
} from "./financial-analysts/the-case";
import { presentValue } from "./financial-analysts/valuation";

/**
 * Session 7 of the financial analysts course: inside, is it worth the money? Principle: money
 * spent now must come back later, and later money is worth less; a case says how much, how soon
 * and how sure. Rules: what to count, cash after tax, payback, discounting, net present value, the
 * rate, the number that flips the answer, payback against value, the one-page case. Cases: Sam's
 * three checks, where the café is, two steps of the loan, Sam's page, and Starbucks closing 600
 * stores in 2008. The rules are in `07-rules.ts`, the sums in `the-case.ts` and `valuation.ts`.
 */

const BANK_LINE = 2.5;
const times = (cover: number) => `${cover.toFixed(1)}×`;
const signed = (amount: number) => usd(amount, { sign: true });
const today = (years: number) =>
  `$${Math.round(presentValue(1000, RATE, years)).toLocaleString("en-US")}`;
const nearSites = 30 - SITES_WITHOUT_RIVAL;
const far = CAFES_BY_RIVAL.far.ordersPerDay;
const near = CAFES_BY_RIVAL.near.ordersPerDay;
const breakEven = breakEvenOrders.toFixed(0);

const deck: DeckSource = {
  id: "financial-analysts-07-worth-the-money",
  version: 1,
  title: "Inside: is it worth the money?",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 7 of 10. Money spent now must come back later, and later money is worth less. Sam writes the full case for 30 more cafés, promised two weeks ago.",
      "Welcome to session seven: is it worth the money? On day fifteen of October, the finance chief asked Sam whether Harbour Roast could afford thirty more cafés. Sam's quick answer was, not from our own cash, and with a loan, perhaps. Sam had not checked the sites, the rate, or a bad year, and promised the full case in two weeks. This is that case. It is one of the most common pieces of work inside a company: someone wants to spend money now, and the analyst says whether it will come back. First the principle, then ten rules, then five cases, one of them real. Five questions close the session.",
    ),

    principle(
      "Money now, money later",
      table(
        1,
        "What $1,000, paid later, is worth today, if money can earn 10% a year.",
        ["Paid in", "Worth today"],
        [
          ["Today", "$1,000"],
          ["1 year", today(1)],
          ["5 years", today(5)],
          ["10 years", today(10)],
        ],
      ) +
        `<p>Money spent now must come back later, and ${hl("later money is worth less")}: it could have been earning, and it is less sure.</p>`,
      "Here is the principle. Money that a company spends now must come back later, and later money is worth less. Two reasons. First, money today can be put to work. If it can earn ten percent a year, a thousand dollars today grows to eleven hundred in a year. So a thousand dollars that arrives in a year is worth only about nine hundred and nine today. In ten years, the same thousand is worth about three hundred and eighty-six. Second, later money is less sure. Customers move, rivals open, the economy turns. A promise of money in ten years is a promise about a world nobody can see yet. Every spending decision has this shape: money out now, money back later, and the question of whether enough comes back.",
    ),
    principle(
      "How much, how soon, how sure",
      table(
        2,
        "Three questions, and the tool for each.",
        ["The reader asks", "The analyst shows"],
        [
          ["How much will it add?", "Net present value"],
          ["How soon is the money back?", "Payback"],
          [
            "How sure can we be?",
            "Cases, and the number that flips the answer",
          ],
        ],
      ) +
        env(
          "note",
          "The analyst does not decide. The board does. The analyst makes the choice clear.",
        ),
      "The analyst shows three things. How much the project will add, measured as net present value, which we meet in rule six. How soon the money comes back, measured as payback. And how sure anyone can be, shown with cases, and with the one number that would flip the answer from yes to no. Notice who decides. Not Sam. The board decides, and it may weigh things that no spreadsheet holds: the chief executive's plans, a rival's next move, the mood of the bank. Sam's job is to make the choice clear: what it is worth, what it rests on, and what could go wrong. A good case can lead to a no, and still be a good case.",
    ),

    ...RULES,

    example(
      "Sam's three checks",
      table(
        10,
        "The gaps of day 15, two weeks later.",
        ["Check", "What Sam found"],
        [
          [
            "The sites",
            `${String(SITES_WITHOUT_RIVAL)} of the 30 have no rival nearby. Ours like that take ${String(far)} orders a day.`,
          ],
          ["The rate", "10% after tax, not the loan's 7%"],
          [
            "A bad year",
            `5% fewer orders at those sites, for ten years: still ${signed(badYear.npv)} a café`,
          ],
        ],
      ) +
        `<p>A café at a site with no rival adds ${signed(goodSite.npv)}. At one of the other ${String(nearSites)}, like our cafés near the rival, only ${signed(likeRival.npv)}.</p>`,
      `Now the cases. On day fifteen, Sam listed three things that had not been checked. Here is what two weeks found. The sites: the property team has thirty, and ${String(SITES_WITHOUT_RIVAL)} of them have no rival within a short walk. Our own cafés with no rival close by take ${String(far)} orders a day, so that is the fair comparison. The other ${String(nearSites)} should be compared with our cafés near the rival, at ${String(near)}. The rate: ten percent after tax, the rate Harbour Roast uses for cafés, not the seven percent of the loan. And a bad year: if the new cafés at the good sites take five percent fewer orders, for all ten years, each is still worth ${usdSay(badYear.npv)} more than it costs. So a café at a good site adds ${usdSay(goodSite.npv)}. At a site near the rival, ${usdSay(likeRival.npv)}. The sites matter more than anything else in the case.`,
    ),
    example(
      "Where the café is",
      cols(
        figure(
          levelBars({
            rows: [
              {
                label: `${String(far)} orders a day: no rival close by`,
                value: goodSite.npv / 1e6,
              },
              { label: "430: today's average", value: base.npv / 1e6 },
              {
                label: `${String(near)}: near the rival`,
                value: likeRival.npv / 1e6,
              },
            ],
            unit: "million dollars of net present value",
            show: (v) => signed(v * 1e6),
          }),
          2,
          "What one new café adds, after tax, at 10%.",
        ),
        `<p>A café's rent and most staff cost the same at ${String(near)} orders as at ${String(far)}. So fewer orders come out of a thin margin. At the good sites, 5% fewer orders take ${pct(badYear.npv / goodSite.npv - 1, 0).slice(1)} off the value.</p>` +
          `<p>Below about ${breakEven} orders a day, a café is worth less than it costs.</p>`,
      ),
      `Case two: where the café is. A café at a site with no rival close by, taking ${String(far)} orders a day, adds ${usdSay(goodSite.npv)}. One as busy as today's average adds ${usdSay(base.npv)}. One that does only as well as our cafés near the rival adds just ${usdSay(likeRival.npv)}: above zero, but only about six orders a day from the line. Why does it fall so fast? A café's rent and most of its staff cost the same at three hundred and eighty-six orders as at four hundred and forty-five, so the missing orders come out of a thin margin. Even at the good sites, five percent fewer orders take about a third off the value. This chart is the real risk of the plan. It is not whether cafés make money. It is where they are.`,
    ),
    example(
      "Two steps, not one",
      cols(
        figure(
          levelBars({
            rows: [
              { label: "Now", value: Number(expansion.coverNow.toFixed(1)) },
              {
                label: "First 15 cafés",
                value: Number(firstStep.cover.toFixed(1)),
              },
              {
                label: "All 30 at once",
                value: Number(expansion.coverAfter.toFixed(1)),
              },
            ],
            mark: {
              label: `the bank's line ${times(BANK_LINE)}`,
              value: BANK_LINE,
            },
            show: times,
          }),
          3,
          "How many times operating profit covers the interest.",
        ),
        `<p>All 30 at once means borrowing ${brief(expansion.cost)}, and cover falls under the bank's line.</p>` +
          `<p>Fifteen first, at sites with no rival: ${brief(firstStep.loan)}, cover ${times(firstStep.cover)}.</p>` +
          `<p>The other 15, with the ${String(nearSites)} sites near the rival, only once the first are earning.</p>`,
      ),
      `Case three: two steps, not one. A case is not only whether, but how. All thirty at once means borrowing ${usdSay(expansion.cost)}, and as the lender showed in session one, operating profit would cover the interest only about two times, under the bank's line of two and a half. The interest starts at once, and the new cafés earn nothing until they open. So Sam splits it. Fifteen cafés first, at sites with no rival close by: a loan of ${usdSay(firstStep.loan)}, and cover stays at about three times. The other fifteen, which include the ${String(nearSites)} sites near the rival, wait until the first are open and earning. Splitting costs a little, because the second step comes later. But it keeps the bank comfortable, and it buys something valuable: real orders from real new cafés before the riskier half of the money is spent.`,
    ),
    example(
      "Sam's page",
      table(
        11,
        "Sam's page to the board.",
        ["Part", "What Sam writes"],
        [
          [
            "<b>Answer</b>",
            "Yes, in two steps: 15 now at sites with no rival, the rest after a test.",
          ],
          [
            "<b>Number</b>",
            `A café at such a site adds ${signed(goodSite.npv)} after tax at 10%, and pays back in ${goodSite.payback.toFixed(1)} years.`,
          ],
          [
            "<b>Risk</b>",
            `Near the rival, a café adds only ${signed(likeRival.npv)}. Below ${breakEven} orders a day, it loses value.`,
          ],
          [
            "<b>What would change my mind</b>",
            "The first 15 under 430 orders a day after six months: stop at 15.",
          ],
        ],
      ),
      `Case four: Sam's page. The answer comes first: yes, in two steps, fifteen now, at sites with no rival close by, and the rest after a test. The number: a café at such a site adds ${usdSay(goodSite.npv)}, after tax at ten percent, and pays back in ${goodSite.payback.toFixed(1)} years. The risk: near the rival, a café adds very little, and below ${breakEven} orders a day, it is worth less than it costs. And what would change Sam's mind: if the first fifteen average under four hundred and thirty orders a day after six months, stop at fifteen. If cafés at the best sites cannot reach today's average, the sites near the rival will not earn their cost. That last line turns one big bet into a small bet and a decision later, with a test that anyone can check.`,
    ),
    example(
      "A real one: Starbucks, 2008",
      `<p>In July 2008 Starbucks said that it would close about 600 of its own US stores.</p>` +
        table(
          12,
          "Starbucks, 1 July 2008.",
          ["", "What it said"],
          [
            ["Opened", "About 70% since its 2006 financial year began"],
            [
              "Why close",
              "Not profitable at the store level, nor expected to give acceptable returns; a weaker economy",
            ],
            ["Jobs", "Up to 12,000 affected"],
          ],
        ) +
        `<p>Most were new. Growth that does not earn its cost is ${hl("not growth worth having")}.</p>` +
        `<p class="small">Source: Starbucks press release and 8-K, 1 July 2008.</p>`,
      "Last case, real. In July twenty oh eight, Starbucks announced that it would close about six hundred of the stores it ran in the United States. Read who they were. About seventy percent had opened in less than three years, since the start of its twenty oh six financial year. The company said they were not profitable at the store level, and not expected to give acceptable returns, with the economy getting weaker. Up to twelve thousand jobs were affected. Each of those stores was opened because someone expected it to earn. Opening fast, the company had built hundreds that did not earn enough. This is the risk in Sam's chart, at the scale of a real company. It is why Sam's page ends with a test, and why the second step waits for real orders.",
    ),

    questionSlide({
      id: "fa7-sunk",
      heading: "Two million spent",
      stem: "A company has spent $2m designing a product. Finishing it would cost $3m more, and bring in cash worth $2.5m today. What should it do?",
      options: [
        "Finish it, or the $2m already spent is wasted",
        "Stop: $3m more brings back only $2.5m",
        "Finish it: $2.5m is more than $2m",
        "Finish it: $2.5m of value beats none",
      ],
      answer: 1,
      why: "The $2m is spent whatever happens. From here, $3m buys $2.5m of value, so finishing loses another $0.5m.",
      say: "A company has spent 2 million dollars designing a product. Finishing it would cost 3 million more, and bring in cash worth 2 and a half million today. What should it do? Tap the answer you think is right.",
      teaches: heading("Rules", "Leave out money already spent"),
    }),
    questionSlide({
      id: "fa7-late",
      heading: "Two years late",
      stem: "The cost of a project is still paid today, but the cash it brings in will arrive two years later than planned. The total is the same. What happens to its net present value?",
      options: [
        "Nothing: the total is the same",
        "It falls",
        "It rises, because there is more time",
        "Only its payback changes",
      ],
      answer: 1,
      why: "Later money is worth less today. The same cash, arriving later, is discounted more, while the cost is not, so the value falls. Payback gets longer too.",
      say: "The cost of a project is still paid today, but the cash it brings in will arrive two years later than planned. The total is the same. What happens to its net present value? Tap the answer you think is right.",
      teaches: heading("Rules", "Later money is worth less"),
    }),
    questionSlide({
      id: "fa7-machines",
      heading: "Room for one machine",
      stem: "There is room for one machine. Each costs $50,000. A pays back within a year, then stops: it adds $5,000 of value. B pays back in three years and runs for ten: it adds $52,000. Cash is not short. Which?",
      options: [
        "A, because it pays back sooner",
        "Either: both add value",
        "Neither, until B pays back faster",
        "B, because it adds more value",
      ],
      answer: 3,
      why: "When cash is not short, pick the project that adds more value. A quick payback wins only when cash is short.",
      say: "There is room for one machine. Each costs 50 thousand dollars. A pays back within a year, then stops, and adds 5 thousand dollars of value. B pays back in three years and runs for ten, and adds 52 thousand. Cash is not short. Which do you pick? Tap the answer you think is right.",
      teaches: heading("Rules", "Payback and value can disagree"),
    }),
    questionSlide({
      id: "fa7-rate",
      heading: "Two cafés, two rates",
      stem: "Two plans promise the same cash: a café in a city where the chain has 40, and its first café in a new country. How should the analyst value them?",
      options: [
        "At the same rate, since the cash is the same",
        "At the rate of the loan that pays for them",
        "The new country at a higher rate, for its higher risk",
        "The new country at a lower rate, to encourage growth",
      ],
      answer: 2,
      why: "The rate should match the risk of the project. A first café in a new country is less sure, so its cash is discounted more.",
      say: "Two plans promise the same cash: a café in a city where the chain already has forty, and its first café in a new country. How should the analyst value them? Tap the answer you think is right.",
      teaches: heading("Rules", "Choose the rate for the risk"),
    }),
    questionSlide({
      id: "fa7-news",
      heading: "Which news matters?",
      stem: "Sam's yes rests on the 18 sites with no rival close by. Which news would most change it?",
      options: [
        "The site surveys cost $0.1m more than planned",
        "The rival will open next to 10 of those 18 sites",
        "Head office will cost the same next year",
        "The four cafés built in September cost a little more",
      ],
      answer: 1,
      why: "The case turns on orders, and so on rivals. A café near the rival is barely worth its cost. The surveys and the four cafés are already spent, and head office does not change.",
      say: "Sam's yes rests on the 18 sites with no rival close by. Which news would most change it? Tap the answer you think is right.",
      teaches: heading("Cases", "Where the café is"),
    }),
  ],
};

export default deck;
