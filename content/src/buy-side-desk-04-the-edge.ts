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
  breakEvenHitRate,
  expectancy,
  informationRatio,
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
import { breakEvenLine } from "./buy-side-desk/figures";

/**
 * Session 4 of the buy-side desk course: what an edge is. Principle: a positive expected value
 * after costs, repeated many times. Rules: expectancy, the break-even line, breadth, the sources
 * of an edge and the questions for an idea. Cases: a strategy that loses more often than it wins,
 * breadth in numbers, and the practice desk. Every worked number is computed by
 * `buy-side-desk/book.ts`, and every fact is in `buy-side-desk/sources.md`.
 */

/** A share, as "35.7%". */
const percent = (share: number) =>
  `${String(Number((share * 100).toFixed(1)))}%`;
/** A result of one trade in percent, with its sign, as "+0.344%". */
const signed = (value: number) =>
  `${value < 0 ? "−" : "+"}${String(Math.abs(Number(value.toFixed(3))))}%`;
const ratio = (value: number) => String(Number(value.toFixed(2)));

// The worked case of the guide.
const [HIT, WIN, LOSS] = [0.48, 1.8, 1];
const perTrade = expectancy(HIT, WIN, LOSS);
const even = breakEvenHitRate(WIN, LOSS);
const [SKILL, FEW, MANY, CARRIED] = [0.05, 100, 400, 0.6];

// The guide's check question, then the two new ones, whose numbers are ours.
const units = expectancy(0.4, 3, 1);
const [NEW_HIT, NEW_WIN, NEW_LOSS] = [0.55, 2, 3];
const newResult = expectancy(NEW_HIT, NEW_WIN, NEW_LOSS);
const [NEW_SKILL, NEW_BETS, NEW_CARRIED] = [0.04, 225, 0.5];
const newRatio = informationRatio(NEW_SKILL, NEW_BETS, NEW_CARRIED);

/** A row whose first cell has a note in small print under its name, to fit a phone. */
const noted = (name: string, note: string, meaning: string) => [
  `${name}<br><span class="small">${note}</span>`,
  meaning,
];

