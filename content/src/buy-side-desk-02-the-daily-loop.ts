import {
  figure,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { aud, limitUsage, recordGap } from "./buy-side-desk/book";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
  rule,
} from "./buy-side-desk/common";
import { LOOP, loopDrawing } from "./buy-side-desk/figures";

/**
 * Session 2 of the buy-side desk course: the people and the daily loop.
 * Principle: a desk is nine steps that repeat, each with an owner and a number. Rules: the loop,
 * what each step asks, who does what, the three outside firms and the separation. Case: one
 * trade through the loop, and the practice desk. The sums of the new questions are computed by
 * `buy-side-desk/book.ts`, and every fact is in `buy-side-desk/sources.md`.
 */

const count = (n: number) => n.toLocaleString("en-US");

/** The rows of the loop's table from step `from` to step `to`, with small print under each. */
const stepRows = (from: number, to: number) =>
  LOOP.slice(from - 1, to).map((s, i) => [
    `${String(from + i)} ${s.name}<br><span class="small">${s.owner}</span>`,
    `${s.question}<br><span class="small">${s.watch}</span>`,
  ]);

/** A role or a firm, with its job in small print under its name. */
const who = (rows: readonly (readonly [string, string])[]) =>
  rows.map(([name, job]) => `<p><b>${name}</b><br>${job}</p>`).join("");

// The two new questions: the numbers are ours, and the book computes them.
const [LIMIT, HELD, BUY] = [4_000_000, 3_800_000, 400_000];
const used = `${String(Math.round(limitUsage(HELD, BUY, LIMIT) * 100))}%`;
const [OURS, BROKER, ADMIN] = [40_000, 40_000, 38_500];
const gap = count(recordGap(OURS, BROKER, ADMIN));

