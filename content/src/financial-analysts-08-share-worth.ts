import {
  cols,
  env,
  figure,
  hl,
  questionSlide,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { RULES } from "./financial-analysts/08-rules";
import { levelBars } from "./financial-analysts/charts";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
} from "./financial-analysts/common";
import {
  ALEX_NEAR_RIVAL,
  PRICE,
  PRICE_AFTER,
  TARGET,
  dollarsSay,
  earnings,
  noGrowth,
  plan,
  price,
} from "./financial-analysts/the-share";

/**
 * Session 8 of the financial analysts course: outside, what is the share worth? Principle: a good
 * company can be a bad share, because the price already holds a forecast. Rules: the P/E, peers,
 * discounted cash, the growth in the price, growth against the rate, the rate, a range and a
 * target, the note, inside information, what keeps research apart, and Australia. Cases: the plan
 * from outside, what the price holds, Sam's yes and Alex's hold, Alex's note, and Microsoft from
 * 1999 to 2016. The rules are in `08-rules.ts`, the sums in `the-share.ts`.
 */

const cents = (dollars: number) => `${String(Math.round(dollars * 100))} cents`;
const atBest = noGrowth + plan.base;
const growthAfter = PRICE_AFTER - noGrowth;
/** What each dollar paid buys of next year's profit, to a tenth of a cent: "5.3 cents". */
const perDollar = (paid: number) =>
  `${(Math.round((earnings / paid) * 1000 + 1e-9) / 10).toFixed(1)} cents`;

