import { cols, env, figure, hl, steps, table } from "@joes-learning-app/kits";
import { levelBars } from "./charts";
import { rule } from "./common";
import { NEXT, onePercentWorse, type Lever } from "./forecast";
import { ACTUAL, ORDERS_BY_TIME, quarter, usd, usdSay } from "./harbour-roast";

const now = quarter(ACTUAL);
const next = quarter(NEXT.base);
const worse = onePercentWorse(ACTUAL);
/** What 1% the wrong way takes from profit, in whole percent: 20. */
const share = (lever: Lever) =>
  Math.round((-worse[lever] / now.operatingProfit) * 100);
const plusFive = now.sales * 1.05;

/** The ten rules of session 6, saying what comes next: three numbers, drivers, cases, errors. */
export const RULES = [
  rule(
    "Budget, forecast, target: three numbers",
    table(
      3,
      "Three numbers that people mix up.",
      ["", "Budget", "Forecast", "Target"],
      [
        [
          "What it is",
          "The plan the board approved",
          "Today's best estimate",
          "What we aim for",
        ],
        ["Changes", "Once a year", "When the facts do", "When leaders choose"],
        ["Used for", "Judging the year", "Deciding now", "Stretching people"],
      ],
    ) +
      `<p>Keep them apart. A forecast pushed up to meet the target is ${hl("no longer a forecast")}.</p>`,
    "Rule one: budget, forecast and target are three different numbers, and people mix them up all the time. The budget is the plan that the board approved before the year began. It stays fixed, so that the year can be judged against it. The forecast is today's best estimate of what will happen. It changes whenever the facts change. The target is what the leaders want people to aim for, and it is often set above the budget, to stretch them. All three are useful. The trouble starts when one is dressed up as another. If the forecast comes in below the target, and someone asks Sam to find a little more, the number that results is not a forecast any more. It is a hope, and the decisions made from it will be wrong.",
  ),
  rule(
    "Build it from drivers",
    table(
      4,
      "Sales of the quarter to December, from four drivers.",
      ["Driver", "Next quarter", "Where it comes from"],
      [
        [
          "Cafés",
          String(NEXT.base.cafes),
          "118 now, and 4 that open on 1 October",
        ],
        [
          "Orders a café a day",
          String(NEXT.base.ordersPerDay),
          "The last quarter",
        ],
        ["Days", "91", "13 weeks"],
        [
          "Average order",
          `$${NEXT.base.averageOrder.toFixed(2)}`,
          "Today's prices",
        ],
        ["<b>Sales</b>", `<b>${usd(next.sales)}</b>`, "The four, multiplied"],
      ],
    ) +
      `<p>Not this quarter plus 5%, ${usd(plusFive)}. That would hide that each café takes fewer orders than a year ago.</p>`,
    `Rule two: build the forecast from drivers. A driver is a number that the business can see and argue about. For Harbour Roast, sales are cafés, times orders a café a day, times days, times the average order. Next quarter there are a hundred and twenty-two cafés, because four new ones open on the first of October. Each café took four hundred and thirty orders a day last quarter. The prices stay where they are. That assumes the new cafés are as busy as the rest from the first day, which is generous: new cafés often start slower. It is one more assumption to argue about. Multiply them, and sales come to ${usdSay(next.sales)}. The quick way is this quarter plus five percent, which gives ${usdSay(plusFive)}. It looks reasonable, and it hides everything. More cafés are opening, and each café is taking fewer orders. Only the drivers show both, and only the drivers tell the café managers what to watch.`,
  ),
  rule(
    "Find the driver that moves profit most",
    cols(
      figure(
        levelBars({
          rows: [
            { label: "Average order 1% lower", value: share("price") },
            { label: "Orders 1% fewer", value: share("orders") },
            { label: "Beans 1% dearer", value: share("ingredients") },
            { label: "Cafés 1% fewer", value: share("cafes") },
          ],
          unit: "percent of the profit lost",
          show: (v) => `−${String(v)}%`,
        }),
        1,
        "What 1% the wrong way does to last quarter's operating profit.",
      ),
      `<p>Profit is thin: about 5 cents in each dollar of sales.</p>` +
        `<p>So a small move at the top is a ${hl("large one at the bottom")}.</p>`,
    ),
    `Rule three: find the driver that moves profit the most. Move each one by one percent in the wrong direction, and watch the profit. One percent off the average order takes ${String(share("price"))} percent of the profit, because the whole cut falls to the bottom line, and no cost goes down with it. One percent fewer orders takes ${String(share("orders"))} percent. The sales go, but at least the beans for those orders are not used. Beans one percent dearer take ${String(share("ingredients"))} percent, and one percent fewer cafés only ${String(share("cafes"))}, because a café earns only a little more than it costs. Why are the numbers so large? Because profit is thin. Out of each dollar of sales, about five cents is left. A small move at the top is a large one at the bottom.`,
  ),
  rule(
    "Check first what is large and unsure",
    table(
      5,
      "How large each driver is, and how sure Sam can be.",
      ["Driver", "1% the wrong way", "How sure?"],
      [
        [
          "Average order",
          `−${String(share("price"))}% of profit`,
          "Fairly sure: we set prices; the mix can move",
        ],
        ["Orders", `−${String(share("orders"))}%`, "Unsure: a new rival"],
        [
          "Beans",
          `−${String(share("ingredients"))}%`,
          "Fairly sure: bought ahead",
        ],
        ["Cafés", `−${String(share("cafes"))}%`, "Sure: already built"],
      ],
    ) +
      `<p>The largest is not the one to check first. ${hl("Orders")} are.</p>`,
    "Rule four: check first what is both large and unsure. A large driver that you already know is not a risk. Harbour Roast sets its own menu prices, so the average order will not drift far unless people start buying different things. The cafés are built. The beans for the next few months were bought ahead, at a known price. Orders are different. They move profit a lot, and nobody knows them: a rival has just opened near thirty cafés, and nobody knows whether it will open near more. So Sam spends the day on orders, not on prices. This is the habit that separates a forecast from a spreadsheet. Every number in the model gets the same treatment from a spreadsheet. An analyst spends their hours where being wrong would cost the most.",
  ),
  rule(
    "Start from now, not from the plan",
    `<p>Three places to start:</p>` +
      steps([
        `<b>The latest weeks.</b> Orders are 430 a café a day, not the plan's 450. Mornings are ${String(ORDERS_BY_TIME.morning.actual)}, not ${String(ORDERS_BY_TIME.morning.plan)}.`,
        "<b>The same weeks last year,</b> if the business has seasons. A toy shop's December is not its March.",
        "<b>What is already decided.</b> Four cafés open in October. Prices stay as they are.",
      ]) +
      env(
        "note",
        "A plan made a year ago is a guess made with less information. Use it to judge the year, not to forecast it.",
      ),
    `Rule five: start from now, not from the plan. The plan said four hundred and fifty orders a café a day. The cafés have been taking four hundred and thirty, and in the mornings, a hundred and seventy-two instead of two hundred. A forecast that starts from the plan has thrown away a year of news. So start from three places. The latest weeks, because they are the best guide to the next ones. The same weeks last year, when the business has seasons. A toy shop sells much of its year in the weeks before Christmas, so its December cannot be forecast from its March. Harbour Roast's quarters are much alike, so this matters less here. And what is already decided: four cafés open in October, and the prices are not changing.`,
  ),
  rule(
    "Three cases, each with a story",
    table(
      6,
      "Harbour Roast's next quarter: what each case believes.",
      ["Case", "The story", "Orders a café a day"],
      [
        [
          "Downside",
          "The rival spreads, and mornings keep falling",
          String(NEXT.downside.ordersPerDay),
        ],
        ["Base", "Nothing changes", String(NEXT.base.ordersPerDay)],
        [
          "Upside",
          "The morning customers come back",
          String(NEXT.upside.ordersPerDay),
        ],
      ],
    ) +
      `<p>Not the base plus or minus 10%. Each case is a ${hl("story")} that someone can check, and it changes the driver that is unsure.</p>`,
    "Rule six: give three cases, and give each one a story. One number hides how unsure you are, so analysts give a base case, a downside and an upside. The lazy way is to take the base and add or subtract ten percent. That tells the reader nothing, because nobody can say whether ten is right. Instead, ask what could actually happen. Downside: the rival opens near more of our cafés, and the mornings keep falling, so orders fall to four hundred and ten. Base: nothing changes, four hundred and thirty. Upside: the morning customers come back, and orders return to the plan's four hundred and fifty. Each story changes the driver that is unsure, and leaves the sure ones alone. And each one can be checked, because each one tells you what to look for.",
  ),
  rule(
    "Say what would move you",
    `<p>Write it down before the quarter starts:</p>` +
      steps([
        "Mornings under 160 orders a café a day for three weeks: move to the downside.",
        "The rival announces more sites near ours: move to the downside.",
        "Mornings back above 185 for a month: move to the upside.",
      ]) +
      `<p>The tills report every day. The quarter's results come in January. Watch the ${hl("early signs")}.</p>`,
    "Rule seven: say in advance what would move you from one case to another. Sam writes it down before the quarter starts. If morning orders stay under a hundred and sixty a café a day for three weeks, the downside is happening. If the rival announces more sites near ours, the same. If the mornings come back above a hundred and eighty-five for a month, move toward the upside. Why write it down first? Because once the numbers start arriving, everyone finds a reason why this week does not count. A rule set in advance is harder to argue away. It also uses the fact that the tills report every day, while the quarter's results arrive in January. The early signs give the business two months to act, instead of none.",
  ),
  rule(
    "The forecast rolls; the budget stays",
    `<p>Each month Sam forecasts again, often for the next 12 to 18 months. The budget is not changed, so the year can still be judged against it.</p>` +
      `<p>Speed matters. In a 2025 survey, 29% of finance teams needed more than ten days to make a forecast.</p>` +
      env(
        "note",
        "When the forecast moves, say which driver moved it. A forecast that jumps with no reason loses trust. One that never moves is not a forecast.",
      ) +
      `<p class="small">Source: FP&amp;A Trends Survey 2025.</p>`,
    "Rule eight: the forecast rolls, and the budget stays. Every month, Sam forecasts again, and often not just to the end of the year, but for the next twelve to eighteen months. That way the company always sees a year or more ahead, even in November. The budget is left alone, so that the year can still be judged against what was promised. Speed matters, because a forecast that takes a fortnight to make is already out of date. In a survey of finance teams in twenty twenty-five, almost three in ten needed more than ten days. And each time the forecast moves, say which driver moved it, and why. People stop trusting a forecast that jumps for no reason. A forecast that never moves at all is not a forecast. It is the budget, copied.",
  ),
  rule(
    "Judge errors by size and by direction",
    table(
      7,
      "Two ways to sum up a forecaster's errors.",
      ["Measure", "How", "It tells you"],
      [
        ["Size", "Average error, ignoring the sign", "How far off, usually"],
        ["Bias", "Average error, keeping the sign", "Which way, usually"],
      ],
    ) +
      `<p>Errors of +3% and −3%: size 3%, bias 0. Errors of −3% and −3%: size 3%, bias −3%.</p>` +
      `<p>${hl("Bias")} is being wrong in the same direction, most of the time.</p>`,
    `Rule nine: judge a forecaster's errors by their size, and by their direction. The size is the average error when you ignore the sign. It tells you how far off the forecasts usually are. The bias is the average error when you keep the sign. It tells you which way they usually miss. Take a forecaster who was three percent too high, then three percent too low. The size is three, and the bias is nothing. Now take one who was three percent too low, twice. The size is the same, three. The bias is minus three. Bias means being wrong in the same direction, most of the time. It matters because it is not bad luck. Bad luck goes both ways. Bias has a cause, and a cause can be found.`,
  ),
  rule(
    "Bias has a cause: fix the cause",
    table(
      8,
      "Who pulls a forecast, and which way.",
      ["Who", "Pulls it", "Because"],
      [
        ["Sales managers", "Down", "Beating a low number earns the bonus"],
        ["Project owners", "Up", "They want the money"],
        ["Leaders", "Toward the target", "Below it looks like giving up"],
      ],
    ) +
      `<p>Fixes: keep the forecast apart from the target and the bonus. Keep each forecaster's record, and show it.</p>`,
    `Rule ten: bias has a cause, so fix the cause. Ask who made the number, and what they gain from it. A sales manager whose bonus is paid for beating the forecast has every reason to forecast low. People call it sandbagging. A manager who wants money for a project has every reason to forecast high. And a leader who has announced a target does not want to see a forecast below it, because that looks like giving up. None of this needs anyone to lie. Small hopes and fears are enough. The fixes are dull and they work. Keep the forecast apart from the target, and from anyone's bonus. Keep a record of each forecaster's errors, and show it to them. People forecast more honestly when they know someone is counting.`,
  ),
];
