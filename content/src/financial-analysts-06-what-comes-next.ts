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
import { RULES } from "./financial-analysts/06-rules";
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
  NEXT,
  REGION_ERRORS,
  errorSummary,
  ordersForProfit,
  profitChange,
  withoutBias,
} from "./financial-analysts/forecast";
import {
  ACTUAL,
  CONSENSUS_NEXT_SALES,
  GUIDANCE,
  pct,
  quarter,
  usd,
  usdSay,
} from "./financial-analysts/harbour-roast";

/**
 * Session 6 of the financial analysts course: saying what comes next. Principle: a forecast is a
 * set of assumptions that people can argue about, made for a decision. Rules: budget, forecast and
 * target; drivers; which driver matters; three cases; signs; rolling; size and bias of errors.
 * Cases: ten fewer orders, Sam's next quarter, a request to find more profit, two regions with the
 * same size of error, and why most companies beat the consensus. The rules are in `06-rules.ts`,
 * the model in `forecast.ts`, and the sources in `sources.md`.
 */

const now = quarter(ACTUAL);
const fewer = profitChange(ACTUAL, { ordersPerDay: ACTUAL.ordersPerDay - 10 });
const lessSales = -10 * ACTUAL.cafes * 91 * ACTUAL.averageOrder;
const cases = {
  downside: quarter(NEXT.downside),
  base: quarter(NEXT.base),
  upside: quarter(NEXT.upside),
};
const north = errorSummary(REGION_ERRORS.north);
const south = errorSummary(REGION_ERRORS.south);
const southFixed = errorSummary(withoutBias(REGION_ERRORS.south));
/** Errors for a slide: "+3 −2 +1". */
const row = (errors: readonly number[]) =>
  errors
    .map((e) => `${e > 0 ? "+" : e < 0 ? "−" : ""}${String(Math.abs(e))}`)
    .join(" ");
const percent = (v: number) =>
  `${v < 0 ? "−" : v > 0 ? "+" : ""}${String(Math.abs(v))}%`;

/** What the chief executive told the board to expect of next quarter's operating profit. */
const PROMISE = 2_000_000;
const needed = ordersForProfit(NEXT.base, PROMISE);