const deck: DeckSource = {
  id: "buy-side-desk-02-the-daily-loop",
  version: 1,
  title: "The people and the daily loop",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session two of fifteen. A desk repeats nine steps: who owns each one, what it asks, and why the people who trade, check and value are kept apart.",
      "Welcome to session two of fifteen: the people and the daily loop. Who is on the desk, and what does each of them do all day? First the principle, then the rules, then one trade taken all the way round, and a note for a practice desk. Five questions close the session.",
    ),

    principle(
      "A loop of nine steps",
      `<p>Each day a desk goes round the same ${hl("nine steps")}.</p>` +
        `<p>For every step, one <b>owner</b> answers, and one <b>number</b> shows how it went.</p>` +
        `<p>So any measure has its place in the loop.</p>`,
      "Here is the principle. Each day, a desk goes round the same nine steps. For every step, someone answers for it: the owner. And there is a number that shows how it went. Once you know the loop, any measure you meet has a place in it. So when you hear a new number, ask two questions: which step is it from, and who owns that step?",
    ),

    rule(
      "The daily loop",
      figure(loopDrawing(), 1, "The review feeds the next idea."),
      "Here is the loop. One: an idea, from an analyst or the portfolio manager, the PM. Two: the PM sizes it. Three: risk and compliance check it before the trade. Four: the trader executes it. Five: operations book it. Six: operations reconcile it. Seven: performance, for the PM and the investors. Eight: risk, for the risk manager. Nine: review, by everyone. The review feeds the next idea, and the loop starts again.",
    ),
    rule(
      "Steps 1 to 4",
      table(
        1,
        "Small print: owner, and the number to watch.",
        ["Step", "The question"],
        stepRows(1, 4),
      ),
      "Each step answers one question. The idea asks why this should make money, and you watch the expected return and the hit rate. Size asks how much, and you watch the risk per position. The check before the trade asks if it is allowed, and you watch how much of each limit is used. Execution asks what getting in cost. Its number is implementation shortfall: the cost between the decision and the fills.",
    ),
    rule(
      "Steps 5 to 9",
      table(
        2,
        "Step 6 sets our records against other firms'.",
        ["Step", "The question"],
        stepRows(5, 9),
      ),
      "After the trade, five more questions. Booking asks what we now own: positions, cash, and profit and loss. Reconciling asks if the world agrees with our records, and you watch for breaks and fails. Performance asks if the result was good for the risk taken: the Sharpe ratio and the drawdown. Risk asks how much can be lost from here: exposure, value at risk and stress loss. The review asks where the money came from, and that is called attribution.",
    ),
    rule(
      "Who wants and who trades",
      who([
        [
          "Portfolio manager (PM)",
          "Picks the holdings and their size. The gains and losses are theirs.",
        ],
        ["Analyst or researcher", "Supplies the ideas and the forecasts."],
        [
          "Trader",
          "Turns the PM's choice into fills, as cheaply as possible. Number: implementation shortfall.",
        ],
      ]),
      "Now the people. The portfolio manager, the PM, picks what the fund holds and how big each holding is, and the gains and losses are theirs. The analyst, or researcher, supplies ideas and forecasts. The trader turns the PM's choice into fills, as cheaply as possible. The loop gives the trader's step this number, implementation shortfall: what it cost to go from the decision to the fills.",
    ),
    rule(
      "Who checks and who records",
      who([
        [
          "Risk manager",
          "Not the PM's staff. Sets and holds the limits, and may order a position cut.",
        ],
        [
          "Operations",
          "The record keepers: booking, matching, settlement, and events such as dividends.",
        ],
        [
          "Compliance and the chief operating officer",
          "Watch that the law and the fund's mandate are kept.",
        ],
      ]),
      "Three more. The risk manager does not answer to the portfolio manager. The limits are the risk manager's, who may order a position cut. Operations are the record keepers. They book and match the trades, settle them, and deal with dividends and other company events. Compliance and the chief operating officer watch that the fund stays within the law, and within its mandate, which is what it may do.",
    ),
    rule(
      "Three outside firms",
      who([
        [
          "Prime broker",
          "Lender of cash and shares, keeper of the assets; sets the margin.",
        ],
        ["Administrator", "An outside valuer of the fund."],
        ["Executing brokers", "Offer a way into the market, and algorithms."],
      ]),
      "The fund also leans on three outside firms. First, the prime broker: it lends cash and shares, keeps the fund's assets, and sets the margin. Second, the administrator: it puts its own value on the fund. Third, the executing brokers: through them the fund reaches the market, and uses their algorithms.",
    ),
    rule(
      "The separation is the point",
      `<p>A trade is wanted by one person and ${hl("checked by another")}. Neither the one who wants it nor the one who checks it values the fund.</p>` +
        `<p>Fees are earned on the fund's value, so an outside administrator works it out.</p>` +
        `<p>Without one of these walls, errors, or worse, can go unseen for a long while.</p>`,
      "Why so many people? Keeping them apart is the whole idea. One person wants a trade, another checks it, and the value of the fund is worked out by neither. Some people are paid fees on that value. So an outside administrator does the sum, not them. Take one wall away, and errors, or something worse than errors, can go unseen for a long time.",
    ),

    example(
      "From an idea to the fills",
      `<p class="small">A made-up case.</p>` +
        steps([
          "The idea: a retailer's results will top forecasts (analyst)",
          "The size: a usual risk budget, A$500,000 (PM)",
          "The order system tests the new holding against all limits",
          "All day, the trader buys, scored against the arrival price",
        ]) +
        `<p class="small">Arrival price: the price when the order reached the market.</p>`,
      "Now one pretend trade, all the way round. Step one: an analyst expects a retailer to do better than forecast. Step two: the portfolio manager gives the idea a usual risk budget, five hundred thousand Australian dollars. Step three: before anything is bought, the order system tests the new holding against all the limits. Step four: the trader buys during the day, and is scored against the arrival price, the price when the order reached the market.",
    ),
    example(
      "From the fills to the review",
      `<p class="small">A made-up case.</p>` +
        `<p><b>Step 5:</b> operations enter the fills and commission in the books.</p>` +
        `<p><b>Step 6:</b> a day later, three sets of records are compared: the fund's, the prime broker's, the administrator's.</p>` +
        `<p><b>Steps 7 to 9:</b> by month end the gain is A$22,000. Reports ask: skill with this stock, or a rising market?</p>`,
      "Step five: operations enter the fills and the commission in the books. Step six comes the next morning. Three sets of records are compared: the fund's own, the prime broker's and the administrator's. By the end of the month, the holding is up twenty-two thousand Australian dollars. Steps seven, eight and nine then look at it. Was the gain from picking this stock, or did the whole market simply rise?",
    ),
    example(
      "On your practice desk",
      `<p>You play every role yourself.</p>` +
        `<p>${hl("Wear one hat at a time.")}</p>` +
        steps([
          "Write the rules as the risk manager, before you trade",
          "Then trade as the PM",
          "Let the first hat say no to the second",
        ]),
      "On a practice desk you play every role yourself, so the walls are only in your head. The discipline is to wear one hat at a time. First put on the risk manager's hat and write the rules. Do it before you trade. Then put on the portfolio manager's hat. And when a trade breaks a rule, let the first hat say no to the second.",
    ),

    questionSlide({
      id: "bsd2-shortfall-owner",
      heading: "Whose number?",
      stem: "In the daily loop, whose work is measured by implementation shortfall?",
      options: [
        "The risk manager's",
        "The portfolio manager's",
        "The trader's",
        "The operations team's",
      ],
      answer: 2,
      why: "Implementation shortfall answers step 4, what did getting in cost. It is the cost between the PM's decision and the fills, and the trader owns that step. A later session splits this cost; not all of it is the trader's.",
      teaches: heading("Rules", "Who wants and who trades"),
    }),
    questionSlide({
      id: "bsd2-administrator",
      heading: "An outside firm",
      stem: "Why does a fund pay an outside administrator to work out what it is worth?",
      options: [
        "So those who earn fees on the value do not calculate it",
        "Because only an administrator may hold the fund's assets",
        "To get market access and algorithms at a lower cost",
        "So that an outsider sets the limits of the PM",
      ],
      answer: 0,
      why: "The people who earn fees on the value should not be the ones who calculate it. The prime broker holds the assets, executing brokers give access, and the risk manager owns the limits.",
      teaches: heading("Rules", "The separation is the point"),
    }),
    questionSlide({
      id: "bsd2-three-records",
      heading: "The morning match",
      stem: "In step 6, which three records are compared?",
      options: [
        "The fund's, the executing brokers' and the exchange's",
        "The fund's, the prime broker's and the administrator's",
        "The analyst's, the PM's and the trader's",
        "The order system's, the risk manager's and compliance's",
      ],
      answer: 1,
      why: "The fund's own records are matched with the prime broker's and the administrator's: two outside views of the same fund.",
      teaches: heading("Cases", "From the fills to the review"),
    }),
    questionSlide({
      id: "bsd2-break",
      heading: "Two agree",
      stem: `The fund's records show ${count(OURS)} shares of a stock, the prime broker shows ${count(BROKER)} and the administrator ${count(ADMIN)}. What is this, and whose step?`,
      options: [
        "No problem: two of the three records agree",
        "A cost of execution, for the trader at step 4",
        "A new size, for the PM to decide at step 2",
        `A break of ${gap} shares, for operations at step 6`,
      ],
      answer: 3,
      why: `Reconciling asks if the world agrees with our records, and here it does not: ${gap} shares apart. Operations own step 6, and two agreeing does not close it.`,
      teaches: heading("Rules", "Steps 5 to 9"),
    }),
    questionSlide({
      id: "bsd2-limit",
      heading: "The PM wants more",
      stem: `A limit lets the book hold ${aud(LIMIT)} of retailers. It holds ${aud(HELD)}, and the PM wants ${aud(BUY)} more. What should happen?`,
      options: [
        "To the trader: the PM decides",
        "Passes step 3: the order is small",
        `Stops at step 3: ${used} of limit`,
        "Booked, then checked at step 8",
      ],
      answer: 2,
      why: `${aud(HELD)} and ${aud(BUY)} make ${aud(HELD + BUY)}, which is ${used} of ${aud(LIMIT)}. Step 3 asks if it is allowed before the trade, and the PM does not own the limits.`,
      teaches: heading("Rules", "Steps 1 to 4"),
    }),
  ],
};

export default deck;
