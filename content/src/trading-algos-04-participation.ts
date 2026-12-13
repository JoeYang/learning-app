import {
  env,
  hl,
  questionSlide,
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
 * Session 4 of the trading algorithms course: participation, trading a share of the volume that
 * actually trades. Principle: follow the volume, but volume is not liquidity. Rules: a rate with a
 * floor and a ceiling, what counts as volume, a price limit, a time limit, and a second signal.
 * Cases: ACME at ten percent, and the sell algorithm of 6 May 2010 in the CFTC and SEC staff
 * report. Every fact is in `trading-algos/sources-04-06.md`.
 */

const SOURCE_FC = `<span class="small">CFTC and SEC staff report on 6 May 2010, 30 September 2010</span>`;

const deck: DeckSource = {
  id: "trading-algos-04-participation",
  version: 1,
  title: "Participation: follow the volume",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 4 of 14. Trade a share of the volume that actually trades, with a limit on price and on time, because volume is not liquidity. The case is 6 May 2010. Incident facts are from the sources named.",
      "Welcome to session four of fourteen, on participation. We start with why an order should follow the volume that actually trades. Then come the rules for setting the rate, the price limit and the time limit. Then two cases: ACME, and the sell algorithm of the sixth of May, twenty ten. Five questions close the session.",
    ),

    principle(
      "Follow what trades",
      `<p>A schedule trades by a forecast. If the day differs, the schedule is wrong.</p>` +
        `<p>A ${hl("participation")} algorithm trades a fixed share of the volume that actually trades.</p>` +
        env(
          "example",
          "Suppose ACME, a made-up stock, trades 4,000,000 shares on a normal day, and we must buy 400,000: ten percent of it. Busy minutes get more of our order, quiet minutes less.",
          { number: 1 },
        ),
      "Session three's schedule trades by a forecast of the day. When the day does not follow the forecast, the schedule is wrong, and it keeps trading to the plan. Participation takes another road. It trades a fixed share of the volume that actually trades. Suppose ACME, a made-up stock, trades four million shares on a normal day, and we must buy four hundred thousand, a tenth of that. Trade ten percent of the volume, and busy minutes get more of our order, while quiet minutes get less. The market sets the pace.",
    ),
    principle(
      "Volume is not liquidity",
      `<p>${hl("Liquidity")}: orders waiting in the book that you can trade against now. Volume: what has already traded.</p>` +
        env(
          "warning",
          `“…especially in times of significant volatility, high trading volume is not necessarily a reliable indicator of market liquidity.”<br>${SOURCE_FC}`,
        ) +
        `<p>Our principle: follow the volume, never without a limit on price and time.</p>`,
      "But volume is not the same thing as liquidity. Liquidity is what you can trade right now at a fair price: the orders waiting in the book. Volume is what has already traded. On a calm day the two move together. In a storm they can come apart. The staffs of two American regulators, the CFTC and the SEC, wrote after the crash of the sixth of May, twenty ten, that high trading volume is not necessarily a reliable indicator of market liquidity. So our principle is this: follow the volume, but never without a limit on price and on time.",
    ),

    rule(
      "Rate, floor and ceiling",
      `<p>The ${hl("target rate")}: trade a set share of the volume since the order began. Ours: ten percent.</p>` +
        `<p>A <b>ceiling</b> is the most it may take: behind its plan, the rate rises toward it. A <b>floor</b> is the least: ahead of plan, the rate falls toward it.</p>` +
        `<p class="small">Suppose ceiling 20 percent, floor 5. When 10,000 shares trade in a minute, ours is 500 to 2,000.</p>`,
      "Here is how a participation algorithm is set up. First, a target rate: it trades a set share of the volume since the order started. In our example, ten percent. Around the target sit two more settings. A ceiling is the most it may take, and a floor is the least. When the order is behind its plan, the rate rises toward the ceiling. When it is ahead, the rate falls toward the floor. Suppose the ceiling is twenty percent and the floor five. In a minute when ten thousand shares trade, our share is between five hundred and two thousand.",
    ),
    rule(
      "Count volume one way",
      `<p>Decide what counts as volume, and write it down: your own trades, other venues, the closing auction.</p>` +
        table(
          1,
          "ACME at ten percent, counted two ways.",
          ["", "Others only", "Ours too"],
          [
            ["Done when others reach", "4,000,000", "3,600,000"],
            ["Bought at 3,600,000", "360,000", "400,000"],
          ],
        ) +
        `<p class="small">Ours too: one share in ten of all trades is ours, one for every nine of others'.</p>`,
      "Next, decide what counts as volume, and write it down. Does it include your own trades? Trades on other venues? The closing auction? The choice changes the speed. Take ACME at ten percent. If only other people's trades count, others must trade four million shares before we are done, and when they have traded three million six hundred thousand, we have bought three hundred sixty thousand. If our own trades count too, one share in ten of all trading is ours, and we are done when others reach three million six hundred thousand. Two desks can both say ten percent, and mean different things.",
    ),
    rule(
      "A price limit, always",
      `<p>Participation has no view on price. News can lift volume and price together.</p>` +
        `<p>So set a ${hl("limit price")}: never pay more than this. When the market runs through it, stop and wait.</p>` +
        `<p class="small">Suppose ACME arrived at 50.00, and the limit is 50.25. News sends the price to 50.60 and doubles the volume. No limit: we buy twice as fast. With it: we stop.</p>`,
      "A participation algorithm has no opinion about price. It follows volume, and news can lift volume and price together. So give it a limit price: never pay more than this. When the market runs through the limit, the algorithm stops and waits. Suppose ACME arrived at fifty dollars, and our limit is fifty dollars and twenty-five cents. News sends the price to fifty dollars and sixty cents, and the volume doubles. With no limit, we would buy twice as fast, at the worst prices. With the limit, we stop.",
    ),
    rule(
      "A time limit, always",
      `<p>Our guidance: a time limit has two sides.</p>` +
        `<p><b>Latest</b>: when the order must end, and what happens to shares not yet bought.</p>` +
        `<p><b>Earliest</b>: a speed limit. Suppose ACME trades about 10,000 shares a minute. If volume surges to ten times that, ten percent of it would finish all 400,000 in 40 minutes.</p>`,
      "A time limit has two sides, and our guidance is to set both. The latest end says when the order must stop, and what happens to the shares not yet bought: wait for tomorrow, or ask the portfolio manager. The earliest end is a speed limit. Suppose ACME trades about ten thousand shares a minute. If the volume surges to ten times that, ten percent of it is ten thousand shares a minute, and the whole order of four hundred thousand is done in forty minutes. A speed limit says: not faster than this, whatever the volume does.",
    ),
    rule(
      "Slow down when the book thins",
      `<p>Our guidance: watch a second signal beside volume.</p>` +
        `<p>The <b>spread</b> is the gap between the best bid and the best offer. The <b>depth</b> is the shares waiting at those prices.</p>` +
        `<p>Normal ACME: spread 2 cents, about 2,000 shares at each best price. Spread at 6 cents, or depth at 500: cut the rate, even if volume is high.</p>`,
      "Volume is one signal. Watch a second one: the look of the book. Our guidance is to read the spread, the gap between the best bid and the best offer, and the depth, the shares waiting at those prices. Normal ACME has a spread of two cents, and about two thousand shares at each best price. If the spread triples to six cents, or the depth falls to five hundred shares, cut the rate toward the floor, even when the volume is high. The book is telling you that the volume is not liquidity you can buy from.",
    ),

    example(
      "ACME at ten percent",
      table(
        2,
        "Thousands of shares: buy 400 at ten percent of others' volume.",
        ["Day", "Others trade", "Bought", "Left"],
        [
          ["Normal", "4,000", "400", "0"],
          ["Busy", "8,000", "400", "0"],
          ["Quiet", "2,000", "200", "200"],
        ],
      ) +
        `<p class="small">Busy: done by halfway, so the price limit matters. Quiet: half is left at the close, so the time limit decides.</p>`,
      "Now the cases, starting with ACME. We buy four hundred thousand at ten percent of other people's volume. On a normal day, others trade four million shares, and we are done at the close. On a busy day, others trade eight million, and we finish about halfway through the day. That is quick, which is why the price limit matters. On a quiet day, others trade two million, we buy only two hundred thousand, and half the order is left at the close. Participation follows the market, so it cannot promise a finish. That is the job of the time limit.",
    ),
    example(
      "6 May 2010: the order",
      `<p>At 2:32 p.m. a mutual fund complex began selling 75,000 E-Mini futures, “valued at approximately $4.1 billion”.</p>` +
        `<p>Its Sell Algorithm targeted “9% of the trading volume calculated over the previous minute, but without regard to price or time”.</p>` +
        `<p>It finished “in just 20 minutes”. Earlier, the first 75,000 took “more than 5 hours”.</p>` +
        SOURCE_FC,
      "A real case, from the staff report of the CFTC and the SEC, September twenty ten. On the sixth of May, at two thirty-two in the afternoon, a mutual fund complex began to sell seventy-five thousand E-Mini contracts, about four point one billion dollars. The E-Mini is a futures contract on the S and P five hundred index. It says the sell algorithm targeted nine percent of the previous minute's volume, without regard to price or time. It finished in just twenty minutes. Earlier, partly by hand and with algorithms that took price, time and volume into account, the first seventy-five thousand took more than five hours.",
    ),
    example(
      "6 May 2010: volume without new buyers",
      `<p>Fast traders (HFTs) traded nearly 140,000 contracts, “over 33% of the total trading volume”. The Sell Algorithm “responded to the increased volume by increasing the rate”.</p>` +
        `<p>Then, in 15 seconds, HFTs traded over 27,000 contracts, about 49 percent of the volume, “while buying only about 200 additional contracts net”: “hot-potato” volume.</p>` +
        SOURCE_FC,
      "Here is what the report says happened next. Between two forty-one and two forty-four, high-frequency traders, who trade huge numbers of contracts but keep small positions, traded nearly one hundred forty thousand contracts, over thirty-three percent of the volume. The sell algorithm responded to the increased volume by increasing its rate. Then, in fifteen seconds, those traders passed contracts back and forth: over twenty-seven thousand traded, about forty-nine percent of the volume, for only about two hundred net purchases. Volume had risen. New buyers had not. Buy-side depth fell to under one percent of its morning level.",
    ),

    questionSlide({
      id: "ta4-ceiling",
      heading: "Behind its plan",
      stem: "An ACME order is behind its plan. Target ten percent, ceiling twenty percent. This minute, 10,000 shares trade. The most we may buy this minute?",
      options: ["500", "1,000", "2,000", "10,000"],
      answer: 2,
      why: "Behind its plan, the rate rises toward the ceiling, and never past it. Twenty percent of 10,000 shares is 2,000.",
      say: "An ACME order is behind its plan. Target ten percent, ceiling twenty percent. This minute, ten thousand shares trade. What is the most we may buy this minute? Tap the answer you think is right.",
      teaches: heading("Rules", "Rate, floor and ceiling"),
    }),
    questionSlide({
      id: "ta4-count",
      heading: "Others only",
      stem: "Our rule: ten percent of OTHER people's trades only. Others have traded 3,000,000 ACME shares. How many have we bought?",
      options: ["30,000", "300,000", "333,333", "400,000"],
      answer: 1,
      why: "Counting others only, ten percent of 3,000,000 is 300,000. Had our own trades counted too, it would be 333,333, as one share in ten of all trades would be ours.",
      say: "Our rule: ten percent of other people's trades only. Others have traded three million ACME shares. How many have we bought? Tap the answer you think is right.",
      teaches: heading("Rules", "Count volume one way"),
    }),
    questionSlide({
      id: "ta4-limit",
      heading: "Through the limit",
      stem: "An ACME buy follows ten percent of volume, with a limit of 50.30. News lifts the price to 50.45 and triples the volume. What should it do?",
      options: [
        "Buy three times as fast, to finish early",
        "Keep buying at ten percent",
        "Raise its own limit to 50.45",
        "Stop, and wait",
      ],
      answer: 3,
      why: "A limit price means never pay more than this. At 50.45 the market is through the limit of 50.30, so the algorithm stops and waits. Tripled volume does not change that.",
      say: "An ACME buy follows ten percent of volume, with a limit of fifty dollars and thirty cents. News lifts the price to fifty dollars and forty-five cents, and triples the volume. What should it do? Tap the answer you think is right.",
      teaches: heading("Rules", "A price limit, always"),
    }),
    questionSlide({
      id: "ta4-quiet-day",
      heading: "A quieter day",
      stem: "Buy 400,000 ACME at ten percent of others' volume. On a quieter day, others trade only 3,000,000 shares by the close. How many are still unbought?",
      options: ["100,000", "None", "300,000", "400,000"],
      answer: 0,
      why: "Ten percent of 3,000,000 is 300,000, so 100,000 are left. Participation follows the volume, so a quieter day can leave the order unfinished. The time limit says what then.",
      say: "Buy four hundred thousand ACME at ten percent of others' volume. On a quieter day, others trade only three million shares by the close. How many are still unbought? Tap the answer you think is right.",
      teaches: heading("Cases", "ACME at ten percent"),
    }),
    questionSlide({
      id: "ta4-hot-potato",
      heading: "Volume, few new buyers",
      stem: "On 6 May 2010, in 15 seconds, HFTs traded over 27,000 contracts while buying only about 200 net. What does it show about an algorithm that speeds up as volume rises?",
      options: [
        "It is safe: more volume means more buyers",
        "It can sell faster with few new buyers",
        "It follows volume too slowly to matter",
      ],
      answer: 1,
      why: "About half the volume was HFTs passing the same contracts back and forth, not new buyers. An algorithm that raises its rate with volume can then sell faster into a market with no more demand.",
      say: "On the sixth of May, twenty ten, in fifteen seconds, high-frequency traders traded over twenty-seven thousand contracts while buying only about two hundred net. What does it show about an algorithm that speeds up as volume rises? Tap the answer you think is right.",
      teaches: heading("Cases", "6 May 2010: volume without new buyers"),
    }),
  ],
};

export default deck;