const deck: DeckSource = {
  id: "financial-analysts-08-share-worth",
  version: 1,
  title: "Outside: what is the share worth?",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 8 of 10. A good company can be a bad share. Harbour Roast announces its plan for 30 cafés, and Alex works out what the share is worth.",
      "Welcome to session eight: what is the share worth? In November, Harbour Roast's board approved Sam's plan, and the company announced thirty more cafés, in two steps. Inside, the work is done. Outside, it starts. Alex has to tell fund managers whether to buy, hold or sell the shares, and Alex cannot see Sam's case. This session is about how an analyst at a broker values a share, writes the note, and stays inside the rules. First the principle, then ten rules and one slide on Australia, then five cases, one of them real. Five questions close the session.",
    ),

    principle(
      "A good company can be a bad share",
      table(
        1,
        "The same company, bought at two prices.",
        ["", `Bought at ${price(PRICE)}`, "Bought at $6.00"],
        [
          ["Profit a share, next year", cents(earnings), cents(earnings)],
          ["Profit for each dollar paid", perDollar(PRICE), perDollar(6)],
        ],
      ) +
        `<p>The company is the same. What you get for your money is not. ${hl("The price decides the return")}.</p>`,
      `Here is the principle. A good company can be a bad share. Imagine buying Harbour Roast's shares at four dollars, or at six. The cafés are the same, the managers are the same, and next year's profit is the same, about ${cents(earnings)} a share. But at four dollars, each dollar you pay buys about five cents of next year's profit. At six, about three and a half. The company did not change. Your return did. That is why Alex never asks only whether Harbour Roast is a good company. It may be an excellent one. Alex asks whether the price is right for what the future is likely to bring.`,
    ),
    principle(
      "The price already holds a forecast",
      table(
        2,
        "What moves a share price.",
        ["News", "Moves the price?"],
        [
          ["The plan that everyone expected", "A little"],
          ["Profit grows as forecast", "A little"],
          ["A surprise: more growth, or less, than expected", "Yes"],
        ],
      ) +
        env(
          "note",
          "As on results day in session 3: news is what came, minus what was expected.",
        ),
      "A second principle. Every share price already holds a forecast. Buyers and sellers have argued about the future, and the price is where they met. So a share does not rise because a company is good, or because its profit grows. It rises when the future turns out better than the price assumed. The plan that everyone expected moves the price a little, if at all. A surprise moves it. This is the same rule as on results day in session three: news is what came, minus what was expected. Alex's whole job, in one line, is to work out what the price expects, and whether that is too much or too little.",
    ),

    ...RULES,

    example(
      "The plan, from outside",
      table(
        11,
        "Alex's estimate of what 30 cafés add to each share, after tax at 10%.",
        ["If the new cafés take", "Each share gains"],
        [
          ["430 orders a day, today's average", cents(plan.base)],
          [
            `${String(ALEX_NEAR_RIVAL)}, Alex's guess for cafés near the rival`,
            cents(plan.nearRival),
          ],
        ],
      ) +
        `<p>Alex can't see Sam's sites. The call said most lost orders were at about 30 cafés near the rival. Alex's café, from public numbers, is close to Sam's.</p>` +
        `<p>On the day, the share rose ten cents, from ${price(PRICE)} to ${price(PRICE_AFTER)}.</p>`,
      `Now the cases. In November, Harbour Roast announces thirty more cafés, in two steps, with a new loan. Alex cannot see Sam's site surveys. But Alex heard on the results call in October that the lost orders were mostly at about thirty cafés near a new rival, and guesses that those take about ${String(ALEX_NEAR_RIVAL)} orders a day. And Alex can build a café from public numbers: sales per café, the menu prices, and what a fit-out costs. It comes out close to Sam's, because the public numbers are good. If the new cafés are as busy as today's average, the plan adds about ${cents(plan.base)} to each share, after tax. If they do only as well as Alex's guess for the cafés near the rival, about ${cents(plan.nearRival)}. On the day, the share rose by ten cents, to four dollars ten. The market was hardly surprised. It had expected growth for months.`,
    ),
    example(
      "What the price already holds",
      cols(
        figure(
          levelBars({
            rows: [
              { label: "If profit never grew", value: noGrowth },
              { label: "Plus the plan, at today's average", value: atBest },
              { label: "The price after the news", value: PRICE_AFTER },
            ],
            unit: "dollars a share",
            show: price,
          }),
          2,
          "Harbour Roast's share, at 10%.",
        ),
        `<p>The price pays ${price(growthAfter)} for growth. If new cafés match today's average, the plan explains ${cents(plan.base)} of it.</p>` +
          `<p>The rest assumes ${hl("more growth")}: cafés after these, busier cafés, higher prices, or a lower rate than Alex's 10%.</p>`,
      ),
      `Case two: what the price already holds. With no growth, the share would be worth ${dollarsSay(noGrowth)}. Add the plan, with every new café as busy as today's average, and it reaches ${dollarsSay(atBest)}. The price is four dollars ten. So the plan explains only ${cents(plan.base)} of the ${dollarsSay(growthAfter)} that the price pays for growth. The rest assumes more: cafés after these thirty, busier cafés, higher prices, or investors who expect less than Alex's ten percent. Some of that may happen. Harbour Roast has grown before. But it is a lot to assume about a chain whose cafés near a rival are already struggling. The plan is good. The price had it in already, and more.`,
    ),
    example(
      "Sam says yes, Alex says hold",
      table(
        12,
        "The same plan, from two desks.",
        ["", "Sam, inside", "Alex, outside"],
        [
          [
            "The question",
            "Is the plan worth more than it costs?",
            "Is the share worth more than its price?",
          ],
          [
            "What they can see",
            "Every site and every café",
            "Only what is public",
          ],
          ["The answer", "Yes, in two steps", `Hold, target ${price(TARGET)}`],
        ],
      ) +
        `<p>Both are right. A plan can add value and still be ${hl("in the price already")}.</p>`,
      "Case three. Sam says yes. Alex says hold. Is one of them wrong? No. They answered different questions. Sam asked whether the cafés are worth more than they cost, and with the right sites they are. Alex asked whether the share is worth more than its price, and at four dollars ten it is not, because the price already pays for this plan and more. They also see different things. Sam can see every site and every café. Alex sees only what is public, and must not see more. This is what session one meant by five answers to one plan. When an inside analyst and an outside analyst disagree, look for the question each was asked before you decide who is right.",
    ),
    example(
      "Alex's note",
      table(
        13,
        "The first page of Alex's note.",
        ["Part", "What Alex writes"],
        [
          [
            "Headline",
            `Hold, target ${price(TARGET)}: a good plan, already in the price`,
          ],
          [
            "Reasons",
            `The cafés add ${cents(plan.nearRival)} to ${cents(plan.base)} a share. The price already pays far more for growth.`,
          ],
          ["Method", "19 times next year's profit, like the closest peer"],
          [
            "Risks",
            "Up: new cafés beat today's average. Down: the rival spreads.",
          ],
        ],
      ),
      `Case four: the first page of Alex's note. The headline carries the verdict: hold, target four dollars, a good plan, already in the price. Then the reasons: the new cafés add between ${cents(plan.nearRival)} and ${cents(plan.base)} a share, and the price already pays far more than that for growth. Then the method, so a reader can argue with it: nineteen times next year's profit, like the closest peer. And the risks, both ways. If the new cafés beat today's average, the share is worth more. If the rival opens near more cafés, less. Notice what is not there: no tip, no inside number, and no hint of Sam's sites. Everything in it could be checked by any reader with the public facts.`,
    ),
    example(
      "A real one: Microsoft, 1999 to 2016",
      table(
        14,
        "Microsoft. Its financial year ends in June.",
        ["Year to June", "2000", "2016"],
        [
          ["Sales", "$23.0bn", "$85.3bn"],
          ["Net profit", "$9.4bn", "$16.8bn"],
          [
            "Record price ÷ profit a share",
            "About 70, in 1999",
            "About 21 to 28, in 2016",
          ],
        ],
      ) +
        `<p>Its record close, $59.56 on 27 December 1999, was not beaten until 21 October 2016. Sales nearly quadrupled. The price had assumed even more. Dividends, paid from 2003, are left out here.</p>` +
        `<p class="small">Sources: Microsoft annual reports, 2000 and 2016; Fox Business, 21 October 2016.</p>`,
      "Last case, real. At the end of December nineteen ninety-nine, Microsoft's share price closed at a record. Allowing for later splits, when the company turned each share into two, that was fifty-nine dollars fifty-six. It did not close above it again until October twenty sixteen, almost seventeen years later. Was Microsoft a bad company in between? Far from it. Its yearly sales grew from twenty-three billion dollars to eighty-five billion, and its profit from about nine billion to nearly seventeen. But in nineteen ninety-nine, investors paid about seventy times its profit, and by twenty sixteen, between about twenty-one and twenty-eight, depending on whether some one-off charges are counted. The price had assumed even more growth than an excellent company delivered. Dividends, which began in twenty oh three, gave investors something back meanwhile, so their total return recovered sooner. Still: a good company, and for years, a bad share.",
    ),

    questionSlide({
      id: "fa8-peers",
      heading: "Fifteen times",
      stem: "A share costs $30 and should earn $2 a share next year. Similar companies cost 20 times next year's profit. What does that suggest?",
      options: [
        "It is cheaper than its peers, and that settles it",
        "It costs 60 times profit, so it is dear",
        "It may be cheap at 15 times, unless it deserves less",
        "It will rise by a third within a year",
      ],
      answer: 2,
      why: "$30 ÷ $2 = 15 times, below its peers. That may mean it is cheap, or that investors see slower growth or more risk. The comparison is where the questions start.",
      say: "A share costs 30 dollars and should earn 2 dollars a share next year. Similar companies cost 20 times next year's profit. What does that suggest? Tap the answer you think is right.",
      teaches: heading("Rules", "Compare with companies like it"),
    }),
    questionSlide({
      id: "fa8-assumes",
      heading: "What $25 assumes",
      stem: "A share will earn $1 a share next year. Investors expect 10% a year. It costs $25. What does the price assume?",
      options: [
        "That growth will add about $15 a share",
        "That profit will fall",
        "Nothing: $25 is its value with no growth",
        "That investors now expect 25% a year",
      ],
      answer: 0,
      why: "With no growth it would be worth $1 ÷ 10% = $10. The other $15 of the price pays for growth that has not happened yet.",
      say: "A share will earn 1 dollar a share next year. Investors expect 10 percent a year. It costs 25 dollars. What does the price assume? Tap the answer you think is right.",
      teaches: heading("Rules", "The gap is growth that the price assumes"),
    }),
    questionSlide({
      id: "fa8-exactly",
      heading: "Growth at exactly the rate",
      stem: "A company plans shops that will earn exactly the return its investors expect. Its profit will grow. Does the plan make a share worth more today?",
      options: [
        "Yes, because its profit will grow",
        "No: it adds nothing, as it earns only the rate",
        "No, it is worth less, because the shops cost money",
        "Yes, by as much as its profit grows",
      ],
      answer: 1,
      why: "Each shop is worth exactly what it costs, so the plan adds nothing today: the owners could have had the same return elsewhere. Growth adds value only when it earns more than the rate.",
      say: "A company plans shops that will earn exactly the return its investors expect. Its profit will grow. Does the plan make a share worth more today? Tap the answer you think is right.",
      teaches: heading("Rules", "Growth adds value only above the rate"),
    }),
    questionSlide({
      id: "fa8-mosaic",
      heading: "Alex's mosaic",
      stem: "Alex puts together the published accounts, the cafés listed on the company's website, and a café manager's passing remark that mornings are slow. Alex concludes that orders are still falling, which the company has not said. May Alex publish that view?",
      options: [
        "No: only the company may say how its orders are going",
        "Only after the company has agreed to it",
        "Yes: it is built from public facts and a detail that matters little alone",
        "No: anything a member of staff says is inside information",
      ],
      answer: 2,
      why: "Putting public facts together, with a detail that is not important on its own, is the analyst's own work. What Alex may not use is important news that the company has told nobody else.",
      say: "Alex puts together the published accounts, the cafés listed on the company's website, and a café manager's passing remark that mornings are slow. Alex concludes that orders are still falling, which the company has not said. May Alex publish that view? Tap the answer you think is right.",
      teaches: heading("Rules", "Never trade or write on inside information"),
    }),
    questionSlide({
      id: "fa8-banker",
      heading: "Before it is published",
      stem: "Which of these is not allowed before Alex's note is published?",
      options: [
        "Compliance checks the disclosures at the end of the note",
        "An editor shortens the reasons",
        "The firm's bankers ask Alex to raise the rating",
        "A colleague in research checks the sums in the model",
      ],
      answer: 2,
      why: "Bankers may not review or approve research before it is published, and certainly may not push for a rating. Compliance, editors and fellow analysts may help.",
      say: "Which of these is not allowed before Alex's note is published? Tap the answer you think is right.",
      teaches: heading(
        "Rules",
        "Kept apart: from bankers, and from your own trades",
      ),
    }),
  ],
};

export default deck;
