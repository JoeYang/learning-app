import {
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  MANDATE,
  aud,
  drawdownAction,
  gainToRecover,
  largestLong,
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

/**
 * Session 3 of the buy-side desk course: the mandate, rules before trades. Principle: written
 * limits let a firm hand capital to someone it cannot watch. Rules: what a mandate covers, the
 * three tiers, the loss limits, why they are tight, and what that means for volatility. Cases:
 * the mandate of the A$10m practice book. The practice book's numbers come from
 * `buy-side-desk/book.ts`, and every fact is in `buy-side-desk/sources.md`.
 */

/** A share as "7.5%". */
const percent = (share: number) =>
  `${String(Number((share * 100).toFixed(1)))}%`;
/** A share of the practice book's capital, in dollars. */
const money = (share: number) => aud(MANDATE.capital * share);

/** A limit with its amount in small print under it, to fit a phone. */
const limit = (name: string, text: string, note: string) => [
  name,
  `${text}<br><span class="small">${note}</span>`,
];

// The two new questions: made-up numbers, and the book computes what follows.
const PEAK = 10_800_000;
const NOW = 10_200_000;
const ACTIONS = {
  none: "Nothing: it is still above its starting capital",
  flag: "Write down why, and keep the positions",
  cut: "Halve every position",
  stop: "Close everything and review",
} as const;
const action = drawdownAction(PEAK, NOW);
const DAILY = 2_000_000;
const largest = largestLong(DAILY);

const deck: DeckSource = {
  id: "buy-side-desk-03-the-mandate",
  version: 1,
  title: "The mandate: rules before trades",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session three of fifteen. A professional book has its limits in writing before it trades: what, how big, and how much may be lost.",
      "Welcome to session three of fifteen: the mandate, or rules before trades. Before a single order leaves the desk, the book has a written list of what it may do. First the principle, then the rules, then the mandate of a practice book, limit by limit. Five questions close the session.",
    ),

    principle(
      "Written limits first",
      `<p>A professional book puts its limits ${hl("in writing before it trades")}: what it may trade, in what size, and how much it may lose.</p>` +
        `<p>With limits, a firm can give money to a person without watching every minute of their work.</p>`,
      "Here is the principle. A professional book writes its limits down before it starts. They say what it may trade, in what size, and how much it may lose. Why? A firm cannot stand behind every manager all day. Limits are what make it possible to give someone capital anyway.",
    ),

    rule(
      "What a mandate covers",
      steps([
        "What may be traded: the universe and instruments",
        "Borrowing, and exposure to the market",
        "Size limits: a single name, a whole sector",
        "How liquid positions must be",
        "Loss limits",
      ]) + `<p>Each limit is a ${hl("number a system can check")}.</p>`,
      "A mandate covers five areas. First, the universe: which names and which instruments may be traded at all. Second, leverage and market exposure: how much borrowing, and how much the book leans on the market. Third, how much may sit in one name or one sector. Fourth, how easy the positions must be to sell. Fifth, how much may be lost. Each limit is a number, so that a system can check it.",
    ),
    rule(
      "Three tiers",
      table(
        1,
        "One firm's limits, as reported.",
        ["Tier", "What going past it takes"],
        [
          ["Flag", "It starts a conversation"],
          ["Guideline", "Give a reason, get it signed off"],
          ["Hard limit", "Not possible: it cannot be crossed"],
        ],
      ) +
        `<p class="small">Source: an industry article on the risk disclosure that Point72's European arm made public. Read secondhand, so treat the detail as reported.</p>`,
      "Not every limit bites in the same way. The European arm of the firm Point seventy-two published a risk disclosure with three tiers, as an industry article tells it. A flag starts a conversation. A guideline can be passed, but only if you explain why and someone signs it off. A hard limit cannot be crossed at all. This was read secondhand, so treat the detail as reported.",
    ),
    rule(
      "Loss limits are the hardest",
      `<p>Industry writing reports this at one large pod shop:</p>` +
        steps([
          "A book 5% below its peak has its capital cut in half",
          "At 7.5% below, the book is closed",
        ]) +
        `<p class="small">Source: Net Interest, 2023 (read secondhand).</p>` +
        `<p>Other accounts put a new manager's line near 10%.</p>`,
      "Loss limits are the hardest of all. A drawdown is the fall from the highest value the book has reached. Industry writing reports that at one large pod shop, a book five percent below its peak has its capital cut in half. At seven and a half percent, it is closed. The source is Net Interest, in twenty twenty-three, read secondhand. Other accounts give a new manager a line near ten percent.",
    ),
    rule(
      "Why so tight",
      `<p><b>Borrowing.</b> A platform borrows heavily, so what it holds is worth several times what investors put in. Each book loses a little, and the investors lose a lot.</p>` +
        `<p class="small">This is general industry knowledge. No current figure was found at a primary source.</p>` +
        `<p><b>Losses are not symmetric.</b> Winning back a loss takes a larger gain.</p>`,
      "Why so tight? There are two reasons. The first is borrowing. A platform runs with a lot of borrowed money, so all the positions added up come to several times what the investors put in. So when each book loses a little, the investors lose a lot. This is general industry knowledge. No current figure was found at a primary source. The second reason is that losses are not symmetric. Winning back a loss takes a larger gain than the loss was.",
    ),
    rule(
      "The way back is longer",
      table(
        2,
        "The deeper the fall, the steeper the climb.",
        ["Fall from the top", "Climb back"],
        [0.05, 0.1, 0.2, 0.33, 0.5].map((fall) => [
          percent(fall),
          percent(gainToRecover(fall)),
        ]),
      ),
      "Here is the second reason in numbers. Lose five percent, and you need five point three percent to get back. Lose ten, and you need eleven point one. Lose twenty, and you need twenty-five. Lose thirty-three, and you need forty-nine point three. Lose half, and you must double what is left: a gain of one hundred percent.",
    ),
    rule(
      "A loss limit is a volatility limit",
      `<p>Man Group research (Harvey and co-authors): a manager with real skill, Sharpe 0.5, volatility 10%, over 10 years:</p>` +
        steps([
          "97% chance of a 10% drawdown",
          "43% chance of a 20% drawdown",
        ]) +
        `<p>So a book with a 5% stop must run near ${hl("4% to 6% volatility")}, roughly: hedged, many small positions.</p>` +
        `<p>At 15%, ordinary ups and downs would set it off within months, skill or no skill.</p>` +
        `<p class="small">Sharpe: session 10.</p>`,
      "So a loss limit is really a limit on volatility, on how widely the book swings. Research by Man Group, by Harvey and co-authors, took a manager with real skill: a Sharpe ratio of nought point five, and ten percent volatility. Within ten years, the chance of a ten percent drawdown at some point is still ninety-seven percent. The chance of a twenty percent one is forty-three percent. So a book with a five percent stop cannot run at ten percent volatility. It must run at something like four to six percent, hedged, with many small positions. That is how pods are built. At fifteen percent, ordinary ups and downs would set the stop off within months, however good the manager. The stop has to fit the volatility.",
    ),

    example(
      "The practice book",
      table(
        3,
        `The book: ${aud(MANDATE.capital)}, all paper.`,
        ["Rule", "Limit"],
        [
          ["Universe", "Shares in the S&amp;P/ASX 200"],
          ["Hedge", "SPI 200 index futures"],
          limit(
            "Gross exposure",
            `At most ${percent(MANDATE.grossMax)} of capital`,
            `${money(MANDATE.grossMax)}: all positions added up`,
          ),
          limit(
            "Net exposure",
            `Within ±${percent(MANDATE.netMax)} of capital`,
            `${money(MANDATE.netMax)} either way, adjusted for beta`,
          ),
        ],
      ) + `<p class="small">Beta: session 1.</p>`,
      "Now the case: the mandate of a practice book of ten million Australian dollars, all of it on paper. It may trade shares in the S and P, A S X two hundred, and it may use S P I two hundred index futures to hedge. Gross exposure, all positions added up, is at most two hundred percent of capital: twenty million. Net exposure, adjusted for beta, stays within ten percent either way: one million.",
    ),
    example(
      "Size, liquidity and daily risk",
      table(
        4,
        "Every limit must hold at once.",
        ["Rule", "Limit"],
        [
          limit(
            "One long",
            `At most ${percent(MANDATE.longMax)} of capital`,
            money(MANDATE.longMax),
          ),
          limit(
            "One short",
            `At most ${percent(MANDATE.shortMax)} of capital`,
            money(MANDATE.shortMax),
          ),
          limit(
            "Liquidity",
            `Sold in ${String(MANDATE.sellDays)} days`,
            `at ${percent(MANDATE.volumeShare)} of normal volume`,
          ),
          limit(
            "Daily 95% VaR",
            `At most ${percent(MANDATE.varMax)} of capital`,
            money(MANDATE.varMax),
          ),
        ],
      ) + `<p class="small">VaR: session 11.</p>`,
      "Next, the single positions. One long position is at most five percent of capital, five hundred thousand dollars. One short is smaller: three percent, three hundred thousand. Each position must be small enough to sell in two days while taking only ten percent of the normal volume. And the daily value at risk, at ninety-five percent, is at most one percent of capital, one hundred thousand dollars. All of these hold at the same time.",
    ),
    example(
      "Three drawdown lines",
      table(
        5,
        `Small print: the fall in dollars at a peak of ${aud(MANDATE.capital)}.`,
        ["Below the peak", "What happens"],
        [
          limit(
            `Flag: ${percent(MANDATE.flag)}`,
            "Write down why",
            money(MANDATE.flag),
          ),
          limit(
            `Cut: ${percent(MANDATE.cut)}`,
            "Halve every position",
            money(MANDATE.cut),
          ),
          limit(
            `Stop: ${percent(MANDATE.stop)}`,
            "Close everything and review",
            money(MANDATE.stop),
          ),
        ],
      ) + `<p>Measured from the ${hl("peak")}, not from the start.</p>`,
      "Last, the loss limits, in three lines, each measured from the peak. At three percent below the peak, a flag: write down why. At five percent, cut: halve every position. At seven and a half percent, stop: close everything and review. While the peak is still the starting ten million, those are falls of three hundred thousand, five hundred thousand, and seven hundred and fifty thousand dollars. After a new high, the lines move up with it.",
    ),
    example(
      "On your practice desk",
      steps([
        "Before trading at all, fit your mandate on a single page",
        "Code every hard limit as a test",
        "An order must pass the tests to get in",
      ]) + `<p class="small">Session 6 shows the check.</p>`,
      "On your practice desk, start with the paper. Fit your mandate on a single page before you trade at all. Then make every hard limit a test that an order has to pass to get in. Session six shows the check.",
    ),

    questionSlide({
      id: "bsd3-recover",
      heading: "The way back",
      stem: "A fifth of a book's value is lost: a 20% fall. How much must it then rise to be whole again?",
      options: ["20%", percent(gainToRecover(0.2)), "40%", "80%"],
      answer: 1,
      why: `After the fall, 0.8 of the book is left, and 0.8 × 1.25 = 1. It needs ${percent(gainToRecover(0.2))}.`,
      teaches: heading("Rules", "The way back is longer"),
    }),
    questionSlide({
      id: "bsd3-stop-volatility",
      heading: "Stop and swings",
      stem: "A book runs at 15% volatility with a stop at a 5% drawdown. Why can it not work?",
      options: [
        "Only a manager with no skill would ever fall 5%",
        "A 5% fall needs a 100% gain to win back",
        "Chance moves would trip it in months, however skilled",
        "Borrowing hides the swings, so the stop fires too late",
      ],
      answer: 2,
      why: "A book that swings that widely will be 5% down by chance alone. The stop has to fit the volatility.",
      teaches: heading("Rules", "A loss limit is a volatility limit"),
    }),
    questionSlide({
      id: "bsd3-guideline",
      heading: "Two kinds of limit",
      stem: "In the three tiers one firm is reported to use, how do a guideline and a hard limit differ?",
      options: [
        "A guideline bends for a signed-off reason; a hard limit never does",
        "A guideline starts a conversation; a hard limit needs a sign-off",
        "A guideline is about size; a hard limit, only losses",
        "A guideline is checked later; a hard limit is only written",
      ],
      answer: 0,
      why: "A guideline needs a reason to exceed it. A hard limit cannot be crossed at all.",
      teaches: heading("Rules", "Three tiers"),
    }),
    questionSlide({
      id: "bsd3-drawdown-action",
      heading: "What now?",
      stem: `A made-up case. The practice book reached a peak of ${aud(PEAK)} and is now worth ${aud(NOW)}. What does its mandate say?`,
      options: [ACTIONS.none, ACTIONS.flag, ACTIONS.stop, ACTIONS[action]],
      answer: 3,
      why: `The fall is ${aud(PEAK - NOW)} on a peak of ${aud(PEAK)}, about ${percent((PEAK - NOW) / PEAK)}. That is past ${percent(MANDATE.cut)} and short of ${percent(MANDATE.stop)}, so every position is halved.`,
      teaches: heading("Cases", "Three drawdown lines"),
    }),
    questionSlide({
      id: "bsd3-largest-long",
      heading: "How big?",
      stem: `A made-up case. A share in the practice book's universe normally trades ${aud(DAILY)} a day. What is the largest long position the mandate allows?`,
      options: [
        money(MANDATE.longMax),
        aud(largest),
        aud(DAILY * MANDATE.volumeShare),
        aud(DAILY * MANDATE.sellDays),
      ],
      answer: 1,
      why: `Selling ${percent(MANDATE.volumeShare)} of volume for ${String(MANDATE.sellDays)} days moves ${aud(largest)}. That is below the ${money(MANDATE.longMax)} limit on one long, so liquidity binds.`,
      teaches: heading("Cases", "Size, liquidity and daily risk"),
    }),
  ],
};

export default deck;
