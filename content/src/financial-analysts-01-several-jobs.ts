import {
  cols,
  figure,
  hl,
  questionSlide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { RULES } from "./financial-analysts/01-rules";
import { chain, levelBars } from "./financial-analysts/charts";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
} from "./financial-analysts/common";
import { usdSay } from "./financial-analysts/harbour-roast";
import { OPENING_COST } from "./financial-analysts/statements";
import {
  brief,
  cafe,
  expansion,
  payback,
  thousands,
  thousandsSay,
} from "./financial-analysts/the-accounts";

/**
 * Session 1 of the financial analysts course: one title, several jobs. Principle: the reader and
 * the decision set the job. Rules: six kinds of analyst, what each may know, their clocks, the
 * craft they share, and how to read an advert. Cases: one request for 30 cafés on five desks. The
 * rules are in `01-rules.ts`, Harbour Roast's figures in `the-accounts.ts`, and the real facts in
 * `sources.md`.
 */

/** The bank wants operating profit to be at least this many times the interest. */
const BANK_LINE = 2.5;

const times = (n: number) => `${n.toFixed(1)}×`;

const deck: DeckSource = {
  id: "financial-analysts-01-several-jobs",
  version: 1,
  title: "One title, several jobs",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 1 of 10. Many people are called financial analysts, and they do quite different jobs. Three questions tell them apart. Then one request, for money to open 30 cafés, crosses five desks.",
      "Welcome to the course: what financial analysts do. There are ten sessions. We look at the working day, the responsibilities, the tools, and what success means. This first session is a map, because, financial analyst, is one title for several jobs. People who have it may work in a café chain, a bank, a broker or a pension fund, and they may never have met anyone who does the others' work. We start with the principle that tells them apart, then ten rules, then five cases, in which one request crosses five desks. Five questions close the session.",
    ),

    principle(
      "The reader sets the job",
      cols(
        figure(
          chain({
            boxes: [
              { title: "Numbers", lines: ["accounts, prices, plans"] },
              {
                title: "A recommendation",
                lines: ["do this, for this reason"],
              },
              { title: "A decision", lines: ["lend, buy, open, stop"] },
            ],
            links: ["the analyst works here", "the reader works here"],
          }),
          1,
          "What every analyst is part of.",
        ),
        `<p>An analyst turns numbers into a decision that ${hl("someone else")} makes.</p>` +
          `<p>So the job is set by the reader, not by the spreadsheet.</p>` +
          `<p>The same accounts give a lender one answer and an owner another. Both can be right.</p>`,
      ),
      "What do all financial analysts have in common? They turn numbers into a decision that someone else makes. Look at the two arrows. The analyst starts from numbers, such as accounts, prices and plans, and ends with a recommendation: do this, for this reason. Then a reader takes over, and decides. To lend or not. To buy or sell. To open a café or close it. That second arrow is why the job exists, and it is why the jobs differ. A lender and an owner can look at the same accounts and need different answers, and both can be right. So if you want to understand what an analyst does, do not begin with the spreadsheet. Nearly all of them have one open. Begin with the person who reads the result.",
    ),
    principle(
      "Three questions place any analyst",
      table(
        1,
        "The two people this course follows.",
        ["", "Sam", "Alex"],
        [
          ["Works", "Inside Harbour Roast", "At a broker"],
          ["Who reads it?", "The finance chief", "Fund managers"],
          [
            "What do they decide?",
            "What to spend, open and stop",
            "To buy, hold or sell the share",
          ],
          ["When?", "The month's end", "Results day"],
        ],
      ) +
        `<p>${hl("Harbour Roast")} is a made-up chain of 118 cafés, listed on the US stock market. Both will study the same three months of it.</p>`,
      "Three questions place any analyst. Who reads the work? What do they decide with it? And when? Meet the two people whom this course follows. Sam works inside a company called Harbour Roast, a chain of a hundred and eighteen cafés. We made it up, so that we can open its books. Sam's reader is the finance chief, who decides what to spend, what to open and what to stop, and the rhythm is the end of the month. Alex works at a broker, and has never been behind the counter. Alex's readers are fund managers, who decide whether to buy the shares, and the great day is results day. The same three months of the same company will keep both of them busy, with different questions. That is the plan for the whole course.",
    ),
    principle(
      "One title, 443,100 people",
      cols(
        figure(
          levelBars({
            rows: [
              { label: "Financial and investment analysts", value: 102_740 },
              { label: "Financial risk specialists", value: 117_330 },
            ],
            show: (v) => `$${(v / 1000).toFixed(0)}k`,
          }),
          2,
          "Median pay in the US, May 2025.",
        ),
        `<p>The US government counts <b>443,100</b> jobs under “financial analysts”, and splits them in only two: financial and investment analysts, and risk specialists.</p>` +
          `<p>It puts Sam and Alex in the same box.</p>` +
          `<p>The official list is a place to start. The three questions do the rest.</p>` +
          `<p class="small">Source: US Bureau of Labor Statistics.</p>`,
      ),
      "How many people have this title? The United States government counts four hundred and forty-three thousand one hundred jobs under the heading, financial analysts. The median pay was a little over a hundred thousand dollars in twenty twenty-five. Median means that half of them earn more, and half earn less. It splits the group in two: financial and investment analysts, and risk specialists, who earn somewhat more. And that is all. The duties it lists are a mixture. Recommending investments is there, which is Alex's world. So is studying a company's past and present numbers, which Sam does every day. But the list does not tell you that these two people have different readers, different hours, and different rules about what they may know. So let us draw a better map.",
    ),

    ...RULES,

    example(
      "One request, five desks",
      `<p>Harbour Roast wants ${brief(expansion.cost)} to open ${String(expansion.cafes)} cafés. </p>` +
        table(
          11,
          "The same request, read five ways.",
          ["Desk", "Asks"],
          [
            ["Sam, planning", "Will they earn more than they cost?"],
            ["The investment banker", "A loan, bonds or new shares?"],
            ["The lender, credit", "Can they pay us in a bad year?"],
            ["The lender, risk", "How much have we lent to cafés already?"],
            ["Alex, at the broker", "Is this already in the share price?"],
          ],
        ) +
        `<p>Alex hears of it last, when it is public.</p>`,
      `Now the cases. All of them follow one request. Harbour Roast wants ${usdSay(expansion.cost)}, to open thirty more cafés. Watch it cross five desks. Sam asks whether the new cafés will earn more than they cost. The investment banker, whom the company has hired, takes that as given, and asks how to raise the money: a loan, bonds, or new shares? At the bank that may lend, the credit analyst asks whether they can pay us in a bad year. Two floors up, the risk analyst does not look at Harbour Roast at all. The question there is: how much have we lent to cafés already? Those four work in secret, before anything is announced. Alex hears about it at the same moment as everybody else, and asks: is this already in the share price?`,
    ),
    example(
      "Sam: do they earn it back?",
      table(
        12,
        "If it is as busy as the average café.",
        ["One café", "Amount"],
        [
          ["Cost to open", thousands(OPENING_COST)],
          ["Cash it brings in, each year", thousands(cafe.cashIn)],
          ["Years to earn it back", payback.toFixed(1)],
        ],
      ) +
        `<p>Thirty of them bring in about ${brief(expansion.cashPerYear)} a year. At 7%, the interest on a loan is ${brief(expansion.interestPerYear)}, and the loan must be repaid too.</p>` +
        `<p>On paper, yes. Sam underlines four words: <b>if it is busy</b>.</p>`,
      `Case two, on Sam's desk. A café costs eight hundred thousand dollars to open. If it is as busy as the average one, it brings in ${thousandsSay(cafe.cashIn)} of cash a year. So it earns back its cost in about three and a half years, and it should last ten. Thirty of them would bring in about ${usdSay(expansion.cashPerYear)} a year, and if all the money is borrowed at seven percent, the interest is about one point seven. The loan has to be repaid as well, and there is room for that. On paper, that is a yes. But Sam knows something that is not on the page. At some cafés, orders have been falling. So Sam underlines four words: if it is busy. The finance chief needs the answer, and also needs to know what the answer stands on. Session seven makes this case properly.`,
    ),
    example(
      "The lender: what about a bad year?",
      cols(
        figure(
          levelBars({
            rows: [
              {
                label: "Now",
                value: Number(expansion.coverNow.toFixed(1)),
              },
              {
                label: "With the new loan",
                value: Number(expansion.coverAfter.toFixed(1)),
              },
            ],
            mark: {
              label: `the bank's line ${times(BANK_LINE)}`,
              value: BANK_LINE,
            },
            show: times,
          }),
          4,
          "How many times operating profit covers the interest.",
        ),
        `<p>Today, profit covers the interest ${times(expansion.coverNow)}. With the new loan, only ${times(expansion.coverAfter)}, under the bank's line.</p>` +
          `<p>The interest starts at once. The new cafés earn nothing until they open.</p>` +
          `<p><b>The lender's answer:</b> yes, for ten cafés now, and the rest when those ten are earning.</p>`,
      ),
      `Case three, at the bank. The credit analyst reads the same plan, and turns to a different number: how many times does operating profit cover the interest? Today it is about five times, which is comfortable. Now add the interest on ${usdSay(expansion.cost)}. It falls to about two. The bank likes to see at least two and a half. Why so low, if the cafés are such a good idea? Because the interest starts at once, and the new cafés earn nothing until they open. In between, the old cafés have to carry everything, and if they have one bad year, there is very little room. So the answer is not no. It is, yes, for ten cafés now, and the rest when those ten are earning. That is a lender's answer: less exciting, and much harder to lose money on.`,
    ),
    example(
      "Five answers, and nobody is wrong",
      table(
        13,
        "What each desk recommends.",
        ["Desk", "Recommends", "Because its reader"],
        [
          ["Sam", "Go, at the busiest sites", "wants cafés that earn"],
          ["Banker", "A loan, in two steps", "wants the money raised"],
          ["Credit", "Ten first, then the rest", "wants to be repaid"],
          ["Risk", "Yes, it is inside the limit", "watches all the loans"],
          ["Alex", "No change: hold", "pays only for what is new"],
        ],
      ) +
        `<p>One plan, five readers. They answered <b>different questions</b>.</p>`,
      "Case four: the answers. Sam says go, but only at the busiest sites, because the reader wants cafés that earn. The banker says, take a loan, in two steps, because the reader wants the money raised, on terms that a bank will accept. Credit says ten first, because its reader wants to be repaid. Risk says yes, because lending to cafés is still well inside the limit. And when it is announced, Alex tells the fund managers to hold. It is a sensible plan, and the share price has assumed for months that the company would grow. So there is nothing new to pay for. Five analysts, one plan, and five different answers. None of them is wrong. They answered different questions. Remember this when two experts disagree on the news. Ask first who each of them works for.",
    ),
    example(
      "Four adverts, one title",
      `<p>Each is headed “Financial analyst”. Which job is it?</p>` +
        table(
          14,
          "Lines from four made-up adverts.",
          ["The line", "The job"],
          [
            [
              "“Own the monthly forecast for our stores team”",
              "Planning and analysis",
            ],
            ["“Review new borrowers, and watch their covenants”", "Credit"],
            [
              "“Support live deals from pitch to closing”",
              "Investment banking",
            ],
            ["“Bring ideas to the portfolio manager”", "Fund"],
          ],
        ) +
        steps(["Who reads it?", "What do they decide?", "When?"]),
      "The last case: four adverts. We wrote them for the course, but you will find lines like these in real ones. Each is headed, financial analyst. Own the monthly forecast for our stores team. The reader is the stores team, the rhythm is the month, so this is planning inside a company. Review new borrowers, and watch their covenants. The reader is a lender, so this is credit. Support live deals from pitch to closing. The clock is a deal, so it is investment banking. And bring ideas to the portfolio manager. One reader, who decides what to own, so this is a fund. You did not need to know the firm, or even the industry. Who reads it, what do they decide, and when. In the next session we join Sam, on the first working day of October.",
    ),

    questionSlide({
      id: "fa1-oil",
      heading: "Forty oil companies",
      stem: "An analyst asks: “We have lent to 40 oil companies. What do we lose if the oil price halves?” What kind of analyst is this?",
      options: [
        "Risk",
        "Equity research",
        "Planning and analysis",
        "Investment banking",
      ],
      answer: 0,
      why: "The question is about many loans going wrong together, not about one borrower. That is risk. Its reader sets the limits.",
      say: "An analyst asks: we have lent to forty oil companies. What do we lose if the oil price halves? What kind of analyst is this? Tap the answer you think is right.",
      teaches: heading("Rules", "What if many go wrong at once? Risk"),
    }),
    questionSlide({
      id: "fa1-note",
      heading: "Three hundred readers",
      stem: "A note on an airline goes to 300 fund managers at seven in the morning, with a target price. Who wrote it?",
      options: [
        "An analyst at one of the funds",
        "The airline's planning team",
        "An analyst at a broker",
        "A credit analyst at a bank",
      ],
      answer: 2,
      why: "Many readers at many firms, and a target price: that is a broker's research. A fund's analyst writes for one portfolio manager, and publishes nothing.",
      say: "A note on an airline goes to three hundred fund managers at seven in the morning, with a target price. Who wrote it? Tap the answer you think is right.",
      teaches: heading("Rules", "Outside, for many readers: the broker"),
    }),
    questionSlide({
      id: "fa1-know",
      heading: "Before it is public",
      stem: "A chain's results come out next week. Who may already know its sales, and what must they do?",
      options: [
        "A broker's analyst, who may publish them",
        "Its own analyst, who must keep them secret",
        "A fund's analyst, who may trade on them",
        "Nobody at all, until results day",
      ],
      answer: 1,
      why: "The company's own analysts see the numbers first. In return they may not trade on them or hint at them. Brokers and funds wait for the public results.",
      say: "A chain's results come out next week. Who may already know its sales, and what must they do? Tap the answer you think is right.",
      teaches: heading("Rules", "Know what each one may know"),
    }),
    questionSlide({
      id: "fa1-lender",
      heading: "Two readers, one company",
      stem: "A company's plan could double its profit, or leave it unable to pay its debts. An owner likes it. Why might its lender not?",
      options: [
        "The lender has not read the accounts",
        "The lender wants the company to stay small",
        "Owners see private numbers, and lenders don't",
        "If it works, the lender gets only the interest",
      ],
      answer: 3,
      why: "The lender shares the bad outcome and not the good one. So credit analysts look hardest at the worst year.",
      say: "A company's plan could double its profit, or leave it unable to pay its debts. An owner likes it. Why might its lender not? Tap the answer you think is right.",
      teaches: heading("Rules", "Will we be paid back? Credit"),
    }),
    questionSlide({
      id: "fa1-disagree",
      heading: "Two experts disagree",
      stem: "Two good analysts study the same accounts. One says “lend less”. The other says “open more shops”. What should you ask first?",
      options: [
        "Which of them has the better spreadsheet?",
        "Who does each of them write for?",
        "Which of them has more experience?",
        "Whose numbers are more recent?",
      ],
      answer: 1,
      why: "They have the same numbers and different questions. One answers a lender, the other the company. Both can be right.",
      say: "Two good analysts study the same accounts. One says, lend less. The other says, open more shops. What should you ask first? Tap the answer you think is right.",
      teaches: heading("Cases", "Five answers, and nobody is wrong"),
    }),
  ],
};

export default deck;
