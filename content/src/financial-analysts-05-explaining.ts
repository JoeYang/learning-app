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
import { RULES } from "./financial-analysts/05-rules";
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
  ACTUAL,
  CAFES_BY_RIVAL,
  PLAN,
  pct,
  usd,
  usdSay,
} from "./financial-analysts/harbour-roast";
import {
  actual,
  against,
  amountUsed,
  bridgeChart,
  lostNearRivals,
  money,
  percent,
  plan,
  pricePaid,
  profitGain,
  profitParts,
  salesParts,
  worth,
} from "./financial-analysts/the-quarter";

/**
 * Session 5 of the financial analysts course: explaining what happened. Principle: a number needs
 * a cause, and a total can hide it. Rules: name the comparison, split by driver, change one thing
 * at a time, price or mix, follow it to profit, price paid or amount used, will it last, test the
 * claim, chase the big parts, write it so someone can act. Cases: the Harbour Roast quarter from
 * both desks, and a real one from Starbucks. The rules are in
 * `05-rules.ts`, Harbour Roast's figures in `the-quarter.ts`, and the rest in `sources.md`.
 */

const deck: DeckSource = {
  id: "financial-analysts-05-explaining",
  version: 1,
  title: "Explaining what happened",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 5 of 10. One quarter at Harbour Roast, a made-up café chain, and the work of explaining it: compare, split, test the cause, and write it down so that someone can act.",
      "Welcome to session five: explaining what happened. Every analyst is handed a number and asked why. We follow one quarter at Harbour Roast, a made-up chain of cafés, the thirteen weeks to the end of September. Sam works inside the company, in planning and analysis. Alex is outside, at a broker, and writes research for investors. First the principle, then ten rules, then six cases, one of them real. Five questions close the session.",
    ),

    principle(
      "A number needs a cause",
      `<p>Harbour Roast sold ${usd(actual.sales)} of coffee and food last quarter. Nobody can do anything with that sentence.</p>` +
        `<p>An explanation answers three questions:</p>` +
        steps([
          "What moved?",
          "Why did it move?",
          "Will it happen again next quarter?",
        ]) +
        env(
          "note",
          "The job is to turn a number into a cause that someone can act on.",
        ),
      `Harbour Roast sold ${usdSay(actual.sales)} of coffee and food last quarter. Is that good? Nobody can say, and nobody can do anything with it. A number on its own is the start of the work, not the end. An explanation answers three questions. What moved, compared with what we expected? Why did it move? And will it happen again next quarter? The third question is the one people forget, and it is the one that matters most, because decisions are about the future. So here is the job in one line: turn a number into a cause that someone can act on.`,
    ),
    principle(
      "The total hides the story",
      cols(
        figure(
          bridgeChart(salesParts, "Sales against plan"),
          1,
          "What moved sales, against the plan.",
        ),
        `<p>Against the plan, sales are ${against(plan.sales)}. It looks like a small miss.</p>` +
          `<p>Underneath, two big things happened. The average café lost orders, and higher prices won almost all of the money back.</p>` +
          `<p>${hl("A small total can hide two large causes")} that cancel out.</p>`,
      ),
      `Here is why a total is not enough. Sales came in a little under two percent below the plan: a miss of ${usdSay(Math.abs(actual.sales - plan.sales))}. It looks small, and a busy manager would move on. Now split it. Two cafés opened late, which cost ${usdSay(Math.abs(worth(salesParts, "cafes")))}. Each café served fewer orders, which cost ${usdSay(Math.abs(worth(salesParts, "orders")))}. And prices went up, which brought in ${usdSay(worth(salesParts, "price"))}. So the late cafés are nearly all of the miss that you can see. Behind it, two larger causes cancel out. Customers bought less often, and the price rise covered it up. The total was never wrong. It just was not the story.`,
    ),
    principle(
      "Both desks need the cause",
      table(
        1,
        "The same quarter, for two readers.",
        ["", "Sam, inside", "Alex, outside"],
        [
          ["Asks", "What do we fix?", "What is next year worth?"],
          ["Sees", "Every café, every day", "A few public totals"],
          [
            "If the cause is wrong",
            "The company fixes the wrong thing",
            "The value is wrong for years",
          ],
        ],
      ) +
        `<p>A lasting fall in orders lowers every year that follows. A late opening costs one quarter.</p>`,
      "Both of our analysts need the cause, for different reasons. Sam sits inside the company, and can see every café on every day. Sam's reader is the finance chief, who asks: what do we fix? If Sam names the wrong cause, the company spends money on the wrong thing. Alex sits outside, at a broker, and sees only a few public totals. Alex's readers are fund managers, who ask what the shares are worth. If orders have fallen for good, every future year is smaller. If a café just opened a quarter late, almost nothing has changed. The same miss, and two very different values. That is why the cause comes before the conclusion.",
    ),

    ...RULES,

    example(
      "The quarter, down to profit",
      cols(
        figure(
          bridgeChart(profitParts, "Profit against plan"),
          2,
          "What moved operating profit.",
        ),
        `<p>Operating profit: the plan was ${usd(plan.operatingProfit)}, and the result is ${usd(actual.operatingProfit)}. That is ${pct(actual.operatingProfit / plan.operatingProfit - 1, 0)}.</p>` +
          `<p>Without the price rise, profit would have missed badly.</p>` +
          `<p>The higher price stays. But if each café loses four more orders a day, the beat is gone.</p>`,
      ),
      `Now the cases. First, Sam takes the whole quarter down to operating profit: what is left after ingredients, cafés and head office, before interest and tax. The plan was ${usdSay(plan.operatingProfit)}, and the result is ${usdSay(actual.operatingProfit)}. That is fourteen percent better than plan, and people are pleased. Look at the bars. The late openings hardly matter to profit, ${usdSay(Math.abs(worth(profitParts, "cafes")))}, because a café that is not open pays no rent or staff. Lost orders cost ${usdSay(Math.abs(worth(profitParts, "orders")))}. Ingredients cost ${usdSay(Math.abs(worth(profitParts, "ingredients")))} more than they should. And the price rise paid for all of it, with a little left over. Without it, this would be a very bad quarter. The higher price will still be there next quarter. But if each café loses just four more orders a day, the whole beat is gone. A beat that rests on one cause is a warning, not a victory.`,
    ),
    example(
      "Where did the orders go?",
      cols(
        figure(
          levelBars({
            rows: [
              {
                label: `${String(CAFES_BY_RIVAL.far.cafes)} cafés with no new rival`,
                value: CAFES_BY_RIVAL.far.ordersPerDay,
              },
              {
                label: `${String(CAFES_BY_RIVAL.near.cafes)} cafés near a new rival`,
                value: CAFES_BY_RIVAL.near.ordersPerDay,
              },
            ],
            mark: { label: "plan 450", value: PLAN.ordersPerDay },
            unit: "orders a day",
          }),
          3,
          "Orders per café per day.",
        ),
        `<p><b>The claim:</b> “It was the price rise.”</p>` +
          `<p><b>The test:</b> every café raised its prices. Away from rivals, orders fell only 1%. Near one, they fell 14%.</p>` +
          `<p>So the price rise alone explains little. The rival is the better cause, and it will still be there next quarter.</p>`,
      ),
      `Case two. The operations chief says: it was the price rise. It is a fair claim, so Sam tests it. If the price rise did it, orders should fall everywhere, because every café raised its prices. Sam splits the cafés into two groups. Both were at four hundred and fifty orders a day before. Eighty-eight have no new rival nearby, and their orders fell to four hundred and forty-five, about one percent. Thirty have a rival that opened close by this year, and there orders fell to three hundred and eighty-six, about fourteen percent. So the price rise on its own explains very little. The rival is the better cause, though higher prices may well make it easier to walk across the street. About ${String(percent(lostNearRivals))} percent of the profit lost with the orders was lost at those thirty cafés. And rivals do not leave after one quarter.`,
    ),
    example(
      "Blaming the coffee price",
      `<p>Ingredients took ${usd(Math.abs(worth(profitParts, "ingredients")))} more than planned for the orders served. “Coffee prices,” says the kitchen. “Nothing we can do.”</p>` +
        table(
          11,
          "The overrun, split into price and amount.",
          ["", "Plan", "Actual", "Effect on profit"],
          [
            [
              "Price paid, per kg",
              money(PLAN.pricePerKilo),
              money(ACTUAL.pricePerKilo),
              usd(-pricePaid, { sign: true }),
            ],
            [
              "Amount used, per order",
              "0.39 kg",
              "0.40 kg",
              usd(-amountUsed, { sign: true }),
            ],
          ],
        ) +
        `<p>The price paid <b>fell</b>, coffee's too. The cafés used more for each order: bigger portions, or more thrown away. That can be fixed.</p>`,
      `Case three. Ingredients cost ${usdSay(Math.abs(worth(profitParts, "ingredients")))} more than they should have, for the orders that were served. The kitchen team says: coffee prices, nothing we can do. It sounds right, because everyone has read about coffee prices. Sam splits the cost. The price paid went down, and coffee's did too: on average, from five dollars a kilo to four ninety-five. That saved ${usdSay(Math.abs(pricePaid))}. But each order used more: four hundred grams, not three hundred and ninety. That cost ${usdSay(amountUsed)}. Ten grams an order sounds like nothing, until you multiply it by 4.6 million orders. So the story has turned around. It is not the market. It is bigger portions, or milk poured away, and someone in the company can fix it next week.`,
    ),
    example(
      "Alex works it out from outside",
      cols(
        figure(
          levelBars({
            rows: [
              { label: "Menu prices (public)", value: 104.6 },
              { label: "Sales per café (public)", value: 100 },
              { label: "Orders per café (worked out)", value: 95.6 },
            ],
            mark: { label: "last year = 100", value: 100 },
            unit: "",
          }),
          4,
          "Harbour Roast, against last year.",
        ),
        steps([
          "Sales ÷ cafés: $266,000 each. Last year: $266,000. Flat.",
          "Prices rose 4.6%, so flat sales mean fewer orders.",
          "100 ÷ 104.6 = 0.956. Orders fell about 4.4%.",
        ]) +
          `<p><b>Alex asks on the results call:</b> “Sales per café are flat on a 4.6% price rise. Where are you losing orders?”</p>`,
      ),
      "Case four. Alex cannot see a single café. The company's announcement talks about sales growth of seven percent. But Alex has three public facts: the sales, the number of cafés, and a menu price rise of four point six percent. First, divide. Sales per café come to about two hundred and sixty-six thousand dollars, and a year ago they were the same. Flat. But prices went up. If the price rose and the money did not, people must be ordering less. A hundred divided by a hundred and four point six is nought point nine five six, so orders per café fell by about four point four percent. That assumes people buy the same kinds of things, and that the eight new cafés are as busy as the old ones. Alex will check both. Then the call with the company, and one question. Where are you losing orders?",
    ),
    example(
      "A real one: Starbucks, 2024",
      cols(
        figure(
          levelBars({
            rows: [
              { label: "Average ticket", value: 104 },
              { label: "Sales, same cafés", value: 94 },
              { label: "Transactions", value: 90 },
            ],
            mark: { label: "year before = 100", value: 100 },
            unit: "",
          }),
          5,
          "Starbucks in the US, 13 weeks to 29 September 2024.",
        ),
        `<p>Comparable sales “declined 6%, driven by a 10% decline in comparable transactions, partially offset by a 4% increase in average ticket”.</p>` +
          `<p><b>Check it:</b> 0.90 × 1.04 = 0.936, about 6% down.</p>` +
          `<p>Fewer visits, partly hidden by more money per visit.</p>` +
          `<p class="small">Source: company results, filed with the SEC, 30 October 2024.</p>`,
      ),
      "Case five is real. In October twenty twenty-four, Starbucks reported the thirteen weeks to the end of September. For the cafés it runs itself in the United States, comparable sales, which leave out those open for less than thirteen months, declined six percent. The company gave the split itself: a ten percent decline in transactions, partially offset by a four percent increase in average ticket. A transaction is an order, and the ticket is the average order. Check the sum: nought point nine, times one point zero four, is about nought point nine four. Six percent down. You already know how to read this. The larger cause is people coming less often. And notice what that sentence does not settle: how much of the rise in the ticket was price, and how much was mix. You would have to look further, and ask.",
    ),
    example(
      "What Sam sends",
      env(
        "example",
        `<p><b>Operating profit was ${usd(actual.operatingProfit)}, ${usd(profitGain)} over plan. Higher prices earned it, while orders fell.</b></p>` +
          `<p>The price rise added ${usd(worth(salesParts, "price"))}. It hid ${usd(Math.abs(worth(profitParts, "orders")))} of lost orders, most of it at ${String(CAFES_BY_RIVAL.near.cafes)} cafés near new rivals. That loss will go on.</p>` +
          `<p>Cafés used more ingredients than planned, which cost ${usd(amountUsed)}. Operations can fix it.</p>` +
          `<p><b>To decide by 31 October:</b> how we respond at those ${String(CAFES_BY_RIVAL.near.cafes)} cafés.</p>`,
        { title: "To the finance chief", label: "Note" },
      ) +
        `<p>The answer, the causes with their sizes, what lasts, what to decide.</p>`,
      `Last case: what Sam sends. It is short, and everything in this session is in it. The first line is the answer, and it tells the reader how to feel about the number. Profit beat the plan. Higher prices earned it, while orders fell. Then the causes, each with its size. The price rise added ${usdSay(worth(salesParts, "price"))}, and it hid ${usdSay(Math.abs(worth(profitParts, "orders")))} of lost orders, most of it near new rivals. Then whether it lasts: that will go on. The extra ingredients cost ${usdSay(amountUsed)}, and Sam says who can fix it. Then one decision, with a date. Notice what is missing. The late openings are not there, because they hardly touched profit. Leaving something out is part of the work.`,
    ),

    questionSlide({
      id: "fa5-kiosk",
      heading: "A kiosk's day",
      stem: "A kiosk planned 200 orders at $5. It served 180 at $6. Change orders first, then price. What was each one worth?",
      options: [
        "Orders −$120, price +$200",
        "Orders −$100, price +$180",
        "Orders −$100, price +$200",
        "Orders −$20, price +$100",
      ],
      answer: 1,
      why: "Orders first, at the planned price: 20 fewer × $5 = −$100. Then the price, on the orders that were served: 180 × $1 = +$180. The plan was $1,000 and the result $1,080, so the parts add up.",
      say: "A kiosk planned two hundred orders at five dollars. It served a hundred and eighty at six dollars. Change the orders first, then the price. What was each one worth? Tap the answer you think is right.",
      teaches: heading("Rules", "Change one driver at a time"),
    }),
    questionSlide({
      id: "fa5-cinema",
      heading: "At the cinema",
      stem: "A cinema's average sale per visitor rose from $14 to $15. No price on its list changed. What happened?",
      options: [
        "More visitors came than before",
        "The cinema raised its prices by about 7%",
        "Visitors chose more, or dearer, things",
        "Its costs fell",
      ],
      answer: 2,
      why: "An average can move with no price change: that is mix, what people chose. More visitors would raise total sales, not the average for each one.",
      say: "A cinema's average sale per visitor rose from fourteen dollars to fifteen. No price on its list changed. What happened? Tap the answer you think is right.",
      teaches: heading("Rules", "Price or mix?"),
    }),
    questionSlide({
      id: "fa5-repair",
      heading: "The late repair",
      stem: "A company's year ends in December. A repair planned for September is done in October instead, at the same cost. September is $80,000 under plan. What should the forecast for the full year say?",
      options: [
        "No change: the cost comes in October",
        "A saving of $80,000",
        "A saving of $320,000, as it repeats each quarter",
        "An extra cost of $80,000",
      ],
      answer: 0,
      why: "This is timing. The cost moved from one month to the next, so September looks cheap and October looks dear. Over the year nothing has changed.",
      say: "A company's year ends in December. A repair planned for September is done in October instead, at the same cost. September's costs are eighty thousand dollars under plan. What should the forecast for the full year say? Tap the answer you think is right.",
      teaches: heading("Rules", "Will it last?"),
    }),
    questionSlide({
      id: "fa5-roadworks",
      heading: "Blame the roadworks",
      stem: "A manager says roadworks cut orders at the shops on one street. Which finding would count against that claim?",
      options: [
        "Orders on the street fell in the week the works began",
        "Orders came back when the works ended",
        "The shops closest to the works lost the most",
        "Orders fell as much on streets with no works",
      ],
      answer: 3,
      why: "If the roadworks were the cause, streets without them should hold up. The same fall everywhere points to another cause. The other three are what the claim predicts.",
      say: "A manager says that roadworks cut orders at the shops on one street. Which finding would count against that claim? Tap the answer you think is right.",
      teaches: heading("Rules", "A cause is a claim, so test it"),
    }),
    questionSlide({
      id: "fa5-outside",
      heading: "From the outside",
      stem: "A chain's sales per café grew 1%. Its menu prices rose 6%, and people buy the same things. What happened to orders per café?",
      options: [
        "They rose about 1%",
        "They fell about 5%",
        "They rose about 7%",
        "Nobody outside the company can tell",
      ],
      answer: 1,
      why: "Sales per café are orders × price. 1.01 ÷ 1.06 = 0.953, so orders fell by about 5%. Two public numbers were enough.",
      say: "A chain's sales per café grew one percent. Its menu prices rose six percent, and people buy the same things. What happened to the orders per café? Tap the answer you think is right.",
      teaches: heading("Cases", "Alex works it out from outside"),
    }),
  ],
};

export default deck;
