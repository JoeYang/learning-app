import {
  env,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { alphaPercent, investorKeeps, type Fees } from "./buy-side-desk/book";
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
 * Session 1 of the buy-side desk course: who the buy-side is and how it is paid.
 * Principle: the buy-side invests and carries the profit and loss. Rules: six kinds of firm, beta
 * and alpha, and how fees shape behaviour. Cases: what the investor keeps under two fee designs,
 * and the desk this course simulates. Worked numbers are computed by `buy-side-desk/book.ts`, and
 * every fact is in `buy-side-desk/sources.md`.
 */

const one = (n: number) => n.toFixed(1);

const HEDGE: Fees = { gross: 12, assetCharge: 2, profitShare: 0.2 };
const POD: Fees = { gross: 15, assetCharge: 6.5, profitShare: 0.2 };
const hedgeKept = one(investorKeeps(HEDGE));
const podKept = one(investorKeeps(POD));
const podPart = String(Math.round((investorKeeps(POD) / POD.gross) * 100));

// The two new questions: the numbers are ours, and the book computes them.
const NEW_POD: Fees = { gross: 16, assetCharge: 7, profitShare: 0.2 };
const newKept = one(investorKeeps(NEW_POD));
const [FUND, BETA, MARKET] = [10, 1.5, 8];
const explained = String(BETA * MARKET);
const newAlpha = alphaPercent(FUND, BETA, MARKET);

/** A row of the firms: the job sits under the name, to fit a phone. */
const firm = (name: string, job: string, judged: string) => [
  `${name}<br><span class="small">${job}</span>`,
  judged,
];

const deck: DeckSource = {
  id: "buy-side-desk-01-the-buy-side",
  version: 1,
  title: "The buy-side: who it is, how it is paid",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session one of fifteen. The buy-side invests money and carries the profit and loss: six kinds of firm, beta and alpha, and how fees shape behaviour.",
      "Welcome to session one of fifteen: who the buy side is, and how it is paid. This course follows a buy side desk, and every position in it is pretend. First the principle, then the rules, then what an investor keeps after two kinds of fee. Five questions close the session. This is education, not advice.",
    ),

    principle(
      "Who carries the profit and loss",
      `<p>A <b>buy-side</b> firm puts money to work. Gains and losses land on ${hl("its own books")}.</p>` +
        `<p>The <b>sell-side</b> is its supplier: it trades for them, lends to them and writes research.</p>` +
        `<p>The test for an active desk: ${hl("can it beat its costs, and prove it was not chance?")}</p>`,
      "Here is the principle. A buy side firm puts money to work, and the gains and losses are its problem. The sell side is its supplier. It does the trades, lends what is needed and writes research. This course takes the view of the one who pays for all that. An active desk has one test to pass. Can it beat its costs, and prove that it was not just chance? The rest of the course is about the tools that answer it.",
    ),

    rule(
      "Six kinds of firm",
      table(
        1,
        "The first three. Each one's job in small print.",
        ["Kind", "Judged on"],
        [
          firm(
            "Asset owners",
            "Super, pensions, insurers",
            "Long returns, against a goal and peers",
          ),
          firm(
            "Index managers",
            "Copy a benchmark at low cost",
            "Small tracking error, low cost",
          ),
          firm(
            "Active long-only",
            "Try to beat a benchmark",
            "Extra return for the extra risk",
          ),
        ],
      ),
      "The buy side has six kinds of firm. Two things set them apart: the owner of the money, and the yardstick. First, asset owners, such as super funds, pensions and insurers. Their bills come due later, so they look at years of return, beside a goal and beside similar funds. Second, index managers. Their job is to copy a benchmark at low cost. The less they stray from it, the better, and that gap is called tracking error. Third, active long only managers. They try to do better than a benchmark, and the extra return has to justify the extra risk.",
    ),
    rule(
      "Funds that trade harder",
      table(
        2,
        "The other three. Each one's job in small print.",
        ["Kind", "Judged on"],
        [
          firm(
            "Hedge funds",
            "Aim to earn whether markets rise or fall",
            "Reward per unit of risk, and the deepest loss",
          ),
          firm(
            "Pod shops",
            "Multi-manager platforms: small teams under one risk system",
            "Those two tests, on each book, daily",
          ),
          firm(
            "Proprietary firms, market makers",
            "Use their own capital",
            "What they earn on the capital and risk they tie up",
          ),
        ],
      ),
      "Now the other three. Hedge funds aim to earn whether markets rise or fall. People look at the reward for each unit of risk, and at the deepest loss. A pod shop is a platform with many managers. Each small team has its own book, one risk system watches them all, and each book is tested every day. Last, proprietary firms and market makers use their own capital. They ask what it earns, for the money and the risk tied up.",
    ),
    rule(
      "Beta and alpha",
      env(
        "definition",
        `<b>Beta</b>: what plain market exposure pays. It costs little.`,
      ) +
        env(
          "definition",
          `<b>Alpha</b>: the part of a return that the market does not explain. Rare, and dear.`,
        ) +
        `<p>A fund's beta says how much of the market it carries. Roughly, ${hl("beta × the market's return")} is what the market explains.</p>` +
        `<p>Alpha is the rest.</p>`,
      "Two words run through the whole course. Beta is what plain market exposure pays, and it costs little to get. Alpha is the part of a return that the market does not explain. It is rare, and people pay a lot for it. A fund also has a beta of its own, which says how much of the market it carries. Roughly, take that beta, times the return of the market. That is the part the market explains. Alpha is the rest.",
    ),
    rule(
      "Beating the market is hard",
      `<p>From 1900 to 2024, shares worldwide beat inflation by <b>5.2%</b> a year. Simply holding them earned it.</p>` +
        `<p class="small">UBS Global Investment Returns Yearbook 2025.</p>` +
        `<p>Over 15 years, the S&amp;P/ASX 200 finished ahead of ${hl("85%")} of Australia's general share funds.</p>` +
        `<p class="small">S&amp;P's SPIVA scorecard for mid-2025, as reported by Money Management. There is a newer scorecard that was not read.</p>`,
      "Plain market return was good. From nineteen hundred to twenty twenty four, shares worldwide beat inflation by five point two per cent a year. That is from the U B S yearbook of twenty twenty five. Simply holding them earned it. Doing better is the hard part. Over fifteen years, the main Australian index, the S and P, A S X two hundred, finished ahead of eighty five per cent of the country's general share funds. That is S and P's scorecard for the middle of twenty twenty five, as reported by Money Management. There is a newer scorecard that was not read.",
    ),
    rule(
      "Fees shape behaviour",
      `<p><b>Long-only</b>: paid on the size of the fund. So it chases growth and stays near its benchmark.</p>` +
        `<p><b>Hedge fund</b>: a fee on assets and a cut of gains, usually only above the ${hl("high-water mark")}, the fund's best value so far.</p>` +
        `<p>So a big fall stops the cut until the fund is back at its peak. The manager may gamble to get there, or shut and begin again.</p>`,
      "The way a manager is paid changes what the manager does. A long only manager is paid on the size of the fund. So the aim is to gather money, and to stay near the benchmark. A hedge fund takes a fee on assets, and also a cut of the gains. Usually the cut comes only when the fund passes its best value so far. That value is the high water mark. So after a big fall, there is no cut until the fund is back at its peak. A manager in that hole may gamble to climb out, or shut the fund and begin again. Investors look out for both.",
    ),
    rule(
      "The pod shop's bargain",
      `<p>A pod shop sends its <b>running costs</b> on to investors. Each manager gets a slice of what their own book makes.</p>` +
        `<p>Books are ${hl("checked every day")}, and a losing manager is soon gone.</p>` +
        `<p>Why pay so much? Investors care what reaches them <b>after charges</b>, and how smooth it is. Gentle swings and shallow losses count, while the net figure stays good.</p>`,
      "A pod shop strikes a different bargain. It sends its running costs on to the investors, and each manager gets a slice of what their own book makes. So the books are checked every day, and a manager who loses is soon gone. Why would investors pay so much? They care about what reaches them after all charges, and how smooth it is. Gentle swings and shallow losses are worth paying for, while the net figure stays good.",
    ),

    example(
      "2 and 20",
      `<p>A made-up hedge fund makes <b>${String(HEDGE.gross)}%</b> before fees. It charges “2 and 20”: ${String(HEDGE.assetCharge)}% of assets, then 20% of the profit that remains.</p>` +
        steps([
          `Take the fee on assets: ${String(HEDGE.gross)} − ${String(HEDGE.assetCharge)} = ${String(HEDGE.gross - HEDGE.assetCharge)}`,
          `Keep the rest of the profit: ${String(HEDGE.gross - HEDGE.assetCharge)} × 0.8 = <b>${hedgeKept}%</b>`,
        ]),
      "Now what the investor keeps. Take a made up hedge fund that makes twelve per cent before fees, and charges two and twenty. That is two per cent of assets, and then twenty per cent of the profit that remains. First take off the two, which leaves ten. The fund takes a fifth of that. The investor keeps four fifths of ten, which is eight per cent.",
    ),
    example(
      "A pod shop's pass-through",
      `<p>A made-up pod shop makes <b>${String(POD.gross)}%</b> before costs. It passes through costs of ${String(POD.assetCharge)}% of assets, then takes 20% of what is left.</p>` +
        steps([
          `Take the costs: ${String(POD.gross)} − ${String(POD.assetCharge)} = ${String(POD.gross - POD.assetCharge)}`,
          `Keep the rest of the profit: ${String(POD.gross - POD.assetCharge)} × 0.8 = <b>${podKept}%</b>`,
          `That is ${podPart}% of what the fund earned`,
        ]),
      "Now a made up pod shop. It makes fifteen per cent before costs, which is more than the hedge fund. It passes through costs of six and a half per cent of assets, which leaves eight and a half. Then it takes twenty per cent of that. The investor keeps six point eight per cent. That is forty five per cent of what the fund earned. A better year before fees, and less for the investor.",
    ),
    example(
      "Close to real ones",
      `<p>The made-up pod shop is not far from reality.</p>` +
        `<p>Blackstone looked at about 100 funds. Passed-through costs averaged near <b>6.5%</b> of assets.</p>` +
        `<p class="small">As reported by Bloomberg, 2025.</p>` +
        `<p>Goldman Sachs Asset Management reported that platforms' investors got <b>54%</b> of returns in 2021, and <b>41%</b> in 2023.</p>`,
      "The made up pod shop is not far from reality. Blackstone looked at about a hundred funds, and found that passed through costs averaged near six and a half per cent of assets, as reported by Bloomberg in twenty twenty five. Goldman Sachs Asset Management also reported a slide in what platform investors got to keep. It was fifty four per cent of returns in twenty twenty one, and forty one per cent in twenty twenty three.",
    ),
    example(
      "On your practice desk",
      `<p>First pick the sort of desk you will pretend to run. ${hl("That choice decides how you are scored.")}</p>` +
        `<p>Here it is <b>a single pod</b>: few positions, market risk hedged, marked on reward for risk and its deepest loss.</p>` +
        `<p>No scorecard is tougher, so none teaches more.</p>`,
      "On a practice desk, first pick the sort of desk you will pretend to run, because that choice decides how you are scored. In this course it is a single pod. It holds a small book with the market risk hedged away, and it is marked on reward for risk and on its deepest loss. No scorecard is tougher than that one, so none teaches more.",
    ),

    questionSlide({
      id: "bsd1-up-nine",
      heading: "Alpha or not?",
      stem: "Over one year a fund gains 9% and its market gains 12%. Is there any alpha here?",
      options: [
        "No: it trailed the market, so alpha is below zero",
        "Yes: any gain above zero is the manager's skill",
        "Not on these facts: you also need the fund's beta",
        "Yes: a lower return than the market means less risk",
      ],
      answer: 2,
      why: "Alpha is what is left after the market's part, about beta × 12%. With a beta of 0.5, the market explains only about 6%, so 9% did add alpha.",
      teaches: heading("Rules", "Beta and alpha"),
    }),
    questionSlide({
      id: "bsd1-high-water",
      heading: "After a big loss",
      stem: "A hedge fund has just lost heavily. What does its high-water mark do to the manager's choices?",
      options: [
        "The management fee stops, so the manager must cut costs",
        "Past performance fees must be repaid, so trading stops",
        "Each new gain pays a fee at once, so less risk is needed",
        "No performance fee until the old peak, so risk may go up",
      ],
      answer: 3,
      why: "The manager works without a performance fee until the old peak is passed. So the manager may take more risk to get back, or close the fund and start again.",
      teaches: heading("Rules", "Fees shape behaviour"),
    }),
    questionSlide({
      id: "bsd1-why-pay",
      heading: "Why pay more?",
      stem: "A pod shop's charges can exceed 2 and 20. Why do investors still put money in?",
      options: [
        "Investors pay for a steady result after fees",
        "The managers pay the passed-through costs",
        "Investors judge the fund on its return before costs",
        "Costs are charged only after a new high-water mark",
      ],
      answer: 0,
      why: "Low volatility and small losses are worth a lot to investors, as long as the net return holds up.",
      teaches: heading("Rules", "The pod shop's bargain"),
    }),
    questionSlide({
      id: "bsd1-keeps",
      heading: "What is left?",
      stem: `A pod shop makes ${String(NEW_POD.gross)}% before costs. It passes through ${String(NEW_POD.assetCharge)}% of assets, then takes 20% of what is left. What does the investor keep?`,
      options: ["5.8%", `${newKept}%`, "9.0%", "12.8%"],
      answer: 1,
      why: `Costs first: ${String(NEW_POD.gross)} − ${String(NEW_POD.assetCharge)} = ${String(NEW_POD.gross - NEW_POD.assetCharge)}. Then the investor keeps 0.8 of that: ${newKept}%.`,
      teaches: heading("Cases", "A pod shop's pass-through"),
    }),
    questionSlide({
      id: "bsd1-beta-above-one",
      heading: "A good year?",
      stem: `A fund with a beta of ${String(BETA)} is up ${String(FUND)}% in a year when its market is up ${String(MARKET)}%. Counting the market's part as beta × its return, what is the alpha?`,
      options: [
        "About 2: it beat the market",
        "About 4.7: 10 less (8 ÷ 1.5)",
        `About ${String(newAlpha).replace("-", "−")} points: short of its market part`,
        "None: above a beta of 1, all is beta",
      ],
      answer: 2,
      why: `The market explains about ${String(BETA)} × ${String(MARKET)} = ${explained}%. The fund made ${String(FUND)}%, so it fell short although it beat the market.`,
      teaches: heading("Rules", "Beta and alpha"),
    }),
  ],
};

export default deck;
