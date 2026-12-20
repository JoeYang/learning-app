import { cols, env, hl, steps, table } from "@joes-learning-app/kits";
import { rule } from "./common";
import {
  CONSENSUS_SALES,
  JUNE_FORECAST_SALES,
  ACTUAL,
  MIX,
  PLAN,
  ingredientsPerOrder,
  usd,
  usdSay,
} from "./harbour-roast";
import {
  actual,
  against,
  lastYear,
  money,
  perOrder,
  percent,
  plan,
  profitGain,
  profitParts,
  salesParts,
  worth,
} from "./the-quarter";

/** The ten rules of session 5, explaining what happened: from the comparison to the note. */
export const RULES = [
  rule(
    "Name what you compare with",
    `<p>The same ${usd(actual.sales)} gets four verdicts.</p>` +
      table(
        2,
        "One quarter's sales, against four yardsticks.",
        ["Compared with", "Expected", "Verdict"],
        [
          ["The plan, set last year", usd(plan.sales), against(plan.sales)],
          [
            "The company's forecast in June",
            usd(JUNE_FORECAST_SALES),
            against(JUNE_FORECAST_SALES),
          ],
          [
            "The same quarter last year",
            usd(lastYear.sales),
            against(lastYear.sales),
          ],
          [
            "The consensus: outside analysts, on average",
            usd(CONSENSUS_SALES),
            against(CONSENSUS_SALES),
          ],
        ],
      ) +
      `<p>${hl("Never write “up” or “down” alone.")} Say against what.</p>`,
    `Rule one: name what you compare with. The same sales figure gets four verdicts here. Against the plan, set last year, it is a miss of nearly two percent. Against the forecast that the company made in June, when it knew more, it is a small beat. Against the same quarter last year it is up seven percent, and all of that is eight more cafés. And against the consensus, which is the average of what outside analysts expected, it is a small miss. None of these is wrong. Sam mostly uses the plan and the forecast. Alex never sees the plan, and uses last year, the consensus, and any forecast that the company makes public. So never write up, or down, on its own. Always say against what.`,
  ),
  rule(
    "Split it by its drivers",
    `<p>${hl("Drivers")} are the few things that, multiplied together, make the number.</p>` +
      `<p class="center"><b>Sales = cafés × orders per café per day × days × average order</b></p>` +
      table(
        3,
        "The drivers of the quarter. It has 91 days in both.",
        ["Driver", "Plan", "Actual"],
        [
          ["Cafés open", String(PLAN.cafes), String(ACTUAL.cafes)],
          [
            "Orders per café per day",
            String(PLAN.ordersPerDay),
            String(ACTUAL.ordersPerDay),
          ],
          [
            "Average order",
            money(PLAN.averageOrder),
            money(ACTUAL.averageOrder),
          ],
        ],
      ) +
      `<p>A good driver is something a person can change.</p>`,
    "Rule two: split the number by its drivers. Drivers are the few things that, multiplied together, make the number. For a café chain, sales are the number of cafés, times the orders each one serves in a day, times the days, times the average order. The plan had a hundred and twenty cafés, each serving four hundred and fifty orders a day, at six dollars fifty. What happened was a hundred and eighteen cafés, four hundred and thirty orders, and six dollars eighty. Already you can see the story. Choose drivers that a person can change. Someone opens cafés. Someone sets prices. Nobody manages sales as such. For a software company, the drivers might be customers, and the price each one pays.",
  ),
  rule(
    "Change one driver at a time",
    `<p>Walk from the plan to what happened. Change one driver at each step, and leave it changed.</p>` +
      table(
        4,
        "The walk from planned sales to actual sales.",
        ["Step", "Sales now", "Worth"],
        [
          ["The plan", usd(plan.sales), ""],
          [
            "120 cafés become 118",
            usd(plan.sales + worth(salesParts, "cafes")),
            usd(worth(salesParts, "cafes"), { sign: true }),
          ],
          [
            "450 orders become 430",
            usd(actual.sales - worth(salesParts, "price")),
            usd(worth(salesParts, "orders"), { sign: true }),
          ],
          [
            "$6.50 becomes $6.80",
            usd(actual.sales),
            usd(worth(salesParts, "price"), { sign: true }),
          ],
        ],
      ) +
      `<p>Analysts call this a ${hl("bridge")}. The usual order is volume (how many) first, then price.</p>`,
    `Rule three: change one driver at a time. Start from the plan, ${usdSay(plan.sales)}. Put in the real number of cafés, and leave everything else as planned. Sales drop by ${usdSay(Math.abs(worth(salesParts, "cafes")))}, so that is what the late openings cost. Now put in the real orders: another ${usdSay(Math.abs(worth(salesParts, "orders")))} gone. Last, the real prices, which add ${usdSay(worth(salesParts, "price"))}, and you arrive exactly at the actual figure. Analysts call this a bridge, because it walks you from one number to another with nothing left over. The order of the steps changes the parts a little, since fewer orders also means fewer orders at the new price. The usual order is volume first, which means how many, then price. Pick one order and keep to it, so that this quarter can be compared with the next.`,
  ),
  rule(
    "Price or mix?",
    `<p>The average order rose 30 cents. Two different stories give the same average.</p>` +
      table(
        5,
        "Two ways from $6.50 to $6.80.",
        ["", "Plan", "Dearer menu", "More meals"],
        [
          [
            "Drink only",
            money(MIX.plan.drink),
            money(MIX.dearer.drink),
            money(MIX.moreMeals.drink),
          ],
          [
            "Drink and food",
            money(MIX.plan.meal),
            money(MIX.dearer.meal),
            money(MIX.moreMeals.meal),
          ],
          [
            "Orders with food",
            `${String(percent(MIX.plan.mealShare))}%`,
            `${String(percent(MIX.dearer.mealShare))}%`,
            `${String(percent(MIX.moreMeals.mealShare))}%`,
          ],
          [
            "Average order",
            money(PLAN.averageOrder),
            money(ACTUAL.averageOrder),
            money(ACTUAL.averageOrder),
          ],
        ],
      ) +
      `<p>${hl("Mix")} is what people chose. An average can move with no price change at all.</p>`,
    "Rule four: ask whether it is price, or mix. The average order rose by thirty cents. One story is that the menu got dearer: every item costs nearly five percent more, and people buy the same things. The other story is that no price changed, but more people added food, thirty in a hundred instead of twenty-five. Both stories give exactly the same average. Mix is what people chose out of what you sell. It matters, because a price rise may drive customers away, while a better mix means they like what you offer. How does Sam know which one it was? By looking at the menu prices, not at the average. This quarter, it was the menu: prices went up in July.",
  ),
  rule(
    "Follow it down to profit",
    cols(
      table(
        6,
        "What one order is worth.",
        ["", "Plan"],
        [
          ["The customer pays", money(PLAN.averageOrder)],
          ["Ingredients", money(ingredientsPerOrder(PLAN))],
          ["Left for rent, staff and profit", money(perOrder)],
        ],
      ),
      `<p>A sales dollar is not a profit dollar.</p>` +
        `<p><b>A lost order</b> costs ${money(perOrder)}, not ${money(PLAN.averageOrder)}: its ingredients were never used.</p>` +
        `<p><b>A price rise</b> is nearly all profit: the coffee costs the same.</p>` +
        `<p><b>Rent and staff</b> hardly move with a few orders more or less.</p>`,
    ),
    `Rule five: follow the cause down to profit. A dollar of sales is not a dollar of profit, and the causes behave differently on the way down. A customer pays six dollars fifty, and the ingredients cost one dollar ninety-five. So a lost order takes away four dollars fifty-five, not the full price, because its ingredients were never used. A price rise is different. The coffee costs the same to make, so nearly every cent of the rise lands in profit. And rent and staff hardly move when a café serves a few orders more or less. That is why a quarter can miss on sales and still beat on profit, as this one did. Always carry the bridge one step further than sales.`,
  ),
  rule(
    "Price paid, or amount used",
    `<p>Costs split the same way as sales: <b>cost = amount used × price paid</b>.</p>` +
      `<p>Suppose a bakery planned 100 kg of butter at $8, and used 110 kg at $9.</p>` +
      table(
        7,
        "The extra $190, split in two.",
        ["Cause", "Sum", "Worth", "Who can act"],
        [
          ["Amount used", "10 kg × $8", "$80", "The bakers"],
          ["Price paid", "110 kg × $1", "$110", "The buyer"],
        ],
      ) +
      `<p>The split tells you whose door to knock on.</p>`,
    "Rule six: costs split the same way as sales. A cost is the amount used, times the price paid. Suppose a bakery planned a hundred kilos of butter at eight dollars, and used a hundred and ten kilos at nine. It planned to spend eight hundred dollars, and it spent nine hundred and ninety. Change one thing at a time. The ten extra kilos, at the planned price, are worth eighty dollars. The extra dollar a kilo, on all hundred and ten, is worth a hundred and ten. Why bother? Because two different people can act. The bakers decide how much butter goes in and how much is thrown away. The buyer agrees the price. The split tells you whose door to knock on.",
  ),
  rule(
    "Will it last?",
    table(
      8,
      "Three kinds of cause.",
      ["Kind", "Next quarter", "At Harbour Roast"],
      [
        ["One-off", "Gone", "A burst pipe closes a café for a week"],
        [
          "Timing",
          "Reverses, or catches up",
          "A repair moves from September to October",
        ],
        ["Lasting", "Still there", "A rival opens across the street"],
      ],
    ) +
      `<p>A price rise lasts, but it ${hl("helps growth only once")}. A year later it is in both numbers.</p>`,
    "Rule seven: ask whether it will last. There are three kinds of cause. A one-off happens once and is gone, like a burst pipe that closes a café for a week. Timing moves something from one period to another. A repair planned for September is done in October, so September looks cheap and October looks dear, and over a year that ends in December, nothing has changed. A lasting cause is still there next quarter, like a rival that opens across the street. People often call bad news a one-off and good news lasting, so be strict with both. Price rises need care. The higher price stays, but it helps growth only once. A year later the higher price is in both numbers, and growth has to come from somewhere else.",
  ),
  rule(
    "A cause is a claim, so test it",
    `<p>Ask: if this were the cause, what else would be true?</p>` +
      table(
        9,
        "Three claims about the lost orders.",
        ["Claim", "Then you would see"],
        [
          ["The price rise did it", "Orders fall in every café"],
          ["A new rival did it", "Orders fall near the rival"],
          ["The weather did it", "Orders fall in the wet weeks only"],
        ],
      ) +
      `<p>Then go and look. A claim that fits every possible result explains nothing.</p>`,
    "Rule eight: a cause is a claim, so test it. The numbers tell you that orders fell. They do not tell you why. Someone in the meeting will have a reason ready, and it will sound sensible. So ask: if this were the cause, what else would be true? If the price rise drove people away, orders should fall in every café, because every café raised its prices. If a new rival took them, orders should fall near the rival, and hold up elsewhere. If it was the weather, they should fall in the wet weeks and come back in the dry ones. Then go and look. An engineer would call this debugging: you make a prediction that could fail. A claim that fits every possible result explains nothing.",
  ),
  rule(
    "Chase the big parts, not the small total",
    `<p>You can't explain everything, so agree on a line.</p>` +
      env(
        "example",
        "Harbour Roast explains every cause worth more than $0.10m of profit, for better or worse, whatever the total says.",
      ) +
      `<p>The line is on the ${hl("parts")}. This quarter's profit is ${usd(profitGain)} <b>better</b> than plan, so nobody asks. Inside it are ${usd(Math.abs(worth(profitParts, "orders")))} of lost orders.</p>` +
      `<p>Causes under the line go together as “other”.</p>`,
    `Rule nine: chase the big parts, not the small total. There are always more differences than hours in the day, so a finance team agrees on a line, and explains what is over it. At Harbour Roast the line is a hundred thousand dollars of profit, for better or for worse. The important word is parts. This quarter, profit is ${usdSay(profitGain)} better than plan. That is good news, and good news does not get many questions. But inside it are ${usdSay(Math.abs(worth(profitParts, "orders")))} of lost orders. If you only look at the total, big causes that cancel out will pass without a word, and that is the dangerous kind of quarter. Put the line on the parts, and you catch them. Everything under the line goes together as other. If other keeps growing, look inside it.`,
  ),
  rule(
    "Write it so someone can act",
    table(
      10,
      "One quarter, written twice.",
      ["Says what moved", "Says what it means"],
      [
        [
          "“Sales were below plan due to lower volumes, partly offset by pricing.”",
          "“Prices hid a 4% fall in orders, mostly near new rivals. It will go on. Decide this month how we respond.”",
        ],
      ],
    ) +
      `<p>The order to write in:</p>` +
      steps([
        "The answer",
        "The cause, with its size",
        "Whether it lasts",
        "What the reader must decide",
      ]),
    "Rule ten: write it so that someone can act. Here is a sentence you will find in many monthly reports. Sales were below plan due to lower volumes, partly offset by pricing. Every word is true, and it says nothing. It repeats the table in words. The second version names the cause and its size, says that it will go on, and asks for a decision. Write in this order. First the answer, in one line, because some readers stop there. Then the cause, with its size. Then whether it will last. And last, what the reader has to decide, and by when. If nobody has to decide anything, say that too. It is useful to know that a number needs no action.",
  ),
];
