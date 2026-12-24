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
  PERFORMANCE,
  performanceCalmar,
  performanceInformationRatio,
  performanceSharpe,
  performanceYearsNeeded,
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
import { performanceChart } from "./buy-side-desk/figures";

/**
 * Session 10 of the buy-side desk course: performance, and whether it was skill. Principle:
 * return for each unit of risk, and a test of luck. Rules: the measures, the levels, how long a
 * record must be, and four ways the numbers flatter. Cases: two simulated years of one book, and
 * the practice desk. The table's numbers are the guide's, the new questions' numbers are
 * computed by `buy-side-desk/book.ts`, and every fact is in `buy-side-desk/sources.md`.
 */

/** A row whose first cell has a note in small print under its name, to fit a phone. */
const noted = (name: string, note: string, what: string) => [
  `${name}<br><span class="small">${note}</span>`,
  what,
];

const P = PERFORMANCE;
const sharpe = P.sharpe.toFixed(2);
const confidence = P.confidence.toFixed(2);
const yearReturn = `${P.yearReturn.toFixed(1)}%`;
const drawdown = `−${String(-P.maxDrawdown)}%`;

// The two new questions: the numbers are ours, and the book computes them.
const [RICH, RICH_FALL, SAFE, SAFE_FALL] = [9, -12, 6, -4];
const rich = performanceCalmar(RICH, RICH_FALL);
const safe = performanceCalmar(SAFE, SAFE_FALL);
const [FUND, BENCHMARK, TRACKING] = [8, 6, 5];
const ratio = performanceInformationRatio(FUND, BENCHMARK, TRACKING);

