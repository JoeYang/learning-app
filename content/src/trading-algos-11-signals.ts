import {
  code,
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
 * Session 11 of the Trading algorithms course: momentum and mean reversion. Principle: a signal
 * is a small edge taken many times; it decays, it has a capacity, and costs eat it first. Rules:
 * two opposite bets, the horizon, signal then size then limits, the edge per trade against the
 * cost per trade, the edge and the size. Cases: a moving-average rule (the session's one block
 * of pseudo-code), the same rule after costs, and a signal that too much money follows. No real
 * incident: every fact is common practice or our own story, in `trading-algos/sources-10-11.md`.
 */

/** The one block of pseudo-code of the session: a trend rule on daily closes. */
const MOVING_AVERAGE_RULE = `each day, after the close:
  fast = average(last 5 closes)
  slow = average(last 20 closes)
  if fast > slow:
    hold 10000 shares
  else:
    hold nothing`;

const deck: DeckSource = {
  id: "trading-algos-11-signals",
  version: 1,
  title: "Signals: momentum and mean reversion",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 11 of 14. A signal is a small edge taken many times: trend and bounce-back bets, how a signal becomes an order, and why costs eat the edge first. Its cases are the course's own.",
      "Welcome to session eleven of fourteen, on signals. A signal is a small edge, taken many times. We start with why it fades and why costs eat it first, then the two opposite bets, trend following and mean reversion, and how a signal becomes an order. A worked rule shows the arithmetic after costs, and the last case shows what happens when too much money follows a signal. Five questions close the session.",
    ),

    principle(
      "A small edge, many times",
      `<p>A ${hl("signal")} is a rule that turns data into a bet on where a price goes next. Its edge is small: right a little more often than wrong, or wins a little bigger than losses.</p>` +
        `<p>Suppose a rule wins 52 of every 100 trades, wins and losses the same size. Over 3 trades it can easily lose. Over 10,000 it should finish, on average, about 400 wins ahead.</p>`,
      "A signal is a rule that turns data into a bet on where a price goes next. Its edge is small. It may be right a little more often than wrong, or its wins may be a little bigger than its losses. Suppose a rule wins fifty two trades in every hundred, with wins and losses of the same size. Over three trades it can easily lose. Over ten thousand trades, it should finish about four hundred wins ahead, on average. So the edge shows only when you take it many times.",
    ),
    principle(
      "It fades, and costs come first",
      `<p><b>Decay</b>: others find the pattern, and their trading uses it up.</p>` +
        `<p><b>Capacity</b>: the more you trade, the more you move the price against yourself.</p>` +
        `<p><b>Cost</b>: the spread and fees come off every trade, before anything else.</p>` +
        `<p>${hl("A signal is a small edge taken many times; it decays, it has a capacity, and costs eat it first.")}</p>`,
      "Three things work against that edge. First, it decays. When other traders find the same pattern, their trading uses it up, so it fades. Second, it has a capacity. The more you trade, the more you move the price against yourself, as session one showed. Third, costs eat it first. Every trade pays the spread and fees, and they come straight out of the edge, before anything else does. So the principle: a signal is a small edge taken many times. It decays, it has a capacity, and costs eat it first.",
    ),

    rule(
      "Two opposite bets",
      `<p>${hl("Trend following")} (also called momentum) bets that a move goes on: the price rose, so buy.</p>` +
        `<p>${hl("Mean reversion")} bets that a move reverses: the price rose, so it is too high, so sell, expecting it to fall back toward its average.</p>` +
        `<p>Opposite bets on the same facts. Each can be right, in different markets and at different times.</p>`,
      "Signals come in two opposite families. Trend following, also called momentum, bets that a move goes on. A price has risen, so you buy it, because it is likely to keep rising. Mean reversion bets that a move reverses. A price has risen, so it looks too high, and you sell it, because it is likely to fall back toward its average. These are opposite bets on the same facts. Both can be right, in different markets and at different times, so you need to know which one your signal is before you trade it.",
    ),
    rule(
      "The horizon decides",
      `<p>A signal has a ${hl("horizon")}: how long you expect the bet to take, from seconds to months.</p>` +
        `<p>Suppose ACME, a made-up stock, tends to bounce back within an hour, yet trends over the next few months. Both can be true. They are two different signals.</p>` +
        `<p>Test a signal at the horizon you will trade it.</p>`,
      "Every signal has a horizon: how long you expect the bet to take. It may be seconds, or hours, or months. The same price can behave differently at different horizons. Suppose ACME, which is a made up stock, tends to bounce back within an hour, yet trends over the next few months. Both can be true, and they are two different signals. So test a signal at the horizon you will actually trade it. A rule that works over months tells you nothing about what happens over minutes.",
    ),
    rule(
      "Signal, size, limits",
      `<p>Our guidance: keep three steps apart.</p>` +
        steps([
          "Signal: which way, and how strongly",
          "Size: how many shares for that strength",
          "Limits: the most you will hold, the worst price you will accept",
        ]) +
        `<p>A good signal with no size rule trades too much. With no limits, it may trade at any price.</p>`,
      "A signal alone is not an order. Three steps turn it into one, and our guidance is to keep them apart. First, the signal: which way, and how strongly. Second, the size: how many shares that strength is worth. A weak signal gets a small position, and a strong one a larger one. Third, the limits: the most you will hold, and the worst price you will accept on the way in. Mixing the steps makes a rule hard to test. With no size rule, a good signal trades too much. With no limits, it may trade at any price.",
    ),
    rule(
      "Edge must beat cost",
      `<p>Every trade has an edge, what you expect to make, and a cost: the spread, fees, and your impact on the price.</p>` +
        `<p>${hl("Trade only when the edge per trade beats the cost per trade.")}</p>` +
        `<p>Suppose a rule expects 5 cents a share. A round trip, a buy and its sale, worked over the day, costs 3 in ACME: 2 for the spread, 1 for fees and impact. You keep 2.</p>`,
      "Here is the rule that matters most. Every trade has an edge, which is what you expect to make, and a cost, which is what it takes: the spread, the fees, and your own impact on the price. Trade only when the edge per trade beats the cost per trade. Suppose a rule expects five cents a share on each trade. A round trip, which is a buy and the sale that ends it, worked over the day, costs three cents in ACME: two for the spread, one for fees and impact. You keep two cents.",
    ),
    rule(
      "Watch the edge and the size",
      `<p>Measure the edge per trade after costs, again and again. If it nears the cost, trade less.</p>` +
        `<p>Suppose the edge is 5 cents a share. At 10,000 shares costs are 3. At 40,000, your impact lifts them to 5: you keep nothing. That size is the ${hl("capacity")}.</p>` +
        `<p>Profit is what you keep a share times the shares, so it peaks before capacity. Stop well short of it.</p>`,
      "Last, keep watching the edge. Measure the edge per trade after costs, again and again. If it nears the cost, trade less, or stop, because trading a fading signal harder only pays the costs more often. Size has a limit too. Suppose the edge is five cents a share. At ten thousand shares, costs are three cents. At forty thousand, your own impact lifts them to five, and you keep nothing. That size is the signal's capacity. Profit is what you keep a share times the shares, so it peaks before capacity. Stop well short of it.",
    ),

    example(
      "A moving-average rule",
      `<p>A trend rule on ACME's daily closes. A moving average is the average of the last few closes, recomputed each day.</p>` +
        code(MOVING_AVERAGE_RULE) +
        `<p>Fast above slow means the price has been rising: the rule bets it goes on.</p>`,
      "Now a rule you could actually run: a moving average rule, on ACME's daily closing prices. A moving average is the average of the last few closes, recomputed each day. The rule keeps two: a fast one over the last five days, and a slow one over the last twenty. When the fast average is above the slow one, the price has been rising lately, so the rule holds ten thousand shares. Otherwise it holds nothing. This is trend following, in a few lines. Notice that cost appears nowhere in it. That comes next.",
    ),
    example(
      "The same rule, after costs",
      `<p>Suppose on past data the slow rule made 6 cents a share per round trip, 10 trips a year, on 10,000 shares. A faster version makes 3 cents, 100 trips a year. A round trip costs 3 cents.</p>` +
        table(
          1,
          "A year of each rule.",
          ["", "Slow", "Fast"],
          [
            ["Before costs", "$6,000", "$30,000"],
            ["Costs", "$3,000", "$30,000"],
            ["After costs", "$3,000", "$0"],
          ],
        ) +
        `<p>The fast rule looks 5 times better, and earns nothing.</p>`,
      "Now the same rule after costs. Suppose that on past data, the rule with five and twenty day averages, the slow rule, made six cents a share on each round trip, ten times a year. A faster version, with shorter averages, trades a hundred times a year, but makes only three cents each time. A round trip costs three cents. Before costs, the fast rule looks five times better: thirty thousand dollars against six thousand, on ten thousand shares. After costs, the slow rule keeps three thousand dollars, and the fast rule keeps nothing.",
    ),
    example(
      "When too much money follows",
      `<p>Suppose the slow rule becomes known. More firms buy when the averages cross, so the price has moved first and the edge per round trip falls. Costs stay at 3 cents.</p>` +
        table(
          2,
          "Per round trip, as others copy the slow rule.",
          ["Year", "Edge", "You keep"],
          [
            ["1", "6 cents", "3 cents"],
            ["2", "4 cents", "1 cent"],
            ["3", "3 cents", "0"],
          ],
        ) +
        `<p>In year 3 it still points the right way, but no longer pays.</p>`,
      "The last case: a signal that stops working when too much money follows it. Suppose word of the slow rule spreads. More firms buy when the averages cross, so the price has already moved before your order arrives, and the edge per round trip falls. In year one it is six cents, in year two four, in year three three. With a cost of three cents a round trip, you keep three cents, then one, then nothing. In year three the rule still points the right way, but no longer pays. Costs ate the edge before the edge reached zero.",
    ),

    questionSlide({
      id: "ta11-opposite-bets",
      heading: "Same stock, opposite bets",
      stem: "A trend-following rule and a mean-reversion rule watch one stock, and each reads a rise as its signal. The stock rises 4 percent today. What do they do?",
      options: [
        "Both buy",
        "Both sell",
        "Trend buys, reversion sells",
        "Reversion buys, and trend sells",
      ],
      answer: 2,
      why: "Trend following bets that the move goes on, so it buys the rise. Mean reversion bets that the move reverses, so it sells what rose, expecting a fall back toward the average.",
      say: "A trend following rule and a mean reversion rule watch one stock, and each reads a rise as its signal. The stock rises four percent today. What do they do? Tap the answer you think is right.",
      teaches: heading("Rules", "Two opposite bets"),
    }),
    questionSlide({
      id: "ta11-strong-signal",
      heading: "Always 10,000",
      stem: "A rule buys a fixed 10,000 ACME on every buy signal, weak or strong. Which of the three steps does it lack?",
      options: ["Size", "Signal", "Limits"],
      answer: 0,
      why: "A fixed 10,000 ignores how strong the signal is. The size step turns strength into a number of shares: more for a strong signal, fewer for a weak one. The signal step only says which way and how strongly.",
      say: "A rule buys a fixed ten thousand ACME on every buy signal, weak or strong. Which of the three steps does it lack? Tap the answer you think is right.",
      teaches: heading("Rules", "Signal, size, limits"),
    }),
    questionSlide({
      id: "ta11-after-costs",
      heading: "A year, after costs",
      stem: "A rule earns 4 cents a share on each round trip, before costs. It makes 50 round trips a year, on 10,000 shares. A round trip costs 3 cents a share. What does it keep in a year?",
      options: ["$20,000", "$5,000", "$15,000", "Nothing"],
      answer: 1,
      why: "Before costs: 50 round trips at 4 cents on 10,000 shares is $20,000. Costs: 50 round trips at 3 cents on 10,000 shares is $15,000. It keeps $5,000, which is 1 cent a share a round trip.",
      say: "A rule earns four cents a share on each round trip, before costs. It makes fifty round trips a year, on ten thousand shares. A round trip costs three cents a share. What does it keep in a year? Tap the answer you think is right.",
      teaches: heading("Cases", "The same rule, after costs"),
    }),
    questionSlide({
      id: "ta11-crowded-signal",
      heading: "Copied by others",
      stem: "As other firms copy a rule, its edge before costs falls to 3 cents a round trip. A round trip costs 3 cents. Which is true?",
      options: [
        "It keeps 3 cents a round trip",
        "It keeps 6 cents a round trip",
        "Its edge before costs is gone",
        "It pays nothing after costs",
      ],
      answer: 3,
      why: "The edge before costs is still 3 cents, so the rule still points the right way on average. But the 3 cent round trip cost takes all of it. A signal can stop paying while it still works.",
      say: "As other firms copy a rule, its edge before costs falls to three cents a round trip. A round trip costs three cents. Which is true? Tap the answer you think is right.",
      teaches: heading("Cases", "When too much money follows"),
    }),
    questionSlide({
      id: "ta11-capacity",
      heading: "How big?",
      stem: "A rule's edge is 5 cents a share. Costs are 3 cents at 10,000 shares, 4 at 30,000, and 6 at 50,000. Which of these sizes earns the most?",
      options: ["50,000 shares", "10,000 shares", "30,000 shares"],
      answer: 2,
      why: "Profit is what you keep a share times the shares. At 10,000 shares: 2 cents, $200. At 30,000: 1 cent, $300. At 50,000: it loses 1 cent a share, $500. Profit peaks before capacity.",
      say: "A rule's edge is five cents a share. Costs are three cents at ten thousand shares, four at thirty thousand, and six at fifty thousand. Which of these sizes earns the most? Tap the answer you think is right.",
      teaches: heading("Rules", "Watch the edge and the size"),
    }),
  ],
};

export default deck;
