import {
  env,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
  rule,
} from "./trading-algos/common";

/**
 * Session 12 of the trading algorithms course: how a backtest lies. Principle: a backtest is a
 * claim about the past that was tuned until it looked good, so treat it as a hypothesis. Rules:
 * look-ahead, survivors only, too many tries, fills you would not have got, your own impact left
 * out, and holding data back. Cases: a strategy that filled at the mid price, a thousand tries
 * and one winner, and the paper of Bailey, Borwein, Lopez de Prado and Zhu (2014). Every fact is
 * in `trading-algos/sources-12-14.md`.
 */

const SOURCE_BB = `<span class="small">Bailey, Borwein, López de Prado and Zhu, Notices of the AMS, 2014</span>`;

const deck: DeckSource = {
  id: "trading-algos-12-backtests",
  version: 1,
  title: "Backtests, and how they lie",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 12 of 14. A backtest is a claim about the past that was tuned until it looked good: five ways it lies, and how to test it fairly. The precedent is a 2014 paper on backtest overfitting. Incident facts are from the sources named.",
      "Welcome to session twelve of fourteen. So far we have asked what an order should do. Now we ask how you know a strategy works at all. A backtest replays a rule on past data, and it can lie in five ways. We look at each, and at the defence, work cases in numbers, and meet a well known paper on the problem. Five questions close the session.",
    ),

    principle(
      "A backtest is a claim",
      `<p>A ${hl("backtest")} replays a trading rule on past data and reports what it would have earned.</p>` +
        `<p>But the researcher had seen that data, and tried versions of the rule until one looked good.</p>` +
        env(
          "warning",
          `“high simulated performance is easily achievable after backtesting a relatively small number of alternative strategy configurations”<br>${SOURCE_BB}`,
        ),
      "You cannot run a strategy in the future, so you replay it on the past. That replay is a backtest: what the rule would have earned, had it been running. But think how it was made. The researcher already knew the past. They tried one version of the rule, then another, and kept the one that looked good. So a backtest is not a measurement. It is a claim, shaped to look good. One well known paper shows that a high simulated result is easy to reach after trying a fairly small number of versions.",
    ),
    principle(
      "Treat it as a hypothesis",
      `<p>${hl("A backtest is a hypothesis about the past, tuned until it looked good.")}</p>` +
        `<p>It earns belief only from data it never saw, and then from small real trading.</p>` +
        env(
          "note",
          `“The higher the number of configurations tried, the greater is the probability that the backtest is overfit.”<br>${SOURCE_BB}`,
        ),
      "So here is the principle. A backtest is a hypothesis about the past, and you tuned it until it looked good. The same authors show that the more versions you try, the greater the chance that the winner is overfit. That means it fits the quirks of that data, not a real pattern. So treat the backtest as a hypothesis. It earns belief only from data it never saw, and then from small real trading. The first five rules are the ways it goes wrong. The sixth is the defence.",
    ),

    rule(
      "Look-ahead",
      `<p>${hl("Look-ahead")}: the rule uses something that was not yet known when it traded.</p>` +
        `<p><b>A later price</b>: a rule buys ACME, a made-up stock, at 10:00 using that day's close.</p>` +
        `<p><b>A later date</b>: a company figure is stamped with the quarter's end, but was published weeks after.</p>` +
        `<p>Ask of every input: could I have read this at that moment?</p>`,
      "The first way a backtest lies is look-ahead. The rule uses something that was not yet known when it traded. The obvious form is a price from later. Suppose a rule buys ACME, a made up stock, at ten in the morning, using that day's closing price. The quiet form is a date. A company's earnings figure is stamped with the end of the quarter, but it was published weeks later. In the data the figure is there. In real life it was not. For every input, ask: could I have read this, at that moment?",
    ),
    rule(
      "Survivors only",
      `<p>${hl("Survivorship")}: the test data holds only the stocks that still exist today.</p>` +
        `<p>Companies that failed, were taken over or were removed from the exchange are missing.</p>` +
        `<p>A rule that buys after a big fall then looks good, because the stocks that fell to zero are not in the data.</p>` +
        `<p>Ask of the data: where are the ones that died?</p>`,
      "The second lie is survivors only. Suppose you test a rule on the stocks listed today. The companies that failed, were taken over, or were removed from the exchange are not in your data. They are exactly the ones that hurt. A rule that buys after a big fall will look wonderful, because every stock that fell all the way to nothing has quietly been deleted. The fix is data that includes the dead stocks, as they stood at the time. Ask of any dataset: where are the ones that died?",
    ),
    rule(
      "Too many tries",
      `<p>Each version tried on the same data is another draw. Keep the best of many, and luck is in the score.</p>` +
        `<p>So count the tries, and report the count beside the result.</p>` +
        env(
          "note",
          `Analysts “rarely report the number of configurations tried”.<br>${SOURCE_BB}`,
        ),
      "The third lie is too many tries. Each version of the rule that you test on the same data is another draw of the dice. Keep the best of many draws, and some of its score is luck. Nothing on the final chart shows how many draws there were. The paper in our cases notes that analysts rarely report the number of versions tried, so a reader cannot tell a lucky winner from a real one. So count your tries, and report the count next to the result.",
    ),
    rule(
      "Fills you would not get",
      `<p><b>The mid price</b>: trading at the midpoint, halfway between best bid and best offer, never pays the spread.</p>` +
        `<p><b>The touch</b>: a resting order is not filled because the price touched it. On most markets the queue ahead must trade first.</p>` +
        `<p>Suppose your buy joins ACME's bid at 49.99, behind 2,000 shares. A trade of 500 shares there does not fill you.</p>`,
      "The fourth lie is fills you would not have got. First, trading at the mid price, halfway between the best bid and the best offer. A buyer who wants shares now pays the offer, and a seller receives the bid, so the spread is a cost the backtest never charged. Second, treating a touch as a fill. Suppose your buy order joins ACME's bid behind two thousand shares. A trade of five hundred shares at that price fills the first in the queue, not you. On most markets, a resting order fills only when the queue ahead has traded.",
    ),
    rule(
      "Your own impact",
      `<p>History holds prices that did not react to you. In a backtest your order changes nothing. Live, a big order moves the price against itself.</p>` +
        `<p>Suppose a backtest buys 10,000 ACME at the offer, 50.01, where the data shows 2,000 shares. The other 8,000 would cost more.</p>` +
        `<p>Our guidance: charge more cost than you expect, and see if the edge survives.</p>`,
      "The fifth lie leaves out your own impact. The prices in history did not react to you, because you were not there. Live, a big order moves the price against itself, as session one showed. Suppose a backtest buys ten thousand ACME at the offer, fifty dollars and one cent, but the data shows only two thousand shares offered there. The other eight thousand would have been bought higher up. Our guidance: charge more cost than you expect, and ask whether the edge survives. An edge that vanishes was too thin.",
    ),
    rule(
      "Hold data back",
      steps([
        "Tune the rule on the early years only",
        "Test it once on the years held back",
        "Trade a small size live, and compare",
      ]) +
        `<p>Data the rule never saw is called ${hl("out of sample")}. A rule of thumb of ours: look at it once. If you change the rule after looking, it is no longer held back.</p>`,
      "The defence is simple. Tune the rule on the early years only. Hold the later years back, and look at them once. Data the rule never saw is called out of sample. The catch is honesty. If you peek at the held back years and then change the rule, those years have become part of the tuning. Then trade small with real money, and compare real fills with the backtest. A small live test is the one test that includes the spread, the queue and your own impact.",
    ),

    example(
      "The mid-price fill",
      env(
        "example",
        "Suppose an ACME rule buys at the mid, 50.00, and sells later at the mid, 50.01: 1 cent a share a round trip. It trades 1,000 shares, 100 times a day.",
        { number: 1 },
      ) +
        table(
          1,
          "The same rule, per day.",
          ["", "Result"],
          [
            ["Backtest, at the mid", "+1,000 dollars"],
            ["Live: buy 50.01, sell 50.00", "−1,000 dollars"],
          ],
        ) +
        `<p class="small">Live, it pays half the 2-cent spread on each leg: 1 cent earned, 2 paid, 1 cent lost a share.</p>`,
      "Now the cases. Suppose a rule in ACME buys at the mid, fifty dollars, and sells later at the mid, fifty dollars and one cent: one cent a share a round trip. It trades a thousand shares, a hundred times a day. At the mid, that is a thousand dollars a day. Live, you buy at the offer, fifty dollars and one cent, and sell at the bid, fifty dollars. The spread takes one cent on each leg, two in all. One cent earned, two paid: a loss of ten dollars a trip, a thousand dollars a day.",
    ),
    example(
      "A thousand tries, one winner",
      env(
        "example",
        "Suppose a researcher tries 1,000 pairs of averaging lengths for the moving-average rule of session 11, all on the same five years of ACME. Suppose none has a real edge, and luck alone lets one rule in twenty clear her bar.",
        { number: 2 },
      ) +
        steps([
          "1,000 tries, one in 20 by luck: about 50 winners",
          "She reports the best one, and not that she tried 1,000",
          "On a year held back, it earns about nothing, or loses",
        ]),
      "A second case, about tries. Suppose a researcher takes the moving average rule from session eleven, and tries a thousand pairs of averaging lengths, all on the same five years of ACME. Suppose none has a real edge, and luck alone lets one rule in twenty clear her bar. A thousand tries, one in twenty: about fifty rules pass by luck alone. She reports the best one, and says nothing of the other nine hundred and ninety nine tries. On a year held back, the winner earns about nothing, and may lose. The count was the missing number.",
    ),
    example(
      "A paper on backtest overfitting",
      `<p>Bailey, Borwein, López de Prado and Zhu, <i>Notices of the American Mathematical Society</i>, May 2014.</p>` +
        `<p>Their example: with only five years of data, try no more than 45 independent versions, or a good-looking winner is almost guaranteed. It is expected to earn nothing out of sample.</p>` +
        env(
          "note",
          `Where a strategy's results have “memory”, they find “negative expected returns out-of-sample, rather than zero performance”.<br>${SOURCE_BB}`,
        ),
      "The precedent is a paper, not a scandal. In May 2014 four authors, Bailey, Borwein, López de Prado and Zhu, published Pseudo-Mathematics and Financial Charlatanism in the Notices of the American Mathematical Society. Their example: with only five years of data, no more than forty five independent versions should be tried. Beyond that, a good looking winner is almost guaranteed, and it is expected to earn nothing out of sample. Where a strategy's results have memory, they find it can be worse: negative expected returns, rather than zero. And the count is rarely reported.",
    ),

    questionSlide({
      id: "ta12-hypothesis",
      heading: "What does the backtest show?",
      stem: "A researcher tuned an ACME rule on five years of data and shows you a strong backtest of the same five years. Under the principle, what is it?",
      options: [
        "A hypothesis to be tested",
        "Proof the rule has a real edge",
        "Proof the rule will fail live",
        "A forecast of next year's profit",
      ],
      answer: 0,
      why: "The rule was tuned until it looked good on those years, so the result is a claim about the past. It earns belief only from data it never saw, and then from small real trading.",
      say: "A researcher tuned an ACME rule on five years of data and shows you a strong backtest of the same five years. Under the principle, what is it? Tap the answer you think is right.",
      teaches: heading("Principle", "Treat it as a hypothesis"),
    }),
    questionSlide({
      id: "ta12-lookahead",
      heading: "Which input is wrong?",
      stem: "A backtest buys ACME at 10:00 when the day's closing price is above the day's opening price. What is wrong with it?",
      options: [
        "It trades too rarely to be tested",
        "It never pays the spread",
        "It uses a price from later",
        "It tests only stocks that survived",
      ],
      answer: 2,
      why: "The close does not exist at 10:00. A rule that reads it is using the future: look-ahead. For every input, ask whether it could have been read at that moment.",
      say: "A backtest buys ACME at ten in the morning when the day's closing price is above the day's opening price. What is wrong with it? Tap the answer you think is right.",
      teaches: heading("Rules", "Look-ahead"),
    }),
    questionSlide({
      id: "ta12-survivors",
      heading: "Where are the dead stocks?",
      stem: "A rule that buys stocks after a big fall is tested on 20 years of the stocks listed today. Which way is the result most likely wrong?",
      options: [
        "Too bad: it ignores the big winners",
        "Too good: failed stocks are missing",
        "Too bad: it pays the spread twice",
        "It is right: today's list is the market",
      ],
      answer: 1,
      why: "Stocks that fell all the way to nothing were removed from today's list, so the rule never meets its worst buys. The result is too good. Ask of the data where the ones that died are.",
      say: "A rule that buys stocks after a big fall is tested on twenty years of the stocks listed today. Which way is the result most likely wrong? Tap the answer you think is right.",
      teaches: heading("Rules", "Survivors only"),
    }),
    questionSlide({
      id: "ta12-mid-price",
      heading: "Mid price, real price",
      stem: "A rule earns 1 cent a share a round trip at the mid. It trades 2,000 shares, 50 times a day. Live, it pays 1 cent above the mid to buy and gets 1 cent below the mid to sell. What is a day?",
      options: [
        "Loses 2,000 dollars",
        "Gains 1,000 dollars",
        "Breaks even",
        "Loses 1,000 dollars",
      ],
      answer: 3,
      why: "Each share earns 1 cent and gives up 1 cent on each leg: 1 earned, 2 paid, so 1 cent lost a share. On 2,000 shares that is 20 dollars a trip, and 1,000 dollars over 50 trips.",
      say: "A rule earns one cent a share a round trip at the mid. It trades two thousand shares, fifty times a day. Live, it pays one cent above the mid to buy and gets one cent below the mid to sell. What is a day? Tap the answer you think is right.",
      teaches: heading("Cases", "The mid-price fill"),
    }),
    questionSlide({
      id: "ta12-held-back",
      heading: "Year five again",
      stem: "A rule is tuned on years 1 to 4 and tested on year 5, and does badly. The researcher changes it and tests year 5 again, until it does well. What is wrong?",
      options: [
        "Year 5 should be used for tuning too",
        "Year 5 is no longer held back",
        "Years 1 to 4 should be tested again",
        "Nothing: it now works out of sample",
      ],
      answer: 1,
      why: "Once the researcher looks at year 5 and changes the rule, year 5 is part of the tuning. It is no longer data the rule never saw, so the good result proves nothing.",
      say: "A rule is tuned on years one to four and tested on year five, and does badly. The researcher changes it and tests year five again, until it does well. What is wrong? Tap the answer you think is right.",
      teaches: heading("Rules", "Hold data back"),
    }),
  ],
};

export default deck;