const deck: DeckSource = {
  id: "buy-side-desk-04-the-edge",
  version: 1,
  title: "The idea: what an edge is",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session four of fifteen. An edge is money expected after costs, over many trades. You can lose more often than you win and still have one.",
      "Welcome to session four of fifteen: the idea, or what an edge is. Before any order leaves, somebody has to say why it should make money. First the principle, then the rules, then one strategy that loses more often than it wins, and a note for a practice desk. Five questions close the session.",
    ),

    principle(
      "After costs, many times",
      `<p>You have an edge when a bet, ${hl("after costs, pays on average")}, and you can make it over and over.</p>` +
        `<p>You can have one and <b>often be wrong</b>.</p>` +
        `<p>You can often be right and <b>have none</b>.</p>`,
      "Here is the principle. You have an edge when a bet pays on average, once costs are taken off, and you can make it over and over. The name for that average is expected value. Two things follow. You can have an edge and be wrong often. You can be right often and have none. A strategy can be right most days and still lose money. So the question is never only how often you win.",
    ),

    rule(
      "Expectancy",
      `<p><b>Expectancy</b>: the average result of one trade.</p>` +
        `<p>hit rate × average win<br>− (1 − hit rate) × average loss</p>` +
        `<p class="small">Hit rate: the share of trades that make money.</p>`,
      "The first rule is expectancy, the average result of one trade. Take the hit rate, which is the share of trades that make money, and multiply it by the average win. Then take the share that lose, which is one minus the hit rate, and multiply it by the average loss. Subtract the second from the first. If the answer is above zero after costs, you make money on average. Below zero, more trading only loses more.",
    ),
    rule(
      "Right less than half the time",
      `<p>45 professional managers, 1,866 investments:</p>` +
        steps([
          "Under half made money: 49%",
          "Some managers were right just 30% of the time",
          "And still, nearly all were profitable",
        ]) +
        `<p>What set them apart: what they did after a position moved against them or for them.</p>` +
        `<p class="small">Lee Freeman-Shor, The Art of Execution, read through published notes.</p>`,
      "Can you be wrong most of the time and make money? Yes, if the wins are bigger than the losses. One study looked at forty-five professional managers and one thousand eight hundred and sixty-six of their investments. Fewer than half of those investments made money, forty-nine percent. Some managers were right just thirty percent of the time. And still, nearly all were profitable. What set them apart was what they did after a position moved against them, or in their favour. That is from Lee Freeman-Shor's book, The Art of Execution, read through published notes.",
    ),
    rule(
      "The break-even line",
      figure(
        breakEvenLine({ winToLoss: WIN / LOSS, hitRate: HIT }),
        1,
        "On the line, the expectancy is nothing. The dot is this session's case.",
      ),
      "This line is break-even. Across the bottom is the average win divided by the average loss. Up the side is the hit rate. Above the line you make money, and below it you lose. On the right, wins are large, so a low hit rate works. On the left, losses are larger than wins, and even a high hit rate can fail. The dot is the case we will work through. Its hit rate is under one half, and it sits well above the line.",
    ),
    rule(
      "Breadth",
      `<p>Grinold's <b>fundamental law of active management</b>:</p>` +
        `<p>${hl("information ratio ≈ skill × √(independent bets a year)")}</p>` +
        `<p class="small">Skill, or information coefficient: how closely forecasts and outcomes move together, as a correlation.</p>` +
        `<p class="small">Information ratio: return above the benchmark ÷ the risk taken against it.</p>`,
      "One small edge used once earns little. Use it again and again, on bets that do not all rise and fall together, and it can pay a salary. That is breadth. Grinold's fundamental law of active management puts it in one line. The information ratio is roughly the skill, times the square root of the number of independent bets in a year. Skill here means how closely your forecasts and the outcomes move together, as a correlation. Its name is the information coefficient. The information ratio is your return above the benchmark, divided by the risk you took against it.",
    ),
    rule(
      "Small numbers are good",
      table(
        1,
        "Marks to compare with.",
        ["Measure", "Mark"],
        [
          noted(
            "Skill of 0.05",
            "widely quoted from Grinold and Kahn",
            "Very good",
          ),
          noted(
            "Information ratio of 0.5",
            "through a secondary source",
            "About top quartile",
          ),
        ],
      ) +
        `<p>“We're right 50.75 percent of the time... but we're 100 percent right 50.75 percent of the time.”</p>` +
        `<p class="small">Robert Mercer, quoted in Gregory Zuckerman's book on Renaissance.</p>`,
      "The numbers here look small. A skill of nought point nought five is very good. That is widely quoted from Grinold and Kahn. An information ratio of about nought point five is the mark of a top quartile manager, also from Grinold and Kahn, and known here only through a secondary source. Robert Mercer is quoted in Gregory Zuckerman's book on Renaissance: we're right fifty point seven five percent of the time, but we're a hundred percent right fifty point seven five percent of the time.",
    ),
    rule(
      "Where an edge can come from",
      table(
        2,
        "Categories, not recommendations.",
        ["Source", "It means"],
        [
          ["Information", "You know it before others"],
          ["Analysis", "Public facts, better read"],
          ["Behaviour", "Others are forced or biased"],
          ["Risk and service", "A fee for taking on a risk"],
          ["Speed", "You act first"],
        ],
      ),
      "Where can an edge come from? These are categories, not recommendations. Information: you know something that others do not yet know. Analysis: the facts are public, and your reading of them is better. Behaviour: some traders have no choice, or lean one way, as when an index changes, when money is pulled from a fund, or in a panic. Risk and service: someone pays you to take a risk off them, or to be there when they need to trade. This is the home of market makers and arbitrage. And speed: you act first.",
    ),
    rule(
      "Four questions for any idea",
      steps([
        "What creates the chance?",
        "Who takes the other side, and why?",
        "Why has nobody else taken it all?",
        "What result would show I am wrong?",
      ]) +
        `<p>Cannot say why they would lose to you? Then ${hl("suspect your own view first")}.</p>`,
      "Put four questions to any idea. What creates the chance? Who takes the other side of the trade, and why? Why has nobody else taken it all? And what result would show that you are wrong? Take the second one seriously. When you cannot name a reason for the other person to lose money to you, suspect that the mistake is yours.",
    ),

    example(
      "Wrong more often than right",
      `<p>A strategy with made-up inputs:</p>` +
        `<p>hit rate ${percent(HIT)} · average win +${String(WIN)}% · average loss −${LOSS.toFixed(1)}%</p>` +
        steps([
          `${String(HIT)} × ${String(WIN)} − ${String(1 - HIT)} × ${LOSS.toFixed(1)} = <b>${signed(perTrade)} a trade</b>`,
          `Over 100 trades: about ${percent(perTrade)} of one position's size`,
          `Break-even hit rate at these sizes: ${percent(even)}`,
        ]),
      "Now the case, with made-up inputs. The strategy is right forty-eight percent of the time, so it loses more often than it wins. The average win is one point eight percent. The average loss is one percent. Nought point four eight times one point eight, less nought point five two times one, gives plus nought point three four four percent a trade. Over a hundred trades that adds up to about thirty-four point four percent of one position's size. With wins and losses of these sizes, it breaks even at a hit rate of only thirty-five point seven percent.",
    ),
    example(
      "Breadth in numbers",
      table(
        3,
        `Skill of ${String(SKILL)} in every row.`,
        ["Independent bets a year", "Information ratio"],
        [
          [String(FEW), ratio(informationRatio(SKILL, FEW))],
          [String(MANY), ratio(informationRatio(SKILL, MANY))],
          [
            `${String(MANY)}<br><span class="small">only ${percent(CARRIED)} of the forecasts carried out</span>`,
            ratio(informationRatio(SKILL, MANY, CARRIED)),
          ],
        ],
      ) +
        `<p>Four times the bets, twice the ratio.</p>` +
        `<p>Carry out ${percent(CARRIED)}, keep ${percent(CARRIED)} of the ratio.</p>`,
      "Now breadth. Take a skill of nought point nought five. With a hundred independent bets a year, the information ratio is nought point nought five times ten, which is nought point five. With four hundred bets it is one. Four times the bets gives twice the ratio. Then suppose limits and costs let you carry out only sixty percent of what the forecasts want. The four hundred bets now give nought point six. The limits take part of the edge before it reaches you.",
    ),
    example(
      "On your practice desk",
      `<p>Write an <b>idea card</b> for every idea, traded or not:</p>` +
        steps([
          "Your thesis, two sentences long",
          "Which source of edge it is",
          "The return and time you expect",
          "What would prove you wrong",
          "The planned size",
        ]) +
        `<p class="small">Keep the cards you passed on: they show what you filter out.</p>`,
      "On a practice desk, write an idea card for every idea, whether you trade it or not. On the card, write your thesis in two sentences. Add which source of edge it is, the return you expect and how long it should take, the result that would show you are wrong, and the size you plan. Keep the cards you passed on. They count for as much as your trades, since they show what you filter out.",
    ),

    questionSlide({
      id: "bsd4-expectancy",
      heading: "Per trade",
      stem: "A hit rate of 40%, an average win of 3 units and an average loss of 1 unit. What is the expectancy of a trade?",
      options: [
        "+2.0 units",
        "+1.4 units",
        `+${ratio(units)} units`,
        "+1.2 units",
      ],
      answer: 2,
      why: `0.4 × 3 − 0.6 × 1 = +${ratio(units)} units a trade. Each average counts only as often as it happens.`,
      teaches: heading("Rules", "Expectancy"),
    }),
    questionSlide({
      id: "bsd4-breadth",
      heading: "Two managers",
      stem: "Managers A and B are equally skilled. A places 25 independent bets in a year and B places 400. Set B's information ratio against A's.",
      options: [
        "Four times as high",
        "Sixteen times as high",
        "Twice as high",
        "The same, as the skill is the same",
      ],
      answer: 0,
      why: "The ratio grows with the square root of the bets: √400 ÷ √25 = 20 ÷ 5 = 4.",
      teaches: heading("Rules", "Breadth"),
    }),
    questionSlide({
      id: "bsd4-other-side",
      heading: "The other side",
      stem: "Why does it matter who is on the other side of your idea?",
      options: [
        "Their trade sets the price your order will arrive at",
        "With no reason for them to lose to you, the error is probably yours",
        "If the other side is a professional, no edge can exist",
        "You need their hit rate to work out your own expectancy",
      ],
      answer: 1,
      why: "A gain for you is often a loss for them. If you cannot say why they accept it, check your own view first.",
      teaches: heading("Rules", "Four questions for any idea"),
    }),
    questionSlide({
      id: "bsd4-right-often",
      heading: "Right more than half",
      stem: `A made-up case. A strategy is right ${percent(NEW_HIT)} of the time. Its average win is ${String(NEW_WIN)}% and its average loss ${String(NEW_LOSS)}%. What does a trade make on average?`,
      options: [
        "+0.25%: it is right more often than not",
        "+1.10%: the wins add up to that",
        "+0.55%: the hit rate times one unit",
        `${signed(newResult)}: it loses money`,
      ],
      answer: 3,
      why: `0.55 × 2 − 0.45 × 3 = ${signed(newResult)}. With these sizes it would need to be right ${percent(breakEvenHitRate(NEW_WIN, NEW_LOSS))} of the time to break even.`,
      teaches: heading("Rules", "Expectancy"),
    }),
    questionSlide({
      id: "bsd4-carried",
      heading: "What reaches you",
      stem: `A made-up case. Skill is ${String(NEW_SKILL)}, with ${String(NEW_BETS)} independent bets a year. Limits and costs let you carry out ${percent(NEW_CARRIED)} of what the forecasts want. What information ratio is left?`,
      options: ["0.6", ratio(newRatio), "4.5", "0.02"],
      answer: 1,
      why: `${String(NEW_SKILL)} × √${String(NEW_BETS)} = 0.6, and ${percent(NEW_CARRIED)} of that is ${ratio(newRatio)}.`,
      teaches: heading("Cases", "Breadth in numbers"),
    }),
  ],
};

export default deck;
