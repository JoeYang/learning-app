import { cols, env, figure, hl, steps, table } from "@joes-learning-app/kits";
import { levelBars } from "./charts";
import { rule } from "./common";
import {
  CONSENSUS_NEXT_SALES,
  CONSENSUS_PER_SHARE,
  CONSENSUS_SALES,
} from "./harbour-roast";

/** Millions to one place, as a forecast is written: "$31.6m". */
export const about = (amount: number): string =>
  `$${(amount / 1e6).toFixed(1)}m`;

/** A profit per share in cents: "4.2¢". */
export const cents = (dollars: number): string =>
  `${(dollars * 100).toFixed(1)}¢`;

/** What Alex expected, written down before results day. */
export const ALEX = {
  sales: 31_500_000,
  perShare: 0.043,
  nextSales: 33_000_000,
} as const;

/** The ten rules of session 3, a quarter with Alex: before results day, on it, and after it. */
export const RULES = [
  rule(
    "Know one industry deeply",
    cols(
      figure(
        levelBars({
          rows: [
            { label: "Knowing the industry", value: 79 },
            { label: "Private talks with management", value: 66 },
            { label: "Results calls", value: 62 },
            { label: "The latest filed report", value: 42 },
          ],
          show: (v) => `${String(v)}%`,
        }),
        2,
        "Very useful for my profit forecasts, say analysts.",
      ),
      `<p>The companies that an analyst follows are their ${hl("coverage")}: often 16 to 25 of them, in one or two industries.</p>` +
        `<p>Knowing cafés helps Alex more than any single document about Harbour Roast.</p>` +
        `<p class="small">Survey of analysts at brokers (184 answers for the chart). Brown, Call, Clement and Sharp, 2013 working paper.</p>`,
    ),
    "Rule one: know one industry deeply. The companies that an analyst follows are called coverage. In a survey of analysts at brokers, the typical one followed between sixteen and twenty-five companies, and nearly half kept to a single industry. Alex covers cafés and restaurants. Why so narrow? The same researchers asked what is very useful for forecasting profits. Knowing the industry came first, named by seventy-nine percent. Talking in private with the company's managers came next, at sixty-six, then the public results calls. The latest filed report came to forty-two. You may wonder how private talks can be allowed, when companies must treat everyone alike. Managers may explain how their business works, and add detail. They may not hand over important news. So the value lies in understanding, and that is built over years, not on the morning of the results.",
  ),
  rule(
    "Write down what you expect, first",
    table(
      3,
      "Alex's preview, a week before the results.",
      ["", "Alex", "Consensus"],
      [
        ["Sales", about(ALEX.sales), about(CONSENSUS_SALES)],
        ["Profit per share", cents(ALEX.perShare), cents(CONSENSUS_PER_SHARE)],
        [
          "Sales, next quarter",
          about(ALEX.nextSales),
          about(CONSENSUS_NEXT_SALES),
        ],
      ],
    ) +
      env(
        "example",
        "“I would change my mind if orders per café have fallen by more than 3%.”",
        { title: "Alex", label: "The line that matters" },
      ) +
      `<p>Without it, any result can be made to fit the old opinion.</p>`,
    "Rule two: write down what you expect, before you know. A week ahead, Alex sends clients a preview. It has three numbers, beside the consensus: this quarter's sales, profit per share, and the sales that the company will forecast for the next quarter. Alex is a little more careful than the others about sales. But the line that matters is the last one. I would change my mind if orders per café have fallen by more than three percent. Why write it down? Because on the day, with clients on the phone, it is very easy to explain any result in a way that keeps your old opinion. Everyone does it, and nobody notices that they are doing it. A sentence that you wrote last week, when you were calm, will not let you.",
  ),
  rule(
    "Read every release in the same order",
    cols(
      steps([
        "Sales",
        "Sales per café",
        "Operating margin",
        "Profit per share, and what was left out",
        "The company's own forecast",
        "Cash",
      ]),
      `<p>The ${hl("release")} is the company's announcement. Its first lines are chosen by the company.</p>` +
        `<p>Your own order stops them from choosing what you see first.</p>` +
        `<p>It also shows you what is <b>missing</b>. A line that was there last quarter and has gone is news.</p>`,
    ),
    "Rule three: read every release in the same order. The release is the company's announcement of its results, often ten pages or more. The company writes it, and puts its best news at the top. Record sales. Strong progress. All of that may be true. But Alex does not start at the top. Alex goes straight to the tables, in the same order every time. Sales. Sales per café, because total sales grow whenever you open another door. The operating margin. Profit per share, and whether anything was left out of it. The company's own forecast. And cash. With a fixed order you are quicker, and nobody else decides what you see first. There is another benefit. You notice what is missing. If a company has reported sales per café for years, and today it does not, that is news too.",
  ),
  rule(
    "Ask how it beat",
    table(
      4,
      "Profit came in above the consensus. What made the difference?",
      ["The extra profit came from", "How much it tells you"],
      [
        ["More orders in the same cafés", "A lot. It may go on"],
        ["Higher prices", "Something. Watch the orders"],
        ["A repair moved to next quarter", "Little. It will come back"],
        ["A lower tax bill this once", "Almost nothing"],
        ["The sale of a building", "Nothing about coffee"],
      ],
    ) +
      `<p>A ${hl("beat")} is a result above the consensus. A ${hl("miss")} is one below it.</p>`,
    "Rule four: ask how it beat. A beat is a result above the consensus, and a miss is one below it. The headlines stop there. Alex asks where the difference came from, because the same two cents can mean quite different things. If more people came to the same cafés, that tells you a lot, and it may go on. If prices went up, it tells you something, as long as the customers stay. If a repair was moved into the next quarter, the cost is still coming. If the tax bill was lower this once, or the company sold a building, the beat says almost nothing about selling coffee. So Alex takes those out, and asks again: without them, was it still a beat? Quite often, the answer turns around. This is session five's work, done in ten minutes.",
  ),
  rule(
    "What comes next counts for more",
    cols(
      env(
        "definition",
        `<p>${hl("Guidance")} is the forecast that a company gives to investors, such as next quarter's sales.</p>`,
      ),
      `<p>A quarter is three months of profit. A share is a claim on <b>all the years to come</b>.</p>` +
        `<p>So a good quarter with weak guidance is often bad news, and the share falls on a “beat”.</p>` +
        `<p>Not every company gives guidance, and none has to.</p>`,
    ),
    "Rule five: what comes next counts for more. Many companies tell investors what they expect: sales next quarter, or profit for the year. It is called guidance. They do not have to give it, and some have stopped. When they do, it is often the most important line in the release. Think about why. A quarter is three months of profit. A share is a claim on all the years to come. If this quarter was five percent better than people thought, that is pleasant, and it is over. If the company now says that next year will be five percent worse, every year after that may start from a lower place. This explains something that puzzles many people: a company beats the forecasts, and its share falls the same morning. The market is not being silly. It read the next line.",
  ),
  rule(
    "The first note: fast, short, approved",
    `<p>It goes out within the hour, and answers three things:</p>` +
      steps([
        "Better or worse than expected?",
        "Which number matters, and why?",
        "Does my view change? If I don't know yet, say so.",
      ]) +
      `<p>Short does not mean informal. In the US even a brief comment on results can count as ${hl("research")}, and the person who approves it must hold a special qualification.</p>` +
      `<p class="small">Source: FINRA Rules 2241 and 1220.</p>`,
    "Rule six: the first note is fast, short, and approved. Clients will trade when the market opens, so a note that comes at noon is a history lesson. The first one goes out within the hour. It answers three things. Was it better or worse than people expected? Which number matters, and why? And does my view change? If you do not know yet, say so. Under review, is an honest answer at half past seven in the morning. But short does not mean informal. In the United States, the rules make no exception for a few quick lines about results. If they help someone to decide on an investment, they count as research. And the person who approves research for a broker has to hold a special qualification. So Alex writes fast, and somebody else reads it before it goes.",
  ),
  rule(
    "One question on the call",
    table(
      5,
      "On the results call, each analyst may get one question.",
      ["Weak", "Strong"],
      [
        [
          "“Great quarter! How do you feel about the year?”",
          "“Orders per café look about 4% lower. Is that everywhere, or in some cafés?”",
        ],
        ["Invites a speech", "Has an answer that changes the forecast"],
      ],
    ) +
      `<p>The ${hl("results call")} is open to everyone, so whatever is answered there is public at once.</p>` +
      `<p>Before you ask, know what you would do with each possible answer.</p>`,
    "Rule seven: one question on the call. An hour or two after the release, the company's managers hold a call with analysts. They speak for a while, and then they take questions, and there may be time for only one from you. Some analysts use theirs to say, great quarter, and to ask how the managers feel. That invites a speech. A strong question is specific, it shows that you have done the sums, and its answer changes your forecast. Orders per café look about four percent lower. Is that everywhere, or only in some cafés? Here is the test. Before you ask, know what you would do with each answer. If every answer leaves your forecast the same, ask something else. The call is open to the public, so your rivals hear the answer too. That is the point of it. Nobody gets a private version.",
  ),
  rule(
    "Then do the slow work",
    steps([
      "Put the new numbers into the model.",
      "Change the forecast, one driver at a time.",
      "Work out the value again.",
      "Decide: does the rating still hold?",
      "Write the full note, with the risks.",
      "Call the clients who own the share.",
    ]) +
      `<p>The first note says what happened. The ${hl("full note")} says what it is worth.</p>` +
      `<p>It usually comes out that night, or within a day or two.</p>`,
    "Rule eight: then do the slow work. The first note said what happened. Now Alex has to say what it is worth. The new numbers go into the model. Then the forecast changes, one driver at a time: fewer orders per café, higher prices, the same number of openings. From the new forecast comes a new value, and from that, a decision. Does the rating still hold? If not, change it, and say clearly what you got wrong. Then the full note, with the reasons and the risks. And then the telephone, to the clients who own the share, because many of them would rather ask than read. Sessions six and eight teach this part. On a busy results day, Alex does all of it for one company, while two others on the list have reported as well.",
  ),
  rule(
    "In the quiet weeks, dig",
    cols(
      `<p><b>Small pieces, put together:</b></p>` +
        `<ul><li>count the queue at ten cafés</li><li>read what the landlords say about rents</li><li>ask suppliers how the year is going</li><li>compare menus and prices with rivals</li></ul>`,
      env(
        "warning",
        "If anyone, at the company or at a supplier, gives you an important fact that is not public, stop. Don't write it, don't trade on it, don't pass it on. Tell the firm's compliance team.",
      ) +
        `<p>${hl("Compliance")} is the team that keeps the firm inside the law.</p>`,
    ),
    "Rule nine: in the quiet weeks, dig. Results days are a few weeks of the year. The rest is when an analyst finds what the others do not have. Count the queue at ten cafés, on a Tuesday morning. Read what the landlords say about rents. Ask suppliers how the year is going. Compare the menu with the rival across the street. Each piece is public, or too small to matter alone. Together they may tell you something that nobody has said yet, and that is the skill. There is a line that you do not cross. Suppose that somebody at the company, or at one of its suppliers, tells you next week's sales figure. It is important, and it is not public. Then stop. Do not write it, do not trade on it, do not pass it on, not even as a joke. Tell compliance, the team that keeps the firm inside the law.",
  ),
  rule(
    "In Australia, the rhythm is different",
    table(
      6,
      "The usual pattern for a listed company.",
      ["", "United States", "Australia"],
      [
        ["Full accounts", "Every quarter", "Every half-year"],
        ["Busiest times", "Four seasons a year", "February and August"],
        [
          "Time limit",
          "40 or 45 days for a quarter",
          "2 months for a half-year",
        ],
        [
          "News in between",
          "A list of events, within 4 business days",
          "Anything important, “immediately”",
        ],
      ],
    ) +
      `<p>Fewer results days, so each one counts for more.</p>` +
      `<p class="small">SEC Forms 10-Q and 8-K. ASX Listing Rules 3.1, 4.2B, 4.3B. Some companies differ.</p>`,
    "Rule ten: in Australia, the rhythm is different. An American company usually reports every quarter. Most Australian ones give full results every half-year. Most have a financial year that ends in June, so there are two busy seasons, February and August, when hundreds of companies report in a few weeks. They also have longer, two months after the half-year, where an American company has forty or forty-five days after a quarter. But do not think that it is quiet in between. The Australian exchange has a strict rule. When a company learns something that would move its share price, it must tell the exchange immediately, with a few exceptions. So an Australian analyst waits less for results day, and watches the announcements every morning. In the United States, the regulator has proposed letting companies report twice a year as well. In December twenty twenty-six, that was still only a proposal.",
  ),
];
