import {
  hl,
  questionSlide,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { RULES } from "./financial-analysts/10-rules";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
} from "./financial-analysts/common";
import { firstStep } from "./financial-analysts/the-case";
import { TARGET, price } from "./financial-analysts/the-share";
import {
  KIM,
  LEE,
  SIX_MONTHS_ON,
  STOP_BELOW,
  goesOn,
  scorecard,
} from "./financial-analysts/the-year";

/**
 * Session 10 of the financial analysts course: what good looks like. Principle: success is a
 * better decision by the reader, which is hard to count, so each desk counts stand-ins, and the
 * stand-ins shape what people do. Rules: inside, at a broker, at a fund, the rules on pay, levels,
 * and judging decisions. Cases: two analysts' years, Sam's review, six months after the first
 * step, the research scandal settled in 2003, and the course in one table. The rules are in
 * `10-rules.ts`, the figures in `the-year.ts`.
 */

const kim = scorecard(KIM);
const lee = scorecard(LEE);
const errorText = (v: number) => `${v.toFixed(1)}%`;
const secondStep = goesOn(SIX_MONTHS_ON);

const deck: DeckSource = {
  id: "financial-analysts-10-what-good-looks-like",
  version: 1,
  title: "What good looks like",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 10 of 10. Success is a better decision by the reader. It is hard to count, so each desk counts something nearby, and that shapes what analysts do. How Sam and Alex are judged, and how the café plan turned out.",
      "Welcome to the last session: what good looks like. You asked what the criteria of success are. They are not quite what you might expect, and they differ between the two desks. We will see how Sam is judged inside the company, how Alex is judged at the broker, and how an analyst at a fund is judged. Then we will see how the café plan turned out. First two principles, then ten rules, then five cases, one of them a real scandal. Five questions close the session, and the course.",
    ),

    principle(
      "Success is a better decision by the reader",
      table(
        1,
        "What success means on each desk.",
        ["Desk", "The reader", "A better decision"],
        [
          [
            "Sam, inside",
            "The board, the managers",
            "Open the right cafés, stop the wrong ones",
          ],
          [
            "Alex, at a broker",
            "Fund managers",
            "Buy, hold or sell at better prices",
          ],
          [
            "An analyst at a fund",
            "One portfolio manager",
            "Own the shares that do best",
          ],
        ],
      ) +
        `<p>It is ${hl("hard to count")}: the decision is someone else's, its result comes months later, and luck plays a part.</p>`,
      "Here is the principle, and it goes back to session one. An analyst turns numbers into a decision that someone else makes. So success is a better decision by that reader. For Sam, it means the board opens the right cafés and stops the wrong ones. For Alex, it means fund managers buy, hold or sell at better prices. For an analyst at a fund, it means the manager owns the shares that do best. The trouble is that this is hard to count. The decision belongs to someone else. Its result comes months or years later. And luck plays a large part. So nobody can simply add it up at the end of the year.",
    ),
    principle(
      "Stand-ins shape what people do",
      table(
        2,
        "What each stand-in rewards, when it is pushed too far.",
        ["Stand-in", "Pushed too far, it rewards"],
        [
          ["Accurate forecasts", "Safe forecasts, close to everyone else's"],
          ["Reports sent", "Many reports, needed or not"],
          ["Votes from clients", "Time with clients, less on research"],
          ["Banking fees", "Friendly ratings"],
        ],
      ) +
        `<p>Firms count what they can, and people learn to ${hl("aim at the count")}.</p>`,
      "A second principle. Because success is hard to count, each desk counts something nearby: a stand-in. Forecast accuracy, reports sent on time, votes from clients, fees. Each is a fair sign of good work, until people are paid for it. Then they start to aim at the count itself. Reward accuracy alone, and forecasts huddle close to everyone else's, where nobody is far wrong. Reward reports, and you get many reports. Reward votes, and analysts spend their days with clients rather than on research. Reward banking fees, and ratings turn friendly, as a real case will show. The idea is known as Goodhart's law, after the economist Charles Goodhart. In a common phrasing: when a measure becomes a target, it stops being a good measure.",
    ),

    ...RULES,

    example(
      "Two analysts' years",
      table(
        11,
        "Two analysts in Harbour Roast's finance team, over the same year.",
        ["", KIM.name, LEE.name],
        [
          [
            "Forecast errors, average size",
            errorText(kim.size),
            errorText(lee.size),
          ],
          ["Bias", errorText(kim.bias), errorText(lee.bias)],
          [
            "Monthly packs on time",
            `${String(kim.onTime)} of 12`,
            `${String(lee.onTime)} of 12`,
          ],
          ["Asked into a decision", String(kim.asked), String(lee.asked)],
          [
            "Decisions the work changed",
            String(kim.changed),
            String(lee.changed),
          ],
        ],
      ) +
        `<p>${KIM.name}'s numbers were better. ${LEE.name}'s year was better: the work ${hl("reached decisions")}.</p>`,
      `Now the cases. First, two analysts in Harbour Roast's finance team, over the same year. ${KIM.name}'s forecasts missed by one percent on average, ${LEE.name}'s by one and a half, and neither was biased. ${KIM.name} sent every monthly pack on time, ${LEE.name} all but one. On every count that is easy to make, ${KIM.name} wins. But nobody asked ${KIM.name} into a decision all year. Managers asked ${LEE.name} into six, and ${LEE.name}'s work changed two of them: a supplier contract, and the timing of a price rise. Who had the better year? ${LEE.name}. ${KIM.name}'s numbers were better, and both were good enough. Above that floor, what counts is whether the work reaches the decision.`,
    ),
    example(
      "Five lines of Sam's review",
      table(
        12,
        "Sam's year-end review, and what each line measures.",
        ["The line", "What it measures"],
        [
          ["Forecasts within 2% in all four quarters", "Accuracy"],
          ["The pack out on day 9, every month", "Reliability"],
          ["Trained the new analyst in the close", "Ownership"],
          ["Asked to join the pricing review", "Trust"],
          [
            "Café case: approved in two steps, with a stop rule",
            "A better decision",
          ],
        ],
      ) +
        `<p>The first four are stand-ins. Only the last measures ${hl("what the job is for")}, and it is the hardest to write down.</p>`,
      "Case two: five lines of Sam's review at the end of the year. Forecasts within two percent in all four quarters: that measures accuracy. The pack out on day nine, every month: reliability. Trained the new analyst in the monthly close: ownership. Asked to join the review of menu prices: trust. And the café case, approved in two steps, with a stop rule: a better decision. The first four are stand-ins, and good ones. Only the last measures what the job is for. Notice that it is also the hardest line to write. It took a year, a board, and a story. A review with only the first four lines would describe a reliable analyst, not a valuable one.",
    ),
    example(
      "Six months later",
      table(
        13,
        "How the plan turned out, and how each desk is judged.",
        ["", "Sam, inside", "Alex, outside"],
        [
          [
            "The call",
            `${String(firstStep.cafes)} cafés first; stop if under ${String(STOP_BELOW)} orders`,
            `Hold, target ${price(TARGET)}`,
          ],
          [
            "Six months after opening",
            `The first ${String(firstStep.cafes)} average ${String(SIX_MONTHS_ON)}: ${secondStep ? "the second step goes ahead" : "the plan stops"}`,
            "The share is close to the target",
          ],
          [
            "Judged by",
            "Whether the board decided better",
            "Clients' votes, more than the price",
          ],
        ],
      ) +
        `<p>Both calls were good ${hl("whatever the outcome")}: they would have held up if the cafés had done worse.</p>`,
      `Case three: six months after the first cafés opened. Harbour Roast's first ${String(firstStep.cafes)} new cafés average ${String(SIX_MONTHS_ON)} orders a day, above the ${String(STOP_BELOW)} that the stop rule asked for, so the second step goes ahead. That is below the four hundred and forty-five that the case assumed for sites with no rival, and it did not matter. Sam's case was a success because the decision was safe either way. Had the cafés done worse, the board would have stopped at fifteen, with little lost. Outside, the share is close to Alex's target. One call over six months says little, and Alex's year is judged mostly by clients' votes. What they remembered was Alex's question on the results call, about where orders had fallen. Neither call depended on luck. That is the mark of good work: it holds up when the outcome could have gone the other way.`,
    ),
    example(
      "A real one: when banking steered research, 2003",
      table(
        14,
        "The Global Research Analyst Settlement, April 2003.",
        ["", "What happened"],
        [
          ["Who", "Ten of the largest US brokers"],
          [
            "What was wrong",
            "Banking's “inappropriate influence” over research; reports with “exaggerated or unwarranted claims”",
          ],
          ["Paid", "About $1.4bn, $432.5m of it for independent research"],
          [
            "Changed",
            "Research apart from banking; no analyst pay based on banking revenue",
          ],
        ],
      ) +
        `<p>Two star analysts were barred for life. The stand-in had been ${hl("banking")}.</p>` +
        `<p class="small">Sources: SEC press releases 2003-54 and 2003-56.</p>`,
      "Last case but one, and real. Around two thousand, at some of the largest brokers in America, research came under the sway of the firms' banking business, which earned large fees from the same companies the analysts wrote about. In April two thousand three, regulators settled with ten firms. They found what they called inappropriate influence by investment banking over research analysts, and reports with exaggerated or unwarranted claims about the companies. In one case, published ratings ran against the analyst's own negative views, expressed in private. The firms paid about one point four billion dollars, about four hundred and thirty million of it to buy independent research for investors. From then on, research had to be kept apart from banking, and an analyst's pay could not be based, directly or indirectly, on banking revenue. Two of the best-known analysts of the time were fined and barred from the industry for life. When banking became the stand-in for success, the research followed it.",
    ),
    example(
      "The course in one table",
      table(
        15,
        "Your five questions, answered from both desks.",
        ["", "Sam, inside", "Alex, outside"],
        [
          ["The job", "Help managers decide", "Help investors decide"],
          ["The day", "Paced by the monthly close", "Paced by results season"],
          [
            "Responsible for",
            "Explain, forecast, judge projects",
            "Explain, forecast, value shares",
          ],
          [
            "Tools",
            "Ledger, queries, Excel, planning software",
            "Filings, a data service, Excel",
          ],
          [
            "Success",
            "Better decisions by managers; the sign: asked first",
            "Better decisions by investors; the sign: clients' votes",
          ],
        ],
      ) + `<p>The same craft, for ${hl("two readers")}.</p>`,
      "Last case: the whole course in one table. What is the job? For Sam, helping managers decide; for Alex, helping investors decide. What is the day like? Sam's is paced by the monthly close, and Alex's by results season. What are they responsible for? Both explain what happened and forecast what comes next. Sam judges projects, such as the cafés, and Alex values shares. What tools do they use? Sam, the ledger, queries, Excel and planning software; Alex, filings, a data service and Excel. And what is success? For both, a better decision by the reader. Its sign for Sam is being asked before decisions are made; for Alex, the votes of clients. The same craft, for two readers. Whichever desk you meet, start by asking who reads the work, and what they decide.",
    ),

    questionSlide({
      id: "fa10-count",
      heading: "Counting reports",
      stem: "A finance team ranks its analysts by how many reports each one sends a month. What is it most likely to get?",
      options: [
        "Better forecasts",
        "More reports, needed or not",
        "Fewer, deeper reports",
        "Analysts asked into more decisions",
      ],
      answer: 1,
      why: "People aim at what they are counted on. A count of reports rewards reports, whether or not anyone uses them.",
      say: "A finance team ranks its analysts by how many reports each one sends a month. What is it most likely to get? Tap the answer you think is right.",
      teaches: heading("Principle", "Stand-ins shape what people do"),
    }),
    questionSlide({
      id: "fa10-sign",
      heading: "The best sign",
      stem: "Which is the best sign that an analyst inside a company is doing well?",
      options: [
        "Sends the most reports",
        "Built the biggest model",
        "Is asked before decisions are made",
        "Works the longest hours",
      ],
      answer: 2,
      why: "Being asked while the choice is still open means the work reaches decisions. The others can be true of an analyst whose work nobody uses.",
      say: "Which is the best sign that an analyst inside a company is doing well? Tap the answer you think is right.",
      teaches: heading("Rules", "Inside: asked before the decision"),
    }),
    questionSlide({
      id: "fa10-paid",
      heading: "Who is paid more?",
      stem: "At the same broker, one analyst has the most accurate forecasts in the industry. Another is ranked first by clients. On the evidence of this session, who is likely paid more?",
      options: [
        "The most accurate",
        "The one ranked first by clients",
        "Both the same: pay is set by level",
        "Neither: pay rests on banking deals",
      ],
      answer: 1,
      why: "In the survey, rankings and votes were named far more often than accurate forecasts, and the study of pay found no evidence that pay rose with accuracy, though less accurate analysts were more likely to leave.",
      say: "At the same broker, one analyst has the most accurate forecasts in the industry. Another is ranked first by clients. On the evidence of this session, who is likely paid more? Tap the answer you think is right.",
      teaches: heading("Rules", "A study of pay at a large bank"),
    }),
    questionSlide({
      id: "fa10-luck",
      heading: "A lucky call",
      stem: "An analyst said buy because a new product would sell well. It flopped, but the share doubled when a rival bid for the company. How should the call be judged?",
      options: [
        "A good call: the share doubled",
        "Lucky: its reasons were wrong",
        "A bad call, because the share should have fallen",
        "It cannot be judged without the price target",
      ],
      answer: 1,
      why: "The outcome was good for a reason the analyst did not foresee. A scorecard of reasons and outcomes shows whether the reasons tend to be right.",
      say: "An analyst said buy because a new product would sell well. It flopped, but the share doubled when a rival bid for the company. How should the call be judged? Tap the answer you think is right.",
      teaches: heading("Rules", "Judge the decision, not only the outcome"),
    }),
    questionSlide({
      id: "fa10-senior",
      heading: "What is missing?",
      stem: "A senior analyst's forecasts are good, but each month a manager must tell them what to update and find the problems. What has the analyst not yet shown?",
      options: [
        "Accuracy",
        "Ownership: running the area unsteered",
        "Speed",
        "Enough years in the job",
      ],
      answer: 1,
      why: "A senior analyst is judged on running an area without being steered: the work is reviewed, not redone. Correct work is taken for granted at that level.",
      say: "A senior analyst's forecasts are good, but each month a manager must tell them what to update and find the problems. What has the analyst not yet shown? Tap the answer you think is right.",
      teaches: heading("Rules", "By level: correct, then owned, then trusted"),
    }),
  ],
};

export default deck;
