import { cols, env, figure, hl, table } from "@joes-learning-app/kits";
import { levelBars } from "./charts";
import { rule } from "./common";

const percent = (v: number) => `${String(v)}%`;

/** The ten rules of session 10, what good looks like: inside, at a broker, at a fund, and for you. */
export const RULES = [
  rule(
    "Inside: close forecasts, without bias",
    table(
      3,
      "How a forecaster inside is often judged, over a year.",
      ["Measure", "A good year"],
      [
        ["The size of the errors, whatever their sign", "Small"],
        ["The bias: the average error, with its sign", "Close to zero"],
        ["A quarter that turns", "Warned of early"],
      ],
    ) +
      `<p>The first two are the measures of session 6, and the easiest to count. The third matters as much: a ${hl("warning")} in time beats a perfect forecast of a quiet quarter.</p>`,
    "Rule one: inside, forecasts that are close, and not biased. Sam's managers judge a forecaster by a year of forecasts, not by one quarter. Two numbers come from session six: the size of the errors, whatever their sign, and the bias, which is the average error with its sign. Small errors and no bias make a good year. A third measure is harder to put in a table. When the quarter turned, did the forecaster say so early? An analyst who warns in the second month that orders are falling helps more than one who is exactly right about a quiet quarter, because the warning leaves time to act. The first two measures are used most because they are the easiest to count, and that is a theme of this session.",
  ),
  rule(
    "Inside: on time, and right the first time",
    table(
      4,
      "A good month and a bad month for a monthly pack.",
      ["", "Sent", "Corrections"],
      [
        ["A good month", "Day 9, as promised", "None"],
        ["A bad month", "Day 12", "Two, after the managers had read it"],
      ],
    ) +
      `<p>A ${hl("correction")} costs more than the error: from then on, people check what finance sends.</p>`,
    "Rule two: on time, and right the first time. A monthly pack that arrives on the day promised, every month, lets the managers plan their own work around it. A pack that comes late, or that needs a correction after people have read it, costs more than the error itself. The managers start to check everything that finance sends, and every later number carries a little doubt. That is why Sam's team prizes a pack that is boring: the same day, the same layout, no corrections. Few analysts are praised for that. Many are noticed when it slips.",
  ),
  rule(
    "Inside: asked before the decision",
    table(
      5,
      "How far an analyst's work reaches.",
      ["Level", "What it looks like"],
      [
        ["Sends reports", "The pack goes out, on time"],
        ["Answers questions", "Managers ask why a number moved"],
        ["Is asked before deciding", "Invited while the choice is still open"],
        ["Changes decisions", "The plan is different because of the work"],
      ],
    ) +
      `<p>No spreadsheet records it, but everyone knows who is ${hl("asked first")}.</p>`,
    "Rule three: the real test inside is whether you are asked before the decision. Look at the four levels. Every analyst sends reports. Good ones answer questions about why a number moved. Better ones are invited in while the choice is still open, before the managers have made up their minds. And the best change decisions: the plan is different because of their work. No spreadsheet records this, but in any company, everyone knows whose door a manager knocks on first. Sam reached the top level with the café case. The board wanted Sam's view before it voted, and the plan became two steps because of it.",
  ),
  rule(
    "At a broker: what analysts say drives their pay",
    cols(
      figure(
        levelBars({
          rows: [
            { label: "Knowing the industry", value: 72 },
            { label: "Client rankings and votes", value: 67 },
            { label: "Ties with company managers", value: 45 },
            { label: "Underwriting or trading fees", value: 44 },
            { label: "Profitable stock calls", value: 35 },
            { label: "Accurate forecasts", value: 24 },
          ],
          unit: "percent",
          show: percent,
        }),
        1,
        "Very important to my pay, say analysts at brokers.",
      ),
      `<p>Accurate forecasts came ${hl("last of nine")}.</p>` +
        `<p>Not shown: integrity and being easy to reach, 64% each; written reports, 39%.</p>` +
        `<p class="small">Survey of 363 analysts. Brown, Call, Clement and Sharp, 2013 working paper; a version was published in 2015.</p>`,
    ),
    "Rule four: at a broker, see what analysts say drives their pay. The survey of analysts at brokers that we met in session three also asked what is very important to how they are paid. Knowing the industry came first, named by seventy-two percent. Being ranked by clients, in surveys and in broker votes, came next, at sixty-seven. Relationships with company managers came to forty-five percent, and bringing in business, from underwriting or trading commissions, which the survey asked about together, to forty-four. Profitable stock recommendations, by thirty-five. And accurate profit forecasts, the thing outsiders imagine an analyst is for, came last of the nine, at twenty-four percent. Integrity, and being easy for clients to reach, were also high, at sixty-four each, and written reports came to thirty-nine. The picture is clear: what pays is being useful to clients.",
  ),
  rule(
    "Votes and rankings: the clients' verdict",
    `<p>Fund managers ${hl("vote")}, often every few months, on which brokers' analysts helped them most. The votes help decide what each broker is paid for its research.</p>` +
      `<p>Public rankings do the same in the open: fund managers name the best analyst in each industry.</p>` +
      env(
        "note",
        "So Alex's calls, meetings and models for clients count, not only the notes.",
      ),
    "Rule five: votes and rankings are the clients' verdict. Fund managers pay brokers for research, through the commissions on their trades or by direct fees. To decide how much each broker gets, many funds hold a broker vote, often every few months: their managers and analysts say whose research helped them most. Public rankings work the same way, in the open: fund managers name the best analyst in each industry, and the names are published. In the United States, the best-known ranking was long run by Institutional Investor magazine, and is now run by a firm called Extel. So Alex's year is judged largely by people who read Alex's work and spoke to Alex. A call when the story changes, a model that clients can use, a visit to cafés that they could not make themselves: these win votes. A forecast that is a cent closer than a rival's rarely does.",
  ),
  rule(
    "A study of pay at a large bank",
    table(
      6,
      "Analysts at a large bank, 1988 to 2005.",
      ["", "Linked to higher pay?"],
      [
        ["A top place in a client ranking", "Yes"],
        ["Help with banking business", "Yes"],
        ["Market value of the companies covered", "Yes"],
        ["Named a top stock picker", "Yes"],
        ["Accurate forecasts", "No link found"],
      ],
    ) +
      `<p>But analysts with less accurate forecasts were more likely to leave. Accuracy was a ${hl("floor")}, not a bonus.</p>` +
      `<p class="small">Groysberg, Healy and Maber, 2011. The years span the 2003 settlement.</p>`,
    "Rule six: a study of pay at a large bank tells the same story. Three researchers obtained the actual pay of analysts at a major investment bank, from nineteen eighty-eight to two thousand and five, and checked their results at a second bank. Higher pay went with a top place in a client ranking, with help for the bank's banking business, with covering companies worth more in total, and with being named a top stock picker by a newspaper. They found no evidence that pay was linked to the accuracy of profit forecasts. But accuracy was not ignored: analysts whose forecasts were less accurate were more likely to leave. So accuracy worked as a floor, not a bonus. Fall below it, and you were out. Rise above it, and nobody paid you more for it. Note the years: they include the time before the rules that the next slides describe.",
  ),
  rule(
    "At a fund: the returns of your ideas",
    table(
      7,
      "Two kinds of analyst who value shares.",
      ["", "At a broker, like Alex", "At a fund"],
      [
        ["Reader", "Many fund managers", "One portfolio manager"],
        ["Judged by", "Votes and rankings", "What the ideas earned"],
        ["Work is", "Published to clients", "Kept inside the fund"],
      ],
    ) +
      `<p>At a fund, on the ${hl("buy side")}, an idea counts when the manager acts on it, and it is scored against the market.</p>`,
    "Rule seven: at a fund, you are judged by the returns of your ideas. Funds employ analysts too, on what is called the buy side, because they buy shares, while brokers sell research and trading. A fund's analyst writes for one reader, the portfolio manager, and the work is never published. Success is simpler to measure there, and harsher. Did the manager act on your idea? And did it beat the market, or the fund's benchmark, over the months that followed? Many funds keep a record of every idea, with its date. A buy-side analyst whose ideas lag the market for a year or two has a short career, however good the notes.",
  ),
  rule(
    "The rules guard the stand-ins",
    table(
      8,
      "What a US research analyst's pay committee must weigh, under FINRA rule 2241.",
      ["The committee weighs"],
      [
        ["Productivity, and the quality of the research"],
        ["How the recommended shares performed"],
        ["Ratings from clients, sales staff and peers"],
      ],
    ) +
      `<p>It may not pay for a specific banking deal, or for help with banking business. It has no bankers on it.</p>` +
      `<p>The rule chooses the ${hl("stand-ins")} itself.</p>`,
    "Rule eight: the rules guard the stand-ins. In the United States, a broker's research analysts have their pay reviewed at least once a year by a committee with no bankers on it, under FINRA rule two two four one. The committee weighs the analyst's productivity and the quality of the research, how the recommended shares went on to perform, and ratings from clients, the sales staff and peers. It may not pay an analyst for a specific banking deal, or for helping the firm's banking business. Notice what the rule does: it chooses the stand-ins. Rules like it came about because, around two thousand, banking had too much say over research at some brokers. The last case but one tells that story.",
  ),
  rule(
    "By level: correct, then owned, then trusted",
    table(
      9,
      "What each level is mostly judged on.",
      ["Level", "Experience", "Judged on"],
      [
        ["Analyst", "About 2 to 4 years", "Correct work, on time"],
        ["Senior analyst", "5 years or more", "Running an area, unsteered"],
        ["Manager or director", "More", "Judgment that others trust"],
      ],
    ) +
      `<p>Each level ${hl("takes the one below for granted")}.</p>` +
      `<p class="small">Years: Association for Financial Professionals, job descriptions.</p>`,
    "Rule nine: by level, first correct, then owned, then trusted. A new analyst is judged on correct work, on time. A senior analyst, usually with five years or more, is judged on owning an area: running the forecast of a region, say, without being told what to do, with work that is reviewed, not redone. Managers and directors are judged on judgment that others trust: the chief executive asks them what to do, not only what happened. Each level takes the one below for granted. A director who sends a wrong number loses trust faster than a new analyst would. And no amount of judgment saves someone whose numbers are late or wrong.",
  ),
  rule(
    "Judge the decision, not only the outcome",
    table(
      10,
      "Four ways a call can go.",
      ["", "It turned out well", "It turned out badly"],
      [
        ["Good reasons", "Deserved", "Bad luck"],
        ["Poor reasons", "Good luck", "Deserved"],
      ],
    ) +
      `<p>Keep a ${hl("scorecard")}: each forecast and call, with its date and reasons, and later the outcome. Over many calls, luck starts to even out.</p>`,
    "Rule ten: judge the decision, not only the outcome. One call can turn out well for bad reasons, and badly for good ones. A share you said to buy can jump on a takeover bid that nobody could have known about. That was luck, not skill. So keep a scorecard. Write down each forecast and each call, with its date and your reasons, before you know the outcome. Later, add what happened. Over a single call, luck dominates. Over many calls, it starts to even out, and what is left is more and more skill, or the lack of it. That is why funds judge an analyst's ideas over a year or two, not one at a time. The scorecard also shows your bias, as in session six, and which of your reasons tend to be right.",
  ),
];
