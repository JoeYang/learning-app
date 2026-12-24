import {
  figure,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  aud,
  kellyBet,
  kellyLeverage,
  logGrowth,
  portfolioVolatility,
  positionByStop,
  positionByVolatility,
  volatilityFloor,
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
import { correlationFloor } from "./buy-side-desk/figures";

/**
 * Session 5 of the buy-side desk course: sizing. Principle: size decides more than selection,
 * and it is set in units of risk. Rules: volatility sizing, stop sizing, the correlation floor,
 * why hedged books exist, and Kelly as a ceiling. Cases: one capital sized three ways, and the
 * practice desk. Every number shown is computed by `buy-side-desk/book.ts`, and every fact is in
 * `buy-side-desk/sources.md`.
 */

const percent = (share: number) =>
  `${String(Number((share * 100).toFixed(1)))}%`;
const one = (value: number) => value.toFixed(1);

const CAPITAL = 10_000_000;
/** The daily risk budget: 10 basis points of the capital. */
const BUDGET = CAPITAL * 0.001;
const [CALM, WILD] = [0.02, 0.04];
/** The loss accepted at the stop, 0.25% of capital, and how far away the stop is. */
const LOSS = CAPITAL * 0.0025;
const STOP = 0.08;
const WIN = 0.55;
const [EXCESS, VOL] = [0.03, 0.06];
const full = kellyLeverage(EXCESS, VOL);
const growth = (excess: number, leverage: number) =>
  percent(logGrowth(excess, VOL, leverage));

// The two new questions: the numbers are ours, and the book computes them.
const [EACH, PAIR] = [40, 0.25];
const [NEW_CAPITAL, NEW_STOP] = [4_000_000, 0.05];
const NEW_LOSS = NEW_CAPITAL * 0.005;

const deck: DeckSource = {
  id: "buy-side-desk-05-sizing",
  version: 1,
  title: "Sizing: how much",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session five of fifteen. Size is set in units of risk, not dollars: two ways to do it, a floor that more names cannot break, and a ceiling on the bet.",
      "Welcome to session five of fifteen: sizing, or how much. An idea has been chosen, and now somebody has to say how large the position is. First the principle, then the rules, then one position sized three ways, and a note for a practice desk. Five questions close the session.",
    ),

    principle(
      "Size in risk, not dollars",
      `<p>How much you hold ${hl("matters more for the result")} than what you pick.</p>` +
        `<p>Professionals size in <b>units of risk</b>, not dollars.</p>` +
        `<p>The aim: every position can hurt about the same amount.</p>`,
      "Here is the principle. How much you hold decides more of the result than what you pick. So professionals do not size in dollars. They size in units of risk. The aim is that every position can hurt about the same amount. ",
    ),

    rule(
      "Volatility sizing",
      `<p>Give each position the <b>same daily risk budget</b>. The dollar size falls out.</p>` +
        `<p>${hl("size = risk budget in dollars ÷ the stock's daily volatility")}</p>` +
        `<p class="small">A jumpier stock gets a smaller position.</p>`,
      "The first rule is volatility sizing. Give each position the same daily risk budget, in dollars, and let the dollar size fall out. The position size is the risk budget divided by the daily volatility of the stock. So the more a stock moves in a day, the smaller the position.",
    ),
    rule(
      "Stop sizing",
      `<p>Use it when the idea has a clear point where it is <b>wrong</b>.</p>` +
        `<p>Reaching that point should cost a fixed slice of capital.</p>` +
        `<p>${hl("size = loss you accept ÷ distance to the stop")}</p>`,
      "The second rule is stop sizing. Use it when the idea has a clear point where it is wrong. Size the position so that reaching that point costs a fixed slice of your capital. The size is the loss you accept, divided by the distance to the stop. The further away the stop, the smaller the position.",
    ),
    rule(
      "Correlation sets the floor",
      figure(
        correlationFloor(),
        1,
        `${String(20)} positions: ${one(portfolioVolatility(30, 20, 0))}% volatility if independent, ${one(portfolioVolatility(30, 20, 0.3))}% at correlation 0.3.`,
      ) +
        `<p class="small">Floor = one stock's volatility × √ρ, where ρ is the average correlation. No number of names gets below it.</p>`,
      "Adding positions cuts risk only while they move independently. In the drawing, the positions are all the same size, and each has thirty percent volatility. Along the bottom is how many there are. Up the side is the volatility of the whole book. The lower curve has no correlation, and it keeps falling. The upper curve has a correlation of nought point three, and it soon flattens out, above the dashed line. With twenty independent positions, the book has six point seven percent. At an average correlation of nought point three, it has seventeen point four percent. And no number of positions takes it below sixteen point four. That floor is the single stock volatility, times the square root of the average correlation.",
    ),
    rule(
      "Why hedged books exist",
      `<p>Why shares move together: ${hl("mostly because of the market")}.</p>` +
        steps([
          "Take the market out, with shorts or futures",
          "What is left is far less correlated",
          "Many small bets really are many bets",
        ]) +
        `<p>This is the <b>breadth</b> of session 4, made real.</p>`,
      "That floor is the reason for hedged books. What makes shares rise and fall together is mostly the market. Remove it, by shorting or with futures, and the remainder has much less correlation. Then many small bets really are many bets. This is the breadth of session four, made real.",
    ),
    rule(
      "Kelly is a ceiling",
      `<p><b>Kelly</b>: the size of bet with the fastest long-run growth of capital.</p>` +
        `<p>Simple bet: edge ÷ odds<br>Investment: expected excess return ÷ variance</p>` +
        `<p>It assumes you know your edge exactly. ${hl("Nobody does.")}</p>` +
        `<p>Bet half: keep about three quarters of the growth, with swings half as large.</p>`,
      "The last rule is Kelly, and it is a ceiling. The Kelly size is the one that makes capital grow fastest over the long run. For a simple bet, it is the edge divided by the odds. For an investment, it is the expected return above cash, divided by the variance. But it assumes you know your edge exactly, and nobody does. Stake only half the Kelly size, and growth is still about three quarters of the most, while the swings are half as large. So professionals who use it at all use a fraction.",
    ),

    example(
      "By volatility",
      `<p>Capital ${aud(CAPITAL)}. Daily budget: 10 bps of it, ${aud(BUDGET)}.</p>` +
        table(
          2,
          "Both positions can hurt the same.",
          ["Stock moves a day", "Position"],
          [
            [
              `${percent(CALM)}<br><span class="small">about 32% a year</span>`,
              aud(positionByVolatility(BUDGET, CALM)),
            ],
            [percent(WILD), aud(positionByVolatility(BUDGET, WILD))],
          ],
        ),
      "Now the case. The capital is ten million Australian dollars, and we size one position three ways. First, by volatility. The budget is ten basis points of capital a day, which is ten thousand dollars. A stock that moves two percent on a typical day, about thirty-two percent a year, gets ten thousand divided by nought point nought two: five hundred thousand dollars. A stock that moves four percent a day gets two hundred and fifty thousand. Both can hurt the same.",
    ),
    example(
      "By stop",
      `<p>The same capital, ${aud(CAPITAL)}.</p>` +
        steps([
          `Loss you accept: 0.25% of capital, ${aud(LOSS)}`,
          `The stop is ${percent(STOP)} away`,
          `Size: ${aud(LOSS)} ÷ 0.08 = <b>${aud(positionByStop(LOSS, STOP))}</b>`,
        ]),
      "Second, by stop. You accept losing a quarter of one percent of capital, which is twenty-five thousand dollars. The stop is eight percent away from the price. Twenty-five thousand divided by nought point nought eight gives a position of three hundred and twelve thousand, five hundred dollars.",
    ),
    example(
      "By Kelly: a bet and a strategy",
      `<p><b>A bet</b> that wins ${percent(WIN)} of the time at even odds:<br>0.55 − 0.45 = ${hl(`${percent(kellyBet(WIN, 1))} of capital`)}.</p>` +
        `<p><b>A strategy</b> expected to earn ${percent(EXCESS)} above cash, volatility ${percent(VOL)}:<br>0.03 ÷ 0.06² = ${hl(`${one(full)} times`)} leverage.</p>`,
      "Third, by Kelly, in two examples. Take a bet that wins fifty-five percent of the time, at even odds. Kelly is nought point five five, less nought point four five: ten percent of capital. Now take a strategy expected to earn three percent above cash, with six percent volatility. Nought point nought three, divided by nought point nought six squared, is a leverage of eight point three times. ",
    ),
    example(
      "Nobody bets an estimate in full",
      `<p>The same strategy, ${percent(EXCESS)} expected above cash, ${percent(VOL)} volatility.</p>` +
        table(
          3,
          "Growth a year, at full and half Kelly.",
          ["Bet", "Grows about"],
          [
            ["Full Kelly", growth(EXCESS, full)],
            ["Half Kelly", growth(EXCESS, full / 2)],
            [
              `Full Kelly<br><span class="small">true edge half of what you believed</span>`,
              growth(EXCESS / 2, full),
            ],
          ],
        ) +
        `<p>Too big a bet on a smaller edge destroys growth. Too small a bet ${hl("costs little")}.</p>`,
      "What does that leverage do? At full Kelly the strategy would grow at about twelve and a half percent a year, and at half Kelly at nine point four. Now suppose the true edge is only half of what you believed. Full Kelly then grows at zero.  The edge is only ever an estimate, and the two mistakes are not equal. Bet too much on an edge smaller than you thought, and growth is destroyed. Bet too little, and it costs you little. Nobody runs that leverage on an estimate.",
    ),
    example(
      "On your practice desk",
      `<p>Make yourself a ${hl("sizing calculator")}, and run every trade through it.</p>` +
        table(
          4,
          "Never type a size by hand.",
          ["Goes in", "Comes out"],
          [
            ["Capital", "Number of shares"],
            ["Risk budget", "Percent of capital"],
            ["The stock's 20-day volatility", "Days to sell"],
            ["Its average daily volume", ""],
          ],
        ),
      "For a practice desk: make a small calculator for size, and run every trade through it. It takes the capital, the risk budget, the stock's twenty day volatility and its average daily volume. It gives back the number of shares, the percent of capital, and how many days it would take to sell. Never type a size by hand.",
    ),

    questionSlide({
      id: "bsd5-volatility-size",
      heading: "What size?",
      stem: "Capital is A$5 million, the budget is 15 basis points of capital a day, and the stock's volatility is 2.5% a day. Sizing by volatility, what is the position?",
      options: [
        "A$7,500",
        "A$125,000",
        aud(positionByVolatility(5_000_000 * 0.0015, 0.025)),
        "A$3,000,000",
      ],
      answer: 2,
      why: "The budget is 0.0015 × 5,000,000 = A$7,500. Divided by the daily volatility, 7,500 ÷ 0.025 = A$300,000.",
      teaches: heading("Rules", "Volatility sizing"),
    }),
    questionSlide({
      id: "bsd5-long-only",
      heading: "A hundred names",
      stem: "A long-only book holds 100 shares. Why does it still swing with the market?",
      options: [
        "Shares are correlated, and the shared move does not diversify away",
        "A hundred is too few: a few hundred more would remove the swings",
        "Each company's own news adds up as names are added",
        "The stops on the positions are set too far away",
      ],
      answer: 0,
      why: "Adding positions cuts risk only while they move independently. The shared market move leaves a floor that more names cannot break.",
      teaches: heading("Rules", "Correlation sets the floor"),
    }),
    questionSlide({
      id: "bsd5-below-kelly",
      heading: "Why hold back?",
      stem: "Why bet less than the Kelly size?",
      options: [
        "Kelly leaves out how much the returns swing",
        "The edge is an estimate, and overbetting a smaller edge destroys growth",
        "Half the size grows faster, even when the edge is known exactly",
        "Kelly is the size that loses the least, so it grows too slowly",
      ],
      answer: 1,
      why: "Kelly assumes the edge is known exactly. If the true edge is half of the belief, full Kelly grows at zero. Half Kelly keeps about three quarters of the growth.",
      teaches: heading("Cases", "Nobody bets an estimate in full"),
    }),
    questionSlide({
      id: "bsd5-floor",
      heading: "How low can it go?",
      stem: `A made-up case. Each position has ${String(EACH)}% volatility and the average correlation is ${String(PAIR)}. With equal positions, however many, what can the book's volatility not go below?`,
      options: ["10%", "0%", "40%", `${String(volatilityFloor(EACH, PAIR))}%`],
      answer: 3,
      why: `The floor is one stock's volatility times the square root of the correlation: ${String(EACH)}% × √${String(PAIR)} = ${String(EACH)}% × 0.5 = ${String(volatilityFloor(EACH, PAIR))}%.`,
      teaches: heading("Rules", "Correlation sets the floor"),
    }),
    questionSlide({
      id: "bsd5-stop-size",
      heading: "Size to the stop",
      stem: `A made-up case. Capital is ${aud(NEW_CAPITAL)}. You accept losing 0.5% of it on this idea, and the stop is ${percent(NEW_STOP)} away. What is the position?`,
      options: [
        aud(positionByStop(NEW_LOSS, NEW_STOP)),
        "A$200,000",
        "A$20,000",
        "A$1,000",
      ],
      answer: 0,
      why: `The loss accepted is ${aud(NEW_LOSS)}. Divided by the distance to the stop, 20,000 ÷ 0.05 = ${aud(positionByStop(NEW_LOSS, NEW_STOP))}.`,
      teaches: heading("Rules", "Stop sizing"),
    }),
  ],
};

export default deck;
