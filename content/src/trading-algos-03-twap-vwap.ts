import {
  env,
  figure,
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
 * Session 3 of the Trading algorithms course: TWAP and VWAP. Principle: with no view on price,
 * hide in the crowd and trade when everyone else trades. Rules: TWAP, the volume curve, the VWAP
 * number, the closing auction, bands, and randomising. Cases: ACME's day in slices, a news day on
 * which the curve is wrong, and a predictable slicer. Every fact is in
 * `trading-algos/sources-01-03.md`: all of it is common practice or the course's own numbers.
 */

/** ACME's usual day, in thousands of shares for each tenth of the day. It adds up to 4,000. */
const VOLUME: readonly number[] = [
  640, 400, 320, 280, 240, 240, 280, 320, 400, 880,
];

/** One bar for each tenth, to scale; the last one holds the closing auction. */
const BARS = VOLUME.map((thousands, i) => {
  const height = Math.round((thousands * 100) / 880);
  const x = 4 + i * 36;
  const top = 118 - height;
  return (
    `<rect class="part${i === VOLUME.length - 1 ? " on" : ""}" x="${String(x)}" y="${String(top)}" width="28" height="${String(height)}"/>` +
    `<text x="${String(x + 14)}" y="${String(top - 4)}" text-anchor="middle">${String(thousands)}</text>` +
    `<text x="${String(x + 14)}" y="136" text-anchor="middle">${String(i + 1)}</text>`
  );
}).join("\n");

const CURVE = `<svg viewBox="0 0 360 156" width="360" role="img" aria-label="Bars for the ten tenths of ACME's day, in thousands of shares: 640, 400, 320, 280, 240, 240, 280, 320, 400 and 880. Busy at the open, quiet in the middle, busiest at the close.">
<line class="line" x1="2" y1="118" x2="358" y2="118"/>
${BARS}
<text x="180" y="154" text-anchor="middle">tenth of the day</text>
</svg>`;

const deck: DeckSource = {
  id: "trading-algos-03-twap-vwap",
  version: 1,
  title: "TWAP and VWAP: trade on a schedule",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 3 of 14. With no view on price, trade when everyone else trades: slicing an order by the clock, and by the day's volume. Its cases are the course's own.",
      "Welcome to session three of fourteen. Now we start working a big order. This session covers the simplest idea in the field: when you have no view on where the price is going, trade on a schedule that follows the market's own rhythm. That means TWAP and VWAP. First the principle, then six rules, then three cases. Five questions close the session.",
    ),

    principle(
      "No view, no reason to stand out",
      `<p>Suppose the manager has no view on where ACME, our made-up stock, goes next. Then the desk's one job is to buy without leaving a mark.</p>` +
        `<p>Buying in a burst, in a quiet moment, is easy to see and moves the price. The same shares bought in a busy moment hide among everyone else's trades.</p>`,
      "Suppose the portfolio manager has no view on where ACME, our made-up stock, goes next. Then the desk has one job: buy the shares without leaving a mark. The market is not equally busy all day. A burst of buying in a quiet moment is easy to see, and it pushes the price. The same shares bought in a busy moment are lost among everyone else's trades. So the question becomes: when is everyone else trading?",
    ),
    principle(
      "Hide in the crowd",
      `<p>If your order looks like a normal share of the day's trading, the market does not read it as news.</p>` +
        `<p>${hl("With no view on price, trade when everyone else trades.")}</p>` +
        `<p>The goal changes too: not to beat the market, but to pay what the crowd paid, the day's average price.</p>`,
      "The answer gives us the principle. If your order looks like a normal share of the day's trading, the market does not read it as news. So with no view on price, trade when everyone else trades. The goal changes, too. You stop trying to beat the market, and try to pay what the crowd paid: the day's average price. Two schedules follow from that idea. One slices the day by the clock, and the other slices it by the volume.",
    ),

    rule(
      "TWAP: equal slices of time",
      `<p>A ${hl("TWAP")} algorithm cuts the order into equal slices and sends one at each step of the clock.</p>` +
        `<p>ACME: ten slices of 40,000 shares, one in each tenth of the day.</p>` +
        `<p>It needs no forecast, and it ignores how busy the market is. TWAP stands for time-weighted average price.</p>`,
      "The simplest schedule slices time. A TWAP algorithm, short for time-weighted average price, cuts the order into equal slices and sends one at each step of the clock. For ACME, that is ten slices of 40,000 shares, one in each tenth of the day. It needs no forecast, and it ignores how busy the market is. That is its strength, because it is simple and steady. It is also its weakness, because it buys as much in the quiet middle as in the busy open.",
    ),
    rule(
      "The volume curve",
      `<p>Trading is not even. On most equity markets it is busy at the open, quiet in the middle, busy at the close.</p>` +
        figure(
          CURVE,
          1,
          "Suppose ACME's usual day: thousands of shares in each tenth. The last tenth holds the closing auction.",
        ) +
        `<p>A forecast of this shape is the ${hl("volume curve")}.</p>`,
      "Trading is not even through the day. On most equity markets it is busy at the open, quiet in the middle, and busy at the close. Here is a made-up curve for ACME, in thousands of shares for each tenth of the day. The first tenth trades 640 thousand, the fifth only 240 thousand, and the last 880 thousand, because it holds the closing auction. A forecast of this shape is called the volume curve, and it is what a VWAP algorithm follows.",
    ),
    rule(
      "What the VWAP number is",
      `<p><b>VWAP</b>: the volume-weighted average price, the money traded divided by the shares traded.</p>` +
        env(
          "example",
          "Suppose 1,000 shares trade at 50.00 and 3,000 at 50.20. Money: $200,600. Shares: 4,000. VWAP: 50.15. A plain average of the prices, 50.10, ignores the weights.",
          { number: 1 },
        ) +
        `<p>A VWAP algorithm buys in proportion to the volume curve.</p>`,
      "VWAP is the volume-weighted average price: the money traded, divided by the shares traded. Take an example. Suppose 1,000 shares trade at 50.00, and 3,000 trade at 50.20. The money is 50,000 plus 150,600, which is 200,600 dollars, over 4,000 shares. The VWAP is 50.15. A plain average of the two prices would say 50.10, but it ignores that three times as many shares traded at 50.20. A VWAP algorithm buys in proportion to the volume curve, so its own average price lands near this number.",
    ),
    rule(
      "The close is one big trade",
      `<p>On most equity markets the day ends with an ${hl("auction")}: orders are collected, and the matching ones all trade at one price.</p>` +
        `<p>Suppose ACME's closing auction trades 400,000 shares in one go: its biggest single trade.</p>` +
        `<p>A <b>market-on-close</b> order trades only there. A VWAP algorithm counts the auction in its curve.</p>`,
      "On most equity markets, the day ends with an auction. Orders are collected, and then every matched order trades at one price: the price at which the most shares change hands. Suppose ACME's closing auction trades 400,000 shares, a tenth of the day, in one go. It is the biggest single trade of the day. A market-on-close order takes part only in that auction, at that one price. A VWAP algorithm counts the auction in its curve, and decides how much of the order to send into it.",
    ),
    rule(
      "Bands: ahead or behind",
      `<p>A schedule is a plan, not a promise.</p>` +
        `<p>Suppose the VWAP plan says 188,000 shares done by midday, with a band of 10,000 either side. The desk has bought 170,000: 18,000 behind, outside the band. The algorithm speeds up until it is back inside. Ahead of the band, it slows down.</p>`,
      "A schedule is a plan, not a promise. The market may give you less, or more, than the plan wants. So the algorithm works inside a band. Suppose a VWAP plan says 188,000 shares should be done by midday, a tenth of the 1,880,000 shares the curve expects by midday, with a band of 10,000 either side. The desk has bought 170,000. That is 18,000 behind, outside the band, so the algorithm speeds up until it is back inside. If it were ahead of the band, it would slow down.",
    ),
    rule(
      "Randomise, or be seen",
      `<p>Equal slices at exact times leave a pattern. Others can see it, and trade ahead of it.</p>` +
        `<p>So an algorithm ${hl("randomises")}: it varies each slice's size, and the gaps between sends, around the plan. The total does not change.</p>`,
      "A schedule has one more weakness: it can be seen. Equal slices at exact times leave a pattern, and other traders can spot it and trade ahead of it. So an algorithm randomises. It varies the size of each slice, and the gap between sends, around the plan. The total does not change, and neither does the average pace. Only the pattern does. Randomness costs nothing in the plan, and it makes the pattern harder to see.",
    ),

    example(
      "ACME's day, in slices",
      `<p>ACME's day: the market trades 4,000,000 shares, the order 400,000.</p>` +
        table(
          1,
          "Thousands of shares in some tenths of the day.",
          ["Tenth", "Market", "TWAP", "VWAP"],
          [
            ["1st", "640", "40", "64"],
            ["5th", "240", "40", "24"],
            ["10th", "880", "40", "88"],
          ],
        ) +
        `<p>TWAP is one share in six of the market in the quiet fifth tenth, one in sixteen in the first. VWAP is one in ten in every tenth, when the day follows the curve.</p>`,
      "Now the cases. Here is ACME's day cut into tenths. The market trades 640,000 shares in the first tenth, 240,000 in the fifth, and 880,000 in the last. TWAP buys 40,000 in every tenth. That is one share in six of the market's trading in the quiet fifth tenth, but one in sixteen in the busy first. VWAP buys 64,000, 24,000 and 88,000. That is one share in ten of the market in every tenth, if the day follows the curve. Across all ten tenths, the VWAP slices add up to the 400,000 shares.",
    ),
    example(
      "A news day: the curve is wrong",
      `<p>Suppose good news lifts ACME on the open. The first tenth trades 2,000,000 shares at 50.50 on average, the rest of the day 2,000,000 at 51.00. The day's VWAP: 50.75.</p>` +
        `<p>The usual curve buys 64,000 in the first tenth, 336,000 later: average 50.92. That is 17 cents above VWAP, $68,000.</p>` +
        `<p>The forecast was wrong.</p>`,
      "A news day shows the weakness of a curve. Suppose good news lifts ACME on the open. The first tenth trades 2,000,000 shares at an average of 50.50, and the rest of the day trades 2,000,000 at 51.00, so the day's VWAP is 50.75. The plan used the usual curve: only 64,000 shares in the first tenth, and 336,000 later. It pays an average of 50.92, seventeen cents above VWAP, which is 68,000 dollars. The curve was a forecast, and the forecast was wrong. Session four follows the real volume instead.",
    ),
    example(
      "A slicer that is traded against",
      `<p>Suppose a TWAP sends exactly 1,000 ACME shares at the start of every minute, and a fast trader spots it.</p>` +
        `<p>Say the book is thin: 1,000 offered at 50.01, none at 50.02. Just before each send, the trader takes the 1,000 and offers them at 50.02. The algorithm's buy takes them: $10 a minute.</p>` +
        `<p>On 400,000 shares, $4,000. Random sizes and gaps make the pattern harder to see.</p>`,
      "Last, a schedule that is traded against. Suppose a TWAP sends exactly 1,000 ACME shares at the start of every minute, and a fast trader spots the pattern. Say the book is thin: 1,000 shares offered at 50.01, and none at 50.02. Just before each send, the trader takes those 1,000 and offers them at 50.02. The algorithm's buy then takes them. That is one cent a share, ten dollars a minute, and on 400,000 shares, 4,000 dollars. Random sizes and gaps, say between 500 and 1,500 shares, make the pattern harder to see.",
    ),

    questionSlide({
      id: "ta3-quiet-middle",
      heading: "The quiet middle",
      stem: "The desk has no view on ACME's price. A trader suggests buying the whole order in the quiet middle of the day, when few others compete for shares. What does the principle say?",
      options: [
        "Do it: with few others trading, you get a better price",
        "Do not: in a quiet market, your order stands out",
        "Do it: a quiet market moves less, so impact is lower",
      ],
      answer: 1,
      why: "With no view on price, trade when everyone else trades. In a quiet moment the same shares are a bigger part of the market's trading, so they stand out and push the price.",
      say: "The desk has no view on ACME's price. A trader suggests buying the whole order in the quiet middle of the day, when few others compete for shares. What does the principle say? Tap the answer you think is right.",
      teaches: heading("Principle", "Hide in the crowd"),
    }),
    questionSlide({
      id: "ta3-vwap-number",
      heading: "Compute the VWAP",
      stem: "In ACME, 1,000 shares trade at 50.00 and 4,000 shares trade at 50.50. What is the VWAP?",
      options: ["50.10", "50.25", "50.40", "50.50"],
      answer: 2,
      why: "Money: $50,000 plus $202,000 is $252,000, over 5,000 shares: 50.40. The plain average of the two prices, 50.25, ignores that four times as many shares traded at 50.50.",
      say: "In ACME, 1,000 shares trade at 50.00 and 4,000 shares trade at 50.50. What is the VWAP? Tap the answer you think is right.",
      teaches: heading("Rules", "What the VWAP number is"),
    }),
    questionSlide({
      id: "ta3-auction-price",
      heading: "One auction, one price",
      stem: "ACME's closing auction trades at 50.02. Your market-on-close buy of 20,000 shares and another firm's market-on-close buy of 30,000 shares both fill. At what price does each trade?",
      options: [
        "Both at 50.02",
        "Yours at 50.02, theirs a cent higher",
        "Each at the price when it was sent",
        "Both at the day's VWAP",
      ],
      answer: 0,
      why: "An auction collects orders and trades them all at one price. Every order that fills in it gets the auction price, whatever its size, and whenever it was sent.",
      say: "ACME's closing auction trades at 50.02. Your market-on-close buy of 20,000 shares and another firm's market-on-close buy of 30,000 shares both fill. At what price does each trade? Tap the answer you think is right.",
      teaches: heading("Rules", "The close is one big trade"),
    }),
    questionSlide({
      id: "ta3-news-day",
      heading: "News on the open",
      stem: "ACME climbs during the first tenth, then holds the higher price. Half the day's volume trades in that tenth. A VWAP plan built on the usual curve buys only 64,000 shares in it. What follows?",
      options: [
        "It tracks VWAP just as well",
        "It stops after the first tenth",
        "Too much early, so it pays below VWAP",
        "Too little early, so above VWAP",
      ],
      answer: 3,
      why: "The plan buys its usual share early, when the market traded far more, and leaves most of the order for later at the higher price. So it pays above VWAP, as in the 50.92 against 50.75 of the case.",
      say: "ACME climbs during the first tenth, then holds the higher price. Half the day's volume trades in that tenth. A VWAP plan built on the usual curve buys only 64,000 shares in it. What follows? Tap the answer you think is right.",
      teaches: heading("Cases", "A news day: the curve is wrong"),
    }),
    questionSlide({
      id: "ta3-vary-the-sends",
      heading: "A trader ahead of you",
      stem: "A TWAP sends exactly 1,000 shares at the start of every minute, and a fast trader buys just ahead of each send. Which change helps most?",
      options: [
        "Send 1,000 every ten seconds",
        "Vary each size and gap",
        "Send 2,000 every two minutes",
        "Use a wider band",
      ],
      answer: 1,
      why: "The trouble is the pattern. Faster or bigger sends at exact times are still a pattern. Varying each size and gap around the plan keeps the total and hides the pattern.",
      say: "A TWAP sends exactly 1,000 shares at the start of every minute, and a fast trader buys just ahead of each send. Which change helps most? Tap the answer you think is right.",
      teaches: heading("Rules", "Randomise, or be seen"),
    }),
  ],
};

export default deck;
