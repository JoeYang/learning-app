import {
  env,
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
} from "./trading-controls/common";

/**
 * Session 11 of the trading controls course: the exchange as the last layer. Principle: the
 * market protects itself, so know what the venue will do to your orders before it does it.
 * Rules: price bands and pauses for one stock, the market-wide breakers in one line, the
 * exchange's tools for a firm, and when a trade is cancelled; the bad morning meets the band.
 * Cases: 6 May 2010 (stub quotes; trades broken and what changed) and 24 August 2015. Every fact
 * about a real event or rule is in `trading-controls/sources-10-11.md`.
 */

const deck: DeckSource = {
  id: "trading-controls-11-exchange",
  version: 1,
  title: "The exchange's own safeguards",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 11 of 13. The exchange is the last layer: it acts on every order, yours included, so know what it will do before it does it. Incident facts are from the sources named.",
      "Welcome to session eleven of thirteen, on the exchange's own safeguards. Every layer so far was yours, or your broker's. This one belongs to the market. First the principle, then six rules: price bands, pauses, market-wide breakers, the exchange's tools for you, and when a trade is cancelled. Then three cases from 2010 and 2015. Five questions close the session.",
    ),

    principle(
      "The last layer",
      `<p>Every layer so far was yours, or your broker's. The exchange is the last one, and it is not yours.</p>` +
        `<p>It acts on <b>every</b> order, yours too. Its automatic safeguards watch <b>prices</b> in the market. They do not know your position or your loss.</p>` +
        `<p class="small">Its market safeguards watch prices. Limits for your firm exist too, but only the ones you set.</p>`,
      "Every layer of defence so far was yours, or your broker's. The exchange is the last one, and it is not yours. It acts on every order that reaches it, yours too, whether or not you agree. But look at what its automatic safeguards watch: prices in the market. A price band, a pause, a halt on an index. None of them knows your position, or your loss. The exchange does offer limits for your firm, but only if you set them. Your own layers still have to do their job.",
    ),
    principle(
      "Know it before it acts",
      `<p>In a fast market the venue can refuse an order, pause the stock, or cancel a trade later.</p>` +
        env(
          "note",
          `“market participants’ uncertainty about when trades will be broken can affect their trading strategies and willingness to provide liquidity.”<br><span class="small">CFTC and SEC staff, report on 6 May 2010</span>`,
        ) +
        env(
          "theorem",
          "The exchange is the last layer, and it acts on everyone's orders. Know in advance what it will do to yours.",
          { label: "Principle" },
        ),
      "In a fast market, the venue can refuse an order, pause the stock, or cancel a trade after the event. If your system meets these for the first time live, its own last layer is a surprise. The staff report on the sixth of May 2010 said: “market participants’ uncertainty about when trades will be broken can affect their trading strategies and willingness to provide liquidity.” So the principle: the exchange is the last layer, and it acts on everyone's orders. Know in advance what it will do to yours.",
    ),

    rule(
      "Price bands for one stock",
      `<p>The limit up-limit down plan (LULD) keeps trades inside a band around a <b>reference price</b>: the average of the last five minutes of trades. It moves only in steps of 1% or more.</p>` +
        `<p>For top-tier stocks over 3 dollars, the band is 5% either side.</p>` +
        table(
          1,
          "Suppose ACME, made up, is top tier.",
          ["", "ACME"],
          [
            ["Reference price", "$50.00"],
            ["Lower band", "$47.50"],
            ["Upper band", "$52.50"],
          ],
        ) +
        `<p class="small">For these stocks, bands double in the last 25 minutes.</p>`,
      "First, the price band for a single stock. The limit up, limit down plan keeps trades inside a band around a reference price: the average of trades over the last five minutes. The first reference of the day is the opening price, or the previous close, and after that it moves only in steps of one percent or more. For top-tier stocks, the S and P five hundred and the Russell 1000, over three dollars, the band is five percent either side. ACME is made up: suppose it is top tier, at fifty dollars. The band runs from forty seven fifty to fifty two fifty. For these stocks, the bands double in the last twenty five minutes.",
    ),
    rule(
      "Limit state, then a pause",
      steps([
        "The national best bid reaches the upper band, or the best offer the lower band: a <b>limit state</b>.",
        "If it is not out within 15 seconds, the primary exchange declares a pause.",
        "The pause is 5 minutes, and may be extended by 5 more.",
        "After that, all markets may resume trading.",
      ]) +
        `<p class="small">Our guidance: a paused stock is a known state, not a feed fault.</p>`,
      "What happens when the national best bid reaches the upper band, or the best offer reaches the lower band? The stock enters a limit state. If it is not out within fifteen seconds, the primary listing exchange declares a trading pause. The pause lasts five minutes, and may be extended by five more. After that, all markets may resume trading. For your system, a pause is a normal state of the market, and not a failure of the feed. Our guidance: build it in, and test how your orders behave through a pause and the restart.",
    ),
    rule(
      "The bad morning meets the band",
      `<p>Suppose ACME's top band is 52.50, and the buying reaches it at second 10: 200,000 shares.</p>` +
        `<p>The 15 seconds run. At second 25 the pause starts. Worst case, every order kept filling: 500,000 shares, about 26 million dollars.</p>` +
        `<p><b>The band caps the price, not the shares.</b> Limits you set, at your firm or at the venue, act within seconds.</p>`,
      "Now the bad morning meets the band. Suppose ACME's top band is fifty two fifty, and the buying reaches it at second ten: two hundred thousand shares. The fifteen seconds run, and at second twenty five the pause begins. Worst case, every order kept filling: five hundred thousand shares, about twenty six million dollars. The band caps the price, not the shares. Limits you set, at your firm or at the venue, act within seconds. On a normal day the band costs nothing, until a real move hits it.",
    ),
    rule(
      "Market-wide, in one line",
      `<p>If the S&amp;P 500 falls far from yesterday's close, all US equity trading halts:</p>` +
        table(
          2,
          "The market-wide circuit breakers.",
          ["Fall", "Halt"],
          [
            ["7%", "15 minutes"],
            ["13%", "15 minutes"],
            ["20%", "the rest of the day"],
          ],
        ) +
        `<p class="small">The first two apply before 3:25 p.m. One stock pauses on its own price. The whole market halts on the index.</p>`,
      "The market-wide breakers, in one line. If the S and P five hundred falls seven percent from the day before, all US equity trading halts for fifteen minutes. At thirteen percent, again fifteen minutes. At twenty percent, the rest of the day. The first two apply only before three twenty five in the afternoon. A single stock pauses on its own price. The whole market halts on the index. If ACME alone moves sharply, the index barely moves, and only the single stock pause can act.",
    ),
    rule(
      "The exchange's tools for you",
      `<p><b>Kill switch</b>: cancels your open orders and blocks new ones. After it, a Nasdaq options sheet says the firm is “manually re-enabled by Market Operations”.</p>` +
        `<p><b>Self-trade prevention</b>: stops your own buy and sell orders trading with each other. On Nasdaq it is “optional”.</p>` +
        `<p>Cboe also lists limits you set: notional, messages per port, duplicate orders.</p>` +
        `<p class="small">Our guidance: switch them on, and test them before the morning you need them.</p>`,
      "The exchange also gives you tools, and you have to switch them on. A kill switch cancels your open orders and blocks new ones. On a Nasdaq options sheet, the firm must then be manually re-enabled by Market Operations, so starting again needs the exchange. Self-trade prevention stops your own buy and sell orders trading with each other. On Nasdaq it is optional. Cboe also lists limits you can set: notional limits, message rates per port, and duplicate orders. Our guidance: switch them on, and test them before the morning you need them.",
    ),
    rule(
      "When a trade is cancelled",
      `<p>Each venue has its own rule. FINRA Rule 11892 covers trades off exchange: in normal hours, a trade in an LULD stock “will not be reviewable as clearly erroneous unless” it is on a short list. One case: “a member's technology or systems issue” puts it outside the bands.</p>` +
        steps([
          "Bands $47.50 to $52.50. A sale at $48 stands.",
          "A sale at $44 is outside the bands: only a systems issue lets it print.",
        ]) +
        `<p class="small">Our guidance: never plan on a cancel.</p>`,
      "When is a trade cancelled as clearly erroneous? Each venue has its own rule. FINRA's rule eleven eight ninety two covers trades off exchange. In normal hours, a trade in a stock under the limit up, limit down plan will not be reviewable unless it is on a short list. One case: a member's technology or systems issue puts it outside the bands. So a bad price inside the bands stands. With bands from forty seven fifty to fifty two fifty, a sale at forty eight stands. A sale at forty four is outside the bands: only a systems issue lets it print. Our guidance: never plan on a cancel to undo your own bug.",
    ),

    example(
      "6 May 2010: stub quotes",
      `<p>Many automated systems paused, and some market makers stopped quoting. Some left <b>stub quotes</b>: “an offer to buy or sell a given stock at a price so far away from the prevailing market that it is not intended to be executed”.</p>` +
        `<p>“If the only liquidity available is a stub quote, the market order will execute against that price.” Trades ran “as low as one penny or as high as $100,000”.</p>`,
      "The first case is the sixth of May 2010. The CFTC and SEC staff report says the systems of many liquidity providers paused, and some market makers stopped quoting. Market makers must quote both sides all day, so some were left with stub quotes: an offer to buy or sell at a price so far from the market that it is not intended to be executed. A market order takes the best price available. The report says that if the only liquidity is a stub quote, the market order executes against that price. Trades ran from one penny to one hundred thousand dollars.",
    ),
    example(
      "6 May 2010: broken, then changed",
      `<p>Over <b>20,000 trades</b>, 5.5 million shares, were more than 60% away from their 2:40 p.m. value. The exchanges and FINRA broke them. Participants said the process “was not transparent”.</p>` +
        `<p>Then: a pilot that paused a stock for five minutes after a 10% move in five minutes, and more objective rules for breaking trades.</p>` +
        `<p class="small">The LULD plan followed: a pilot from 31 May 2012, permanent since 11 April 2019.</p>`,
      "After the close, the exchanges and FINRA broke trades. The report counts over twenty thousand trades, five and a half million shares, at prices more than sixty percent away from their two forty value. Only trades more than sixty percent away were broken, and participants said the process was not transparent. Afterwards came a pilot that paused a stock for five minutes after a ten percent move in five minutes, and more objective rules for breaking trades. The limit up, limit down plan followed, as a pilot in May 2012, and it has been permanent since April 2019.",
    ),
    example(
      "24 August 2015: 1,278 pauses",
      `<p>The market opened sharply lower. That day <b>1,278</b> LULD halts hit 471 securities; 83% of the halts were in exchange-traded products. Most came in the first 45 minutes.</p>` +
        `<p>More than half of those securities paused more than once.</p>` +
        `<p>The market-wide breakers did not trigger: the S&amp;P 500 index did not fall 7%.</p>` +
        `<p class="small">SEC staff note, December 2015. Under the 2015 rules, bands also doubled from 9:30 to 9:45; the plan has changed since.</p>`,
      "The last case is the twenty fourth of August 2015. The SEC staff note counts one thousand, two hundred and seventy eight limit up, limit down halts, in four hundred and seventy one securities; eighty three percent of the halts were in exchange-traded products. Most came in the first forty five minutes, and more than half of those securities paused more than once. The market-wide breakers did not trigger, because the S and P five hundred index did not fall seven percent. These are the rules of 2015, which have since changed. Still: expect many pauses, and expect repeats.",
    ),

    questionSlide({
      id: "tc11-drop-own-limit",
      heading: "Their own limit",
      stem: "A desk plans to drop its own position limit, because the exchange's price bands and pauses will stop any runaway algo. What is the flaw?",
      options: [
        "They only work after the close",
        "They watch prices, not your holding",
        "They switch off in fast markets",
        "They apply only to market makers",
      ],
      answer: 1,
      why: "The exchange's automatic safeguards watch prices in the market: the bands, the pauses, the index. None of them knows your position or your loss, so your own limits stay.",
      say: "A desk plans to drop its own position limit, because the exchange's price bands and pauses will stop any runaway algo. What is the flaw? Tap the answer you think is right.",
      teaches: heading("Principle", "The last layer"),
    }),
    questionSlide({
      id: "tc11-top-band",
      heading: "The top band",
      stem: "ACME is a top-tier stock with a reference price of 50 dollars and a 5% band. What is the highest price at which it can trade?",
      options: ["$55.00", "$50.50", "$52.50", "$52.00"],
      answer: 2,
      why: "The band is 5% of the reference price either side: 5% of 50 dollars is 2.50, so the upper band is 52.50. Trades outside the bands are prevented.",
      say: "ACME is a top-tier stock with a reference price of fifty dollars and a five percent band. What is the highest price at which it can trade? Tap the answer you think is right.",
      teaches: heading("Rules", "Price bands for one stock"),
    }),
    questionSlide({
      id: "tc11-pause-clock",
      heading: "The pause clock",
      stem: "ACME's national best bid reaches its upper band at 9:40:00 and stays there, and nothing clears it. When does the pause start, and how long is it at first?",
      options: [
        "9:40:00, for 15 minutes",
        "9:45:00, for 5 minutes",
        "9:40:15, to the close",
        "9:40:15, for 5 minutes",
      ],
      answer: 3,
      why: "The stock is in a limit state at 9:40:00. If it is not out within 15 seconds, the primary exchange declares a pause: at 9:40:15, for five minutes, which may be extended by five more.",
      say: "ACME's national best bid reaches its upper band at nine forty exactly, and stays there, and nothing clears it. When does the pause start, and how long is it at first? Tap the answer you think is right.",
      teaches: heading("Rules", "Limit state, then a pause"),
    }),
    questionSlide({
      id: "tc11-bad-price",
      heading: "A bad price, inside the bands",
      stem: "In normal hours a bug sells ACME at 48 dollars off exchange, and the trade is reported to FINRA. The price bands are 47.50 to 52.50. Can the firm get the trade cancelled as clearly erroneous?",
      options: [
        "Yes, because it was a bug",
        "Yes, if the firm asks fast",
        "Yes, FINRA reviews every loss",
        "No, it is inside the bands",
      ],
      answer: 3,
      why: "The bands are 47.50 to 52.50, so 48 is inside them. In normal hours, a trade in an LULD stock is not reviewable under FINRA Rule 11892 unless it is on a short list, such as a trade outside the bands from a systems issue.",
      say: "In normal hours a bug sells ACME at forty eight dollars off exchange, and the trade is reported to FINRA. The price bands are forty seven fifty to fifty two fifty. Can the firm get the trade cancelled as clearly erroneous? Tap the answer you think is right.",
      teaches: heading("Rules", "When a trade is cancelled"),
    }),
    questionSlide({
      id: "tc11-only-stubs",
      heading: "Only stubs left",
      stem: "It is 6 May 2010, before price bands existed. The only bids left on a stock are stub quotes at one cent. A market sell order reaches the exchange. What happens?",
      options: [
        "It trades at one cent",
        "It waits for a better bid",
        "The exchange rejects it",
        "It trades at the last price",
      ],
      answer: 0,
      why: "A market order takes the best price available, whatever it is. The staff report says that if the only liquidity available is a stub quote, the market order will execute against that price.",
      say: "It is the sixth of May 2010, before price bands existed. The only bids left on a stock are stub quotes at one cent. A market sell order reaches the exchange. What happens? Tap the answer you think is right.",
      teaches: heading("Cases", "6 May 2010: stub quotes"),
    }),
  ],
};

export default deck;
