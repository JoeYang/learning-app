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
import { RULES } from "./financial-analysts/04-rules";
import { causeBars } from "./financial-analysts/charts";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
} from "./financial-analysts/common";
import { pct, usd, usdSay } from "./financial-analysts/harbour-roast";
import { JUNE, MOVES } from "./financial-analysts/statements";
import {
  brief,
  cafe,
  expansion,
  flow,
  lines,
  profitGrowth,
  september,
  thousands,
  thousandsSay,
} from "./financial-analysts/the-accounts";

/**
 * Session 4 of the financial analysts course: reading the accounts. Principle: three statements
 * tell one story, and profit is not cash. Rules: each statement, what makes profit and cash
 * differ, how the three join, what to read first, adjusted figures, the notes. Cases: one new
 * café, a quarter of more profit and less cash, a real one from Target, and two companies with the
 * same profit. The rules are in `04-rules.ts`, the amounts in `the-accounts.ts`, and the rest in
 * `sources.md`.
 */

/**
 * Target's first quarter of 2022, in dollars, from its cash flow statement. The last line is what
 * the others leave of the 1,394 million that operations used.
 */
const TARGET = [
  { label: "Net earnings", amount: 1_009e6 },
  { label: "Depreciation, added back", amount: 679e6 },
  { label: "More stock", amount: -1_181e6 },
  { label: "Suppliers paid", amount: -1_560e6 },
  { label: "Everything else", amount: -341e6 },
] as const;