const deck: DeckSource = {
  id: "financial-analysts-06-what-comes-next",
  version: 1,
  title: "Saying what comes next",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 6 of 10. A forecast is a set of assumptions that people can argue about. We forecast Harbour Roast's next quarter, the way Sam does it each month.",
      "Welcome to session six: saying what comes next. So far we have looked back, at accounts and at causes. Now we look forward. Both of our analysts spend much of their time on forecasts: Sam, inside Harbour Roast, for the managers who have to order beans and sign leases, and Alex, outside, for the investors who buy and sell the shares. We forecast the quarter to December, from the numbers we already know. First the principle, then ten rules, then five cases, two of them real. Five questions close the session.",
    ),

    principle(
      "A forecast is a set of assumptions",
      table(
        1,
        "Two forecasts of the same quarter.",
        ["", "What it says", "What you can argue with"],
        [
          [
            "A",
            `Sales ${usd(cases.base.sales)}`,
            "Nothing: take it or leave it",
          ],
          [
            "B",
            `${String(NEXT.base.cafes)} cafés × ${String(NEXT.base.ordersPerDay)} orders a day × 91 days × $${NEXT.base.averageOrder.toFixed(2)}`,
            "Each of the four numbers",
          ],
        ],
      ) +
        `<p>Both come to the same sales. Only B can be checked, improved, or ${hl("proved wrong early")}.</p>` +
        env(
          "note",
          "If nobody can see the assumptions, it is only a guess with decimals.",
        ),
      "Here is the principle. A forecast is a set of assumptions that people can argue about. Look at the two forecasts on the slide. Both say the same thing about next quarter's sales. Forecast A gives you a number, and you can take it or leave it. Forecast B gives you four numbers and multiplies them: cafés, orders a café a day, days, and the average order. Now the operations chief can say, four hundred and thirty orders is too many, we are losing the mornings. The property team can say, one of the new cafés will open late. Forecast B can be checked, improved, and proved wrong early, when there is still time to act. If nobody can see the assumptions, a forecast is only a guess with decimals.",
    ),
    principle(
      "Forecasts are for decisions",
      table(
        2,
        "What depends on Sam's forecast.",
        ["Decision", "What it needs"],
        [
          ["Beans to order for December", "Orders, within a few percent"],
          ["Staff rosters", "Orders by café and by hour"],
          ["Can we take on a loan?", "Profit in a bad quarter"],
          ["What we tell investors", "A range we are very likely to meet"],
        ],
      ) +
        `<p>Every forecast is wrong. The question is whether it is ${hl("good enough for the decision")}.</p>`,
      "A second principle. Every forecast is made for a decision, and every forecast will be wrong. The question is whether it is good enough for the decision it serves. The buyer who orders beans for December needs orders within a few percent. The café managers need orders by café and by hour, to plan the rosters. The finance chief, thinking about a loan, needs to know the profit in a bad quarter, not the average one. And what the company tells investors needs a range that it is very likely to meet, because missing it is expensive. So before Sam builds anything, Sam asks: who will use this, and for what? The answer says how much detail to give, and which way being wrong hurts more.",
    ),

    ...RULES,

    example(
      "Ten fewer orders a day",
      cols(
        figure(
          levelBars({
            rows: [
              { label: "Last quarter", value: now.operatingProfit / 1e6 },
              {
                label: "With ten fewer orders a café a day",
                value: (now.operatingProfit + fewer) / 1e6,
              },
            ],
            unit: "million dollars of operating profit",
            show: (v) => usd(v * 1e6),
          }),
          2,
          "Harbour Roast's operating profit, in one quarter.",
        ),
        `<p>Sales fall ${pct(lessSales / now.sales).slice(1)}. Profit falls ${pct(fewer / now.operatingProfit, 0).slice(1)}.</p>` +
          `<p>In the short run, rent and most staff cost the same with fewer customers. So the lost sales, less their beans, come off the profit.</p>` +
          `<p>This is called ${hl("operating leverage")}. It works upward too.</p>`,
      ),
      `Now the cases. Session five showed that a few orders a day can wipe out a beat. Here is the size of it, and its name. Ten fewer orders a café a day sounds like nothing: one fewer customer every hour or so. Across a hundred and eighteen cafés and thirteen weeks, sales fall by ${usdSay(-lessSales)}, about two percent. And operating profit falls from ${usdSay(now.operatingProfit)} to ${usdSay(now.operatingProfit + fewer)}. A third of it. Why so much? Because in the short run, the rent and most of the staff cost the same whether the customer comes or not. The beans and the milk leave with the customer. Almost everything else that the customer would have paid comes off the profit. This is called operating leverage, and it works upward too. Ten more orders a day would add the same amount. That is why Sam watches orders so closely.`,
    ),
    example(
      "Sam's next quarter, in three cases",
      table(
        9,
        "The quarter to December. Prices and costs as now.",
        ["Case", "Orders a day", "Sales", "Operating profit"],
        [
          [
            "Downside",
            String(NEXT.downside.ordersPerDay),
            usd(cases.downside.sales),
            usd(cases.downside.operatingProfit),
          ],
          [
            "Base",
            String(NEXT.base.ordersPerDay),
            usd(cases.base.sales),
            usd(cases.base.operatingProfit),
          ],
          [
            "Upside",
            String(NEXT.upside.ordersPerDay),
            usd(cases.upside.sales),
            usd(cases.upside.operatingProfit),
          ],
        ],
      ) +
        `<p>The company's guidance, ${usd(GUIDANCE.low)} to ${usd(GUIDANCE.high)}, has Sam's base at its top. Its middle is lower, to be safe.</p>` +
        `<p>The analysts' consensus before results day was ${usd(CONSENSUS_NEXT_SALES)}: close to the upside.</p>`,
      `Case two: Sam's forecast for the quarter to December. Three cases, and only orders change between them. In the base case, sales are ${usdSay(cases.base.sales)}, and operating profit ${usdSay(cases.base.operatingProfit)}. In the downside, sales fall by only five percent, and profit falls by almost two thirds, to ${usdSay(cases.downside.operatingProfit)}. Operating leverage again. Now two numbers from outside. The guidance that the company gave investors on results day has Sam's base case at its top, and its middle lower, to be safe. And the consensus, what the analysts expected before results day, was ${usdSay(CONSENSUS_NEXT_SALES)}. That is close to Sam's upside. Outside, nobody yet knew about the rival. So the guidance disappointed them, and it was the cautious version of what Sam expected.`,
    ),
    example(
      "“Can you find another $0.3m?”",
      table(
        10,
        "The chief executive told the board $2.0m.",
        ["", "Sam's base", "To reach $2.0m"],
        [
          ["Operating profit", usd(cases.base.operatingProfit), usd(PROMISE)],
          [
            "Orders a café a day",
            String(NEXT.base.ordersPerDay),
            `about ${needed.toFixed(0)}`,
          ],
          ["Orders since the rival opened", "Down", "Back up"],
        ],
      ) +
        `<p>Only five more orders a day. Sam keeps the forecast, and shows ${hl("what you would have to believe")}, and what could make it true: a morning offer, with its cost.</p>` +
        `<p>The $2.0m becomes a target, with a plan. The forecast stays ${usd(cases.base.operatingProfit)} until the offer is decided and costed.</p>`,
      `Case three is a day that every planning analyst has. The chief executive has told the board to expect two million dollars of operating profit next quarter. Sam's base case is ${usdSay(cases.base.operatingProfit)}. Can you find another three hundred thousand? It is very tempting, because the gap is small. Run the drivers backwards: two million needs about four hundred and thirty-five orders a café a day, only five more than now. But orders have been falling, not rising, and nothing anyone has decided would turn them round. So Sam does not change the forecast. Sam shows what you would have to believe, and then what could make it true: a morning offer, say, with its cost. If the company does it, the two million becomes a target with a plan behind it. The forecast stays where the facts put it, until the offer is decided and costed.`,
    ),
    example(
      "Two regions, the same size of error",
      table(
        11,
        "Each region's forecast of its sales, against what it sold. Made up.",
        ["Region", "Errors over eight quarters, %", "Size", "Bias"],
        [
          [
            "North",
            row(REGION_ERRORS.north),
            `${String(north.size)}%`,
            percent(north.bias),
          ],
          [
            "South",
            row(REGION_ERRORS.south),
            `${String(south.size)}%`,
            percent(south.bias),
          ],
        ],
      ) +
        `<p>Which is more useful? South. Add 2% to each forecast, and its errors shrink to ${percent(southFixed.size).slice(1)}. North's are random: nothing takes them out.</p>` +
        `<p>Then ask why South is low. Its bonus is paid for beating the forecast.</p>`,
      `Case four. Two regional managers forecast their region's sales every quarter. Look at their errors over two years. Both are off by two percent on average. The same size. Now look at the signs. North is sometimes high and sometimes low: bias nothing. South is low every single time: bias minus two. Which forecaster is more useful? Most people say North. But South's errors are predictable. Add two percent to each of South's forecasts, and the errors shrink to half a percent. North's errors are random, and nobody can take them out. So a steady bias can be corrected. Then ask why it is there. South's managers are paid a bonus for beating their forecast. Fix that, and the bias may go. Leave it, and it may grow.`,
    ),
    example(
      "A real one: why most companies “beat”",
      table(
        12,
        "The S&P 500: averages over ten years.",
        ["", "Average"],
        [
          ["Companies that report profit above the consensus", "77%"],
          ["Change in the consensus during the quarter", "−2.4%"],
        ],
      ) +
        `<p>With no bias, about half would beat. Two habits help explain it: analysts trim forecasts during the quarter, and companies guide cautiously, as Harbour Roast did.</p>` +
        `<p>So a beat is ${hl("not news by itself")}. Ask: by how much, and against what?</p>` +
        `<p class="small">Source: FactSet Earnings Insight, 9 October, 20 November and 18 December 2026.</p>`,
      "Last case, real, and from Alex's side. FactSet, a data company, counts the results of the S and P five hundred, five hundred large American companies, every quarter. Over ten years, on average, seventy-seven percent of them reported profit above the consensus. If forecasts had no bias, it would be about half, as often over as under. So by the time results arrive, the consensus is usually set low. Two habits help explain it. Analysts tend to trim their forecasts as the quarter goes on: over ten years, by about two and a half percent on average. In the second half of twenty twenty-six they rose instead, so this is a habit, not a law. And companies guide cautiously, as Harbour Roast did with Sam's base case. The lesson for anyone reading the news: a beat is not news by itself. Ask by how much, and against what. Investors do, which is why a company that only just beats can see its share price fall.",
    ),

    questionSlide({
      id: "fa6-three-numbers",
      heading: "Forty, forty-four, thirty-eight",
      stem: "In December the board approves sales of $40m for next year. The chief executive tells staff to aim for $44m. In June, finance expects $38m. Which is the forecast?",
      options: ["$40m", "$44m", "$38m", "None: a forecast must be a range"],
      answer: 2,
      why: "$40m is the budget, fixed for the year. $44m is the target. $38m is today's best estimate, so it is the forecast.",
      say: "In December the board approves sales of 40 million dollars for next year. The chief executive tells the staff to aim for 44 million. In June, finance expects 38 million. Which is the forecast? Tap the answer you think is right.",
      teaches: heading("Rules", "Budget, forecast, target: three numbers"),
    }),
    questionSlide({
      id: "fa6-check-first",
      heading: "The hotel's forecast",
      stem: "For a hotel, 1% on room prices moves profit 15%, 1% on rooms filled 10%, 1% on laundry 4%. Prices are fixed by contract for the year, and a large conference may move to another city. What do you check first?",
      options: [
        "Room prices, because they move profit most",
        "Rooms filled",
        "Laundry, because it is a cost",
        "None: each is only 1%",
      ],
      answer: 1,
      why: "Room prices are large but already fixed. Rooms filled are large and unsure: the conference may go. Check what is both large and unsure.",
      say: "For a hotel, one percent on room prices moves profit fifteen percent, one percent on rooms filled ten percent, and one percent on laundry four percent. Prices are fixed by contract for the year, and a large conference may move to another city. What do you check first? Tap the answer you think is right.",
      teaches: heading("Rules", "Check first what is large and unsure"),
    }),
    questionSlide({
      id: "fa6-gym",
      heading: "The gym",
      stem: "Almost all of a gym's costs are rent and staff, and its profit is about a tenth of its fees. Its members fall by 5%. What happens to its profit?",
      options: [
        "It falls by about 5%",
        "It stays the same, because costs fall too",
        "It falls by much more than 5%",
        "It rises, because the gym is less crowded",
      ],
      answer: 2,
      why: "Rent and staff cost the same with fewer members, so the lost fees come straight off the profit. A thin profit can lose far more than 5%.",
      say: "Almost all of a gym's costs are rent and staff, and its profit is about a tenth of its fees. Its members fall by five percent. What happens to its profit? Tap the answer you think is right.",
      teaches: heading("Cases", "Ten fewer orders a day"),
    }),
    questionSlide({
      id: "fa6-too-low",
      heading: "Always too low",
      stem: "For eight quarters, a manager's sales forecasts were too low every time, by 1% to 3%. What is the most useful conclusion?",
      options: [
        "They are biased: correct them for now, and find out why",
        "The errors are small, so nothing at all needs doing",
        "The manager has been unlucky in every one of them",
        "Use last year plus 5% instead of the manager's forecasts",
      ],
      answer: 0,
      why: "Being wrong the same way every time is bias, not luck. A steady bias can be corrected, and it has a cause, such as a bonus for beating the forecast.",
      say: "For eight quarters, a manager's sales forecasts were too low every time, by one to three percent. What is the most useful conclusion? Tap the answer you think is right.",
      teaches: heading("Cases", "Two regions, the same size of error"),
    }),
    questionSlide({
      id: "fa6-beat",
      heading: "A beat, and a fall",
      stem: "A company reports profit 1% above the consensus. Its share price falls. Which is the likeliest reason?",
      options: [
        "Beats are common, so a 1% beat was already expected",
        "The consensus is set by the company itself, so it means little",
        "Investors look only at sales, and never at profit",
        "A beat of 1% is too small for anyone to notice",
      ],
      answer: 0,
      why: "About three in four large companies beat each quarter, so a small beat is no surprise. What was expected, and what the company said about the future, move the price.",
      say: "A company reports profit one percent above the consensus. Its share price falls. Which is the likeliest reason? Tap the answer you think is right.",
      teaches: heading("Cases", "A real one: why most companies “beat”"),
    }),
  ],
};

export default deck;