const deck: DeckSource = {
  id: "buy-side-desk-10-performance",
  version: 1,
  title: "Performance: was it skill?",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session ten of fifteen. Was it any good? Return for each unit of risk, how many years it takes to tell skill from luck, and two simulated years that look good and prove little.",
      "Welcome to session ten of fifteen: performance, or was it skill? We start on a new question for the course: was it any good, and what could it lose? First the principle, then the measures and their traps. Then two simulated years of one book, and a note for a practice desk. Five questions close the session.",
    ),

    principle(
      "Return for risk, then luck",
      `<p>Judge a result by what it earned ${hl("for the risk taken")}.</p>` +
        `<p>Then ask, honestly: is the record ${hl("long enough")} to show skill, not luck?</p>` +
        `<p>Most of the time it is too short.</p>`,
      "Here is the principle. Judge a result by what it earned for the risk taken. Then ask, honestly, whether the record is long enough to show skill and not luck. Most of the time it is too short.",
    ),

    rule(
      "Return per unit of risk",
      table(
        1,
        "Volatility: standard deviation of daily returns × √252, for a year.",
        ["Ratio", "Return and risk"],
        [
          noted("Sharpe", "hedged books", "Above cash ÷ volatility"),
          noted("Sortino", "like Sharpe", "Only downside moves count"),
          noted(
            "Information",
            "benchmarked managers",
            "Above benchmark ÷ tracking error",
          ),
        ],
      ) +
        `<p class="small">Tracking error: the volatility of that difference.</p>`,
      "Start with volatility. It is the standard deviation of daily returns, times the square root of two hundred and fifty-two, to state it per year. The Sharpe ratio is return above cash, divided by volatility. It is the common currency for hedged books. The Sortino ratio is the same, but it counts only downside moves as risk. The information ratio is for benchmarked managers. It is return above a benchmark, divided by tracking error, which is the volatility of that difference.",
    ),
    rule(
      "The fall that is felt",
      `<p><b>Maximum drawdown:</b> the largest fall from a peak. It is what investors feel.</p>` +
        `<p><b>Calmar ratio:</b> annual return ÷ maximum drawdown.</p>`,
      "Two more measures look at falls. The maximum drawdown is the largest fall from a peak. It is what investors feel. The Calmar ratio is the annual return, divided by that maximum drawdown.",
    ),
    rule(
      "Levels for comparison",
      `<p>Five-year Sharpe ratios of the big multi-manager funds:</p>` +
        steps(["Bottom quarter: 0.52", "Top quarter: 1.54"]) +
        `<p class="small">From Goldman Sachs Prime Services, printed by Goldman Sachs Asset Management in 2024.</p>` +
        `<p>Benchmarked manager, top quarter: information ratio about ${hl("0.5")}.</p>` +
        `<p class="small">Widely quoted; checked only at a secondary source.</p>`,
      "What is a good number? Take the big multi-manager hedge funds, over five years. Their Sharpe ratio ran from nought point five two at the bottom quarter, to one point five four at the top quarter. The figures are from Goldman Sachs Prime Services, printed by Goldman Sachs Asset Management in twenty twenty-four. For a benchmarked manager, a top quarter information ratio is about nought point five. That one is widely quoted, and was checked only at a secondary source.",
    ),
    rule(
      "How long until we know?",
      `<p>Confidence is roughly Sharpe × √years. The usual bar is ${hl("2")}.</p>` +
        `<p>Years needed ≈ (2 ÷ Sharpe)²</p>` +
        table(
          2,
          "Years to reach the bar.",
          ["Sharpe", "Years"],
          [
            ["0.5", "16"],
            ["1", "4"],
            ["2", "1"],
          ],
        ) +
        `<p>Firms cannot wait, so they judge the <b>process</b>: sizing, limits, cost control, behaviour in a drawdown.</p>`,
      "When can we be sure? As a rough score of confidence in a record, multiply the Sharpe ratio by the square root of its years. People usually ask for two. So the years needed are about two divided by the Sharpe ratio, all squared. A Sharpe ratio of nought point five needs sixteen years. A Sharpe of one needs four. A Sharpe of two needs one. This is why firms cannot wait for the track record. They judge the process instead: sizing, limits, cost control, and behaviour in a drawdown.",
    ),
    rule(
      "Four ways numbers flatter",
      table(
        3,
        "Each flatters a record.",
        ["Trap", "What happens"],
        [
          noted(
            "Smoothed returns",
            "Andrew Lo, 2002",
            "Sharpe overstated, by up to 65% in one example",
          ),
          noted("Fat tails", "a rare big loss", "Looks excellent until then"),
          noted(
            "Many tries",
            "Harvey and Liu, 2015",
            "One example, 200 tests: a backtest Sharpe of 0.75 (20 years) falls to about 0.32",
          ),
          ["Short samples", "Two good years prove little"],
        ],
      ),
      "The numbers flatter in four ways. Smoothed returns: when one month tends to carry into the next, the usual way of stating a year overstates the Sharpe ratio, by as much as sixty-five percent in one example, from Andrew Lo in two thousand and two. Fat tails: volatility assumes ordinary days, so a strategy that collects small gains and sometimes loses a lot looks excellent until the day it does not. Many tries: try two hundred ideas, and luck alone will make one of them shine. In one published example, by Harvey and Liu in twenty fifteen, a backtested Sharpe of nought point seven five over twenty years fell to about nought point three two after allowing for two hundred tests. The Deflated Sharpe Ratio of Bailey and Lopez de Prado makes the same correction. And short samples: two good years prove little.",
    ),

    example(
      "Two simulated years",
      `<p>A computer made ${String(P.days)} days of returns. ${hl("No real fund.")}</p>` +
        `<p>The book truly has a Sharpe near ${String(P.trueSharpe)} and ${String(P.trueVolatility)}% volatility.</p>` +
        table(
          4,
          "What the two years show.",
          ["Measure", "Value"],
          [
            ["Total return above cash", `${String(P.totalReturn)}%`],
            ["Return a year", yearReturn],
            ["Volatility", `${String(P.volatility)}%`],
            ["Sharpe ratio", sharpe],
            ["Sortino ratio", P.sortino.toFixed(2)],
          ],
        ),
      "Now the case. A computer made five hundred and four days of returns, two years, for a book that truly has a Sharpe ratio near nought point nine and six percent volatility. Nothing here is a real fund. Over the two years, the total return above cash was ten point two percent, which is five percent a year. Volatility came out at six point one percent. The Sharpe ratio is nought point eight two, and the Sortino ratio one point two.",
    ),
    example(
      "Falls and single days",
      table(
        5,
        "The same simulated book.",
        ["Measure", "Value"],
        [
          ["Maximum drawdown", drawdown],
          ["Calmar ratio", String(P.calmar)],
          ["Days that made money", `${String(P.upDays)}%`],
          ["Average up ÷ down day", String(P.upToDown)],
          [
            "Best, worst day",
            `+${String(P.bestDay)}%, −${String(-P.worstDay)}%`,
          ],
        ],
      ) +
        `<p>Confidence, Sharpe × √years: ${hl(confidence)}.</p>` +
        `<p class="small">Found when this course was built: the ratios use unrounded numbers, so ${yearReturn.slice(0, -1)} ÷ ${String(-P.maxDrawdown)} does not give exactly ${String(P.calmar)}.</p>`,
      "The rest of the table. The maximum drawdown was six point one percent, and the Calmar ratio nought point eight one. Fifty-two point four percent of days made money. The average up day was one point nought five times the average down day. The best day gained one point two four percent, and the worst lost one point three four. Last, the confidence score, Sharpe times the square root of the years, is one point one six. One note, found when this course was built. The ratios use unrounded numbers, so five point nought divided by six point one does not give exactly nought point eight one.",
    ),
    example(
      "Value and drawdown",
      figure(
        performanceChart(),
        1,
        `The simulated book. A fall of ${String(-P.maxDrawdown)}% over 28 trading days, then 277 more to get to a new high.`,
      ),
      "Here are the two years as a picture, with the value above and the drawdown below. The book climbs to a peak. Then it falls six point one percent in twenty-eight trading days, to the trough. It needs two hundred and seventy-seven more trading days to make a new high. The dashed line marks a fall of five percent, where the mandate halves the capital. The fall goes through it.",
    ),
    example(
      "Three lessons",
      steps([
        "The book was truly good, yet only about half its days made money",
        "It crossed the 5% line of session 3, where the capital is cut in half, close to the low",
        `After two years the score is ${confidence}, well short of 2`,
      ]) + `<p>From outside, luck ${hl("cannot yet be ruled out")}.</p>`,
      "Three lessons. First, the book was truly good, yet only about half its days made money. Second, it still crossed the five percent line from session three. There the mandate cuts the capital in half, and that would have happened close to the low. Third, after two years the confidence score is one point one six, well short of two. From outside, nobody could yet rule out luck.",
    ),
    example(
      "On your practice desk",
      `<p>Each time a month closes, write a ${hl("one-page report")}:</p>` +
        steps([
          "Exactly the table of the case",
          "The chart of value and drawdown",
          "File each page",
        ]) +
        `<p>The numbers start to mean something when you read the same layout month after month.</p>`,
      "On a practice desk, write one page each time a month closes: the table from the case, nothing else, and the chart. File each page. The numbers start to mean something when you read the same layout month after month.",
    ),

    questionSlide({
      id: "bsd10-sharpe",
      heading: "What is the ratio?",
      stem: "A book's return above cash is 6% a year and its volatility is 8%. What is its Sharpe ratio?",
      options: [String(performanceSharpe(6, 8)), "1.33", "0.48", "−2"],
      answer: 0,
      why: "Sharpe is return above cash divided by volatility: 6 ÷ 8 = 0.75.",
      teaches: heading("Rules", "Return per unit of risk"),
    }),
    questionSlide({
      id: "bsd10-years",
      heading: "How many years?",
      stem: "A book runs at a Sharpe ratio of 0.8. How long a record lifts its confidence score to 2?",
      options: [
        "2.5 years",
        "1.6 years",
        `${String(Number(performanceYearsNeeded(0.8).toFixed(2)))} years`,
        "3.1 years",
      ],
      answer: 2,
      why: "Years ≈ (2 ÷ 0.8)², which is 2.5 squared: 6.25 years.",
      teaches: heading("Rules", "How long until we know?"),
    }),
    questionSlide({
      id: "bsd10-many-tries",
      heading: "The best of fifty",
      stem: "You tried 50 versions of a rule, and the one you kept backtests at a Sharpe ratio of 1.5. How should you read that?",
      options: [
        "About 1.5: the other versions were thrown away",
        "The true figure is well below 1.5",
        "About 1.5 ÷ 50: share it across the versions",
        "At least 1.5: the search found the real edge",
      ],
      answer: 1,
      why: "Picking the winner of many tries flatters it. The more you tried, the more to take off.",
      teaches: heading("Rules", "Four ways numbers flatter"),
    }),
    questionSlide({
      id: "bsd10-calmar",
      heading: "Which fell better?",
      stem: `A made-up case. Book A returns ${String(RICH)}% a year with a maximum drawdown of ${String(-RICH_FALL)}%. Book B returns ${String(SAFE)}% with ${String(-SAFE_FALL)}%. By the Calmar ratio, which is better?`,
      options: [
        "A, because it returns more",
        "A: 1.33 against 0.67",
        "Neither: both had a drawdown",
        `B: ${String(safe)} against ${String(rich)}`,
      ],
      answer: 3,
      why: `Calmar is annual return divided by maximum drawdown. A: ${String(RICH)} ÷ ${String(-RICH_FALL)} = ${String(rich)}. B: ${String(SAFE)} ÷ ${String(-SAFE_FALL)} = ${String(safe)}.`,
      teaches: heading("Rules", "The fall that is felt"),
    }),
    questionSlide({
      id: "bsd10-information",
      heading: "Against the benchmark",
      stem: `A made-up case. A benchmarked manager returns ${String(FUND)}% in a year and the benchmark ${String(BENCHMARK)}%. Tracking error is ${String(TRACKING)}%. What is the information ratio?`,
      options: ["1.6", String(Number(ratio.toFixed(2))), "1.2", "2.5"],
      answer: 1,
      why: `Return above the benchmark is ${String(FUND - BENCHMARK)}%. Divided by the tracking error of ${String(TRACKING)}%, that is ${String(Number(ratio.toFixed(2)))}.`,
      teaches: heading("Rules", "Return per unit of risk"),
    }),
  ],
};

export default deck;