const deck: DeckSource = {
  id: "financial-analysts-04-reading-accounts",
  version: 1,
  title: "Reading the accounts",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 4 of 10. Three statements tell one story: what a company earned, what it owns and owes, and where its cash went. We read them with the numbers of Harbour Roast, a made-up café chain.",
      "Welcome to session four: reading the accounts. Every company of any size writes three statements about itself, and every analyst starts from them, inside the company or outside. You do not need to be an accountant. You need to know what each statement can tell you, how they fit together, and where they can fool you. We use the accounts of Harbour Roast, our made-up chain of cafés, for the thirteen weeks to the end of September. First the principle, then ten rules, then five cases, one of them real. Five questions close the session.",
    ),

    principle(
      "Three statements, one story",
      table(
        1,
        "What each statement is for.",
        ["Statement", "The question it answers", "Covers"],
        [
          ["Profit statement", "Did it earn more than it used up?", "A period"],
          ["Balance sheet", "What does it own, and owe?", "One day"],
          [
            "Cash flow statement",
            "Where did the cash come from, and go?",
            "A period",
          ],
        ],
      ) +
        env(
          "note",
          "Read only one, and it can fool you. A company can report a profit and still run out of cash.",
        ),
      "A company tells its story three times. The profit statement says whether it earned more than it used up, over a period such as a quarter or a year. You will also hear it called the income statement, or the P and L, for profit and loss. The balance sheet says what it owns and what it owes, on one day, usually the last day of the period. And the cash flow statement says where the cash came from, and where it went. Why three? Because each one can fool you on its own. A company can report a profit and run out of cash in the same month. It can have plenty of cash only because it borrowed it. Read together, they check each other.",
    ),
    principle(
      "One sale, three statements",
      `<p>In September an office takes $1,000 of coffee and food. It pays in November. The ingredients cost $300.</p>` +
        table(
          2,
          "The same sale, as each statement sees it.",
          ["", "September", "November"],
          [
            ["Profit", "Sale +$1,000, ingredients −$300", "Nothing"],
            [
              "Balance sheet",
              "Owed to us +$1,000, stock −$300",
              "Cash +$1,000, owed to us −$1,000",
            ],
            ["Cash flow", "Nothing", "+$1,000"],
          ],
        ) +
        `<p>The sale counts when the food is ${hl("delivered")}, not when it is paid for.</p>`,
      "Follow one sale through all three. In September an office takes a thousand dollars of coffee and food, and it will pay in November. The ingredients were bought and paid for long ago, and cost three hundred. In September the profit statement shows the sale, and takes off the ingredients: seven hundred dollars of profit, before any other cost. No cash has moved. So where did the seven hundred go? Look at the balance sheet. The office now owes us a thousand, and there is three hundred less stock on the shelf. In November the cash arrives, and the profit statement shows nothing at all, because it counted the sale when the food was delivered. One sale, two months, three views, and all of them true.",
    ),
    principle(
      "Profit is not cash",
      `<p>Two things pull them apart:</p>` +
        steps([
          "<b>Timing.</b> Sold, but not paid for yet. Bought, but not used yet.",
          "<b>Spreading.</b> Equipment is paid for once, and charged to profit over the years it lasts.",
        ]) +
        table(
          3,
          "Two different questions.",
          ["", "Profit", "Cash"],
          [
            ["Asks", "Is this worth doing?", "Can we pay the bills on Friday?"],
            ["Is", "Partly judgment", "A count"],
          ],
        ) +
        `<p>You need both answers.</p>`,
      "So profit is not cash. Two things pull them apart. The first is timing. You have sold something and not been paid, or bought something and not used it yet. The second is spreading. An oven is paid for once, and then charged to profit a little at a time, over the years it lasts. Profit answers the question, is this worth doing? Cash answers another: can we pay the bills on Friday? Profit needs judgment. Somebody has to decide how long an oven lasts, and whether a late customer will ever pay. Cash is closer to a count: it is in the bank, or it is not. People like to say that one matters more than the other. A company needs both. Without profit it has no reason to exist, and without cash it has no time.",
    ),

    ...RULES,

    example(
      "One new café, for a year",
      table(
        11,
        "A café that is as busy as the average. Before tax.",
        ["", "The day it opens", "After a year"],
        [
          ["Profit so far", "Nothing", thousands(cafe.profit)],
          ["Cash so far", "−$800,000", thousands(cafe.cashSoFar)],
          ["Equipment in the books", "$800,000", thousands(cafe.equipment)],
        ],
      ) +
        `<p><b>Day one</b> is a swap: cash becomes equipment. Nothing has been lost.</p>` +
        `<p><b>In the year</b> it brings in ${thousands(cafe.cashIn)} of cash. Take off the equipment charge of $80,000, and the profit is ${thousands(cafe.profit)}.</p>`,
      `Now the cases. First, one new café, and suppose it is as busy as the average one from the day it opens. On that day, eight hundred thousand dollars has gone to the builders. Is that a loss? No. The profit statement shows nothing at all. Cash has been swapped for equipment, and the balance sheet has the same total as before. Now let a year go by. The café sells about a million dollars of coffee and food. After ingredients, rent and staff, it has brought in ${thousandsSay(cafe.cashIn)} of cash. Profit takes one more cost, the equipment charge of eighty thousand, so it is ${thousandsSay(cafe.profit)}. A profitable first year, then, and the café is still ${thousandsSay(cafe.cashSoFar)} of cash behind. Both are true. This is why a company that opens cafés quickly can be profitable, and always short of money.`,
    ),
    example(
      "Profit up 81%, cash down a third",
      cols(
        figure(
          causeBars({
            rows: [
              { label: "Net profit", amount: flow.netProfit },
              {
                label: "Equipment charge, added back",
                amount: flow.equipmentCharge,
              },
              {
                label: "Stock, customers and suppliers",
                amount: flow.working,
              },
              { label: "Four new cafés", amount: flow.newEquipment },
              { label: "Loan repaid", amount: flow.loan },
            ],
            total: "Change in cash",
          }),
          3,
          "From net profit to cash.",
        ),
        `<p>Net profit is ${usd(lines.netProfit)}, up ${pct(profitGrowth, 0).slice(1)} on a year ago.</p>` +
          `<p>Cash fell from ${usd(JUNE.cash)} to ${usd(september.cash)}.</p>` +
          `<p>The largest bar is four cafés that the builders have finished, and that have not sold a coffee yet.</p>`,
      ),
      `Case two is Harbour Roast's whole quarter. Net profit is ${usdSay(lines.netProfit)}, up eighty-one percent on a year ago. A good headline. And in the same thirteen weeks, cash fell from six million dollars to ${usdSay(september.cash)}. Walk down the bars. Start with the profit. Add back the equipment charge of ${usdSay(flow.equipmentCharge)}, because no cash left for it this quarter. Take off ${usdSay(Math.abs(flow.working))} for stock, customers and suppliers. Then comes the long bar: ${usdSay(Math.abs(flow.newEquipment))} to the builders of four new cafés, which had not served a single coffee by the end of September. Last, half a million repaid to the bank. The sum is ${usdSay(Math.abs(flow.change))} less cash. Nothing here is wrong, and nobody has cheated. But if you had read only the profit statement, you would have missed it completely.`,
    ),
    example(
      "Is that a problem?",
      table(
        12,
        "The same drains, sorted by what they mean.",
        ["Cash went on", "Amount", "What to ask"],
        [
          [
            "New cafés",
            usd(flow.newEquipment, { sign: true }),
            "A choice. Will they be busy enough?",
          ],
          [
            "Beans bought early",
            usd(-MOVES.stock, { sign: true }),
            "Timing. Used up by spring?",
          ],
          [
            "Suppliers paid sooner",
            usd(MOVES.billsToPay, { sign: true }),
            "Who decided, and why?",
          ],
          [
            "Customers paying later",
            usd(-MOVES.owedToUs, { sign: true }),
            "Will they pay at all?",
          ],
        ],
      ) +
        `<p>At this pace, ${usd(september.cash)} lasts less than <b>two more quarters</b>.</p>` +
        `<p>So 30 more cafés, at ${brief(expansion.cost)}, can't come from the company's own cash.</p>`,
      `Case three: is that a problem? An analyst sorts the drains by what they mean. The new cafés are a choice. The question is whether they will be busy enough to earn it back. The beans are timing. If they are used up by spring, the cash returns. Paying suppliers sooner is odd, so ask who decided it, and what the company got for it. And customers paying later is the smallest line, and the one to watch, because a customer who pays late sometimes does not pay at all. Then look ahead. Another quarter like this takes another two million, so the cash lasts less than two more quarters. The company also wants thirty more cafés, which cost ${usdSay(expansion.cost)}. The accounts have just told you that someone else will have to put up the money: a lender, or new owners.`,
    ),
    example(
      "A real one: Target, spring 2022",
      cols(
        figure(
          causeBars({
            rows: TARGET,
            total: "Cash from operations",
            show: (a) =>
              `${a < 0 ? "−" : "+"}$${Math.abs(a / 1e9).toFixed(2)}bn`,
          }),
          4,
          "Target, 13 weeks to 30 April 2022.",
        ),
        `<p>Target earned $1.01bn, and running its shops used up $1.39bn of cash.</p>` +
          `<p>Sales were up 4% on a year before. The stock in its shops and warehouses was up <b>43%</b>.</p>` +
          `<p>The profit was real. More than all of it went into stock.</p>` +
          `<p class="small">Source: quarterly report filed with the SEC, 27 May 2022.</p>`,
      ),
      "Case four is real. Target is one of the largest chains of shops in the United States. In the thirteen weeks to the end of April, twenty twenty-two, it reported net earnings of about one billion dollars. And in the same quarter, its operations used up one point four billion of cash. Read the bars as we did for Harbour Roast. Start with the profit. Add back depreciation. Then take off more than a billion for stock, and one and a half billion because it paid its suppliers more than it ran up in new bills. Compare two growth rates. Sales were four percent above the year before. Stock was forty-three percent above. Goods had come in much faster than they were going out. Anyone who set those two numbers side by side had the question to ask: how will you sell all this, and at what price?",
    ),
    example(
      "Same profit, two companies",
      table(
        13,
        "Two suppliers, both made up. Change is against last year.",
        ["", "North", "South"],
        [
          ["Sales", "$100m, up 8%", "$100m, up 8%"],
          ["Net profit", "$10m", "$10m"],
          ["Owed by customers", "$12m, up 7%", "$31m, up 60%"],
          ["Cash from operations", "$13m", "−$2m"],
        ],
      ) +
        `<p>Who would you lend to?</p>` +
        `<p>South's customers owe far more, though its sales grew no faster. Perhaps they can't pay, were sold too much, or were given longer to pay. <b>A bill that is never paid ends as a cost.</b></p>`,
      "Last case: two suppliers with the same sales, the same growth, and the same ten million of profit. If you stop at the profit statement, they are twins. Now look at the other two. North's customers owe twelve million, up seven percent, in step with its sales. It turned its profit into thirteen million of cash. South's customers owe thirty-one million, up sixty percent, though sales grew only eight. And its operations used up two million of cash. So where is South's profit? It is in unpaid bills. Perhaps its customers are in trouble. Perhaps it pushed goods onto them at the end of the year, to reach a target. Or perhaps it only gave them longer to pay. If some of that money never comes, it ends as a cost, and part of this year's profit goes with it. An analyst cannot prove it from here. But now they know what to ask.",
    ),

    questionSlide({
      id: "fa4-posters",
      heading: "The printer's March",
      stem: "A printer delivers $5,000 of posters in March. The customer will pay in May. What do March's statements show?",
      options: [
        "Nothing yet: the sale counts in May",
        "Cash is up $5,000, and so are sales",
        "Sales are up $5,000, and cash has not moved",
        "The printer owes $5,000 until May",
      ],
      answer: 2,
      why: "The sale counts when the posters are delivered. Until May, the $5,000 sits on the balance sheet as money owed by the customer.",
      say: "A printer delivers five thousand dollars of posters in March. The customer will pay in May. What do March's statements show? Tap the answer you think is right.",
      teaches: heading("Principle", "One sale, three statements"),
    }),
    questionSlide({
      id: "fa4-oven",
      heading: "The new oven",
      stem: "On 1 January a bakery pays $60,000 for an oven that lasts six years. What does that year show?",
      options: [
        "Profit −$10,000, cash −$60,000",
        "Profit −$60,000, cash −$60,000",
        "Profit −$10,000, cash −$10,000",
        "Profit −$60,000, cash −$10,000",
      ],
      answer: 0,
      why: "All the cash leaves on 1 January. Profit takes a charge of $60,000 ÷ 6 = $10,000 in each year that the oven lasts.",
      say: "On the first of January a bakery pays sixty thousand dollars for an oven that lasts six years. What does that year show, for profit and for cash? Tap the answer you think is right.",
      teaches: heading("Rules", "Equipment is charged over its life"),
    }),
    questionSlide({
      id: "fa4-five-million",
      heading: "Five million more",
      stem: "A company's cash rose by $5m. Operations −$2m, investing −$1m, financing +$8m. What happened?",
      options: [
        "It sold more, and its customers paid",
        "It sold equipment that it did not need",
        "It made a profit of $5m",
        "It borrowed, or sold shares, while its own business used up cash",
      ],
      answer: 3,
      why: "The plus is all in financing: cash from lenders or owners. The first group, running the business, used up $2m. More cash is not always good news.",
      say: "A company's cash rose by five million dollars. Operations took away two million, investing took away one million, and financing added eight million. What happened? Tap the answer you think is right.",
      teaches: heading("Rules", "Sort cash into three groups"),
    }),
    questionSlide({
      id: "fa4-toys",
      heading: "Toys in October",
      stem: "In October a toy shop buys and pays for twice its usual stock, ready for December. It sells no more than usual in October. How does October look?",
      options: [
        "Profit falls, and cash stays the same",
        "Profit stays the same, and cash falls",
        "Both fall by the cost of the toys",
        "Both stay the same until December",
      ],
      answer: 1,
      why: "The money has gone, so cash falls. But toys on the shelf are stock, not a cost. They reach the profit statement when they are sold.",
      say: "In October a toy shop buys and pays for twice its usual stock, ready for December. It sells no more than usual in October. How does October look? Tap the answer you think is right.",
      teaches: heading("Rules", "Watch the three quiet users of cash"),
    }),
    questionSlide({
      id: "fa4-warning",
      heading: "The early warning",
      stem: "Four companies each grew sales by 10% and made the same profit. Which finding would you ask about first?",
      options: [
        "Its stock grew by 9%",
        "It opened two new shops",
        "Its customers owe 55% more than last year",
        "Its cash from operations is above its profit",
      ],
      answer: 2,
      why: "Customers' debts should grow about as fast as sales. When they grow much faster, the profit is sitting in unpaid bills, and some may never be paid.",
      say: "Four companies each grew sales by ten percent, and made the same profit. Which finding would you ask about first? Tap the answer you think is right.",
      teaches: heading("Cases", "Same profit, two companies"),
    }),
  ],
};

export default deck;
