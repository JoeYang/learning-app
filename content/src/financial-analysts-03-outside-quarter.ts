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
import { RULES, about, cents } from "./financial-analysts/03-rules";
import { calendar, levelBars } from "./financial-analysts/charts";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
} from "./financial-analysts/common";
import {
  CONSENSUS_NEXT_SALES,
  CONSENSUS_PER_SHARE,
  CONSENSUS_SALES,
  GUIDANCE,
  pct,
} from "./financial-analysts/harbour-roast";
import { actual } from "./financial-analysts/the-quarter";

/**
 * Session 3 of the financial analysts course: a quarter with Alex, who covers Harbour Roast at a
 * broker. Principle: news is the gap between what came and what was expected. Rules: before
 * results day, on it, and after it, with one on Australia. Cases: the morning that Harbour Roast
 * reports, a real one from Nike, and a quiet day. The rules are in `03-rules.ts`, Harbour Roast's
 * figures in `the-quarter.ts`, and the real facts in `sources.md`.
 */

const guided = (GUIDANCE.low + GUIDANCE.high) / 2;

/** A result with the consensus as 100. */
const of100 = (result: number, expected: number) =>
  Math.round((result / expected) * 1000) / 10;

const news = [
  {
    name: "Sales",
    came: about(actual.sales),
    consensus: about(CONSENSUS_SALES),
    gap: actual.sales / CONSENSUS_SALES - 1,
    places: 1,
  },
  {
    name: "Profit per share",
    came: cents(actual.perShare),
    consensus: cents(CONSENSUS_PER_SHARE),
    gap: actual.perShare / CONSENSUS_PER_SHARE - 1,
    places: 0,
  },
  {
    name: "Guidance: next quarter's sales",
    came: `${about(GUIDANCE.low)} to ${about(GUIDANCE.high)}`,
    consensus: about(CONSENSUS_NEXT_SALES),
    gap: guided / CONSENSUS_NEXT_SALES - 1,
    places: 0,
  },
] as const;

const deck: DeckSource = {
  id: "financial-analysts-03-outside-quarter",
  version: 1,
  title: "Outside: a quarter with Alex",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 3 of 10. Alex covers Harbour Roast, a made-up café chain, at a broker. We follow the thirteen weeks from one results day to the next, and the first two hours of results day itself.",
      "Welcome to session three: a quarter with Alex. Alex is a financial analyst too, and has never been inside the company's offices. Alex works at a broker, and writes research for investors who may own the shares of Harbour Roast, our made-up chain of cafés. Sam's life turns around the end of the month. Alex's turns around results day, the morning on which a company tells the world how it did. We will see what happens in the weeks before, the hours of the day itself, and the long quiet stretch after. First the principle, then ten rules, then six cases, one of them real. Five questions close the session.",
    ),

    principle(
      "Results day is the exam",
      cols(
        figure(
          calendar({
            perRow: 4,
            cells: [
              { when: "Week 1", what: "Results day", tone: "amber" },
              { when: "Week 2", what: "Rivals report", tone: "amber" },
              { when: "Week 3", what: "Clients", tone: "blue" },
              { when: "Week 4", what: "Clients", tone: "blue" },
              { when: "Week 5", what: "Visit cafés" },
              { when: "Week 6", what: "Long study" },
              { when: "Week 7", what: "Long study" },
              { when: "Week 8", what: "Conference", tone: "blue" },
              { when: "Week 9", what: "Suppliers" },
              { when: "Week 10", what: "The model" },
              { when: "Week 11", what: "Preview", tone: "green" },
              { when: "Week 12", what: "Preview out", tone: "green" },
              { when: "Week 13", what: "Wait", tone: "green" },
            ],
          }),
          1,
          "Thirteen weeks for one company. A typical pattern.",
        ),
        `<p>Four mornings a year, everyone sees Alex's answer marked.</p>` +
          `<p>The weeks between are the study: cafés, suppliers, clients, the ${hl("model")}.</p>` +
          `<p>Alex covers several companies, so the exams overlap.</p>`,
      ),
      "Think of results day as an exam, and of the quarter as the time to study. Four mornings a year, Harbour Roast publishes its numbers, and everyone can see whether Alex had understood the company. The week after, its rivals report, and that tells you something about Harbour Roast as well. Then come the clients, who want to talk it through. After that it gets quiet, and the real study begins: visits to cafés, one long piece of work, a conference, conversations with suppliers, and the model. The model is Alex's own spreadsheet of the company, with a forecast in it. Then a preview, which says what to expect, and the wait. This is the pattern for one company. Alex covers several, so in the busy weeks there is an exam almost every day.",
    ),
    principle(
      "The price already holds what people expect",
      table(
        1,
        "Three companies, all with profit up 10%. All made up.",
        ["Profit", "Was expected", "The news", "The share"],
        [
          ["Up 10%", "Up 10%", "None", "Hardly moves"],
          ["Up 10%", "Up 15%", "Worse", "Often falls"],
          ["Up 10%", "Up 5%", "Better", "Often rises"],
        ],
      ) +
        `<p>${hl("News = what came − what was expected.")}</p>` +
        `<p>The ${hl("consensus")} is the average of what the analysts who follow a company expect. It is the usual yardstick.</p>`,
      "Here is the idea that the whole job rests on. The price of a share already holds what people expect. Take three companies. Each one reports that profit is up ten percent. If everyone expected ten, there is no news, and the share hardly moves. If people had expected fifteen, then ten is a disappointment, and the share often falls, on a morning when the company announces growth. And if they had expected five, it is good news. The same result, and three different days. So what counts is the gap between what came and what was expected. The usual yardstick is the consensus, the average forecast of the analysts who follow the company. Alex's own forecast is one of the numbers inside it. And a client can read the result for free. What they pay for is someone who can explain the gap.",
    ),
    principle(
      "Broker and fund, side by side",
      table(
        2,
        "Two outside analysts, reading the same release.",
        ["", "Alex, at a broker", "At a fund"],
        [
          ["Reader", "Many clients", "One portfolio manager"],
          [
            "Within the hour",
            "Publishes a note",
            "Says: buy more, keep, or sell",
          ],
          [
            "Follows",
            "One or two industries, in depth",
            "Many more, and some deeply",
          ],
          ["If wrong", "Clients stop calling", "The fund loses money"],
        ],
      ) +
        `<p>They speak on results day. The fund's analyst asks, Alex answers, and Alex learns what the big owners are worried about.</p>`,
      "Alex is not the only analyst who is awake early. At the funds that own the shares, other analysts read the same release. Their day looks similar, and it ends differently. Alex writes for many clients, and publishes. The fund's analyst tells one portfolio manager: buy more, keep it, or sell. Alex follows one industry all the time, and knows it better than almost anyone outside. The fund's analyst may have to watch many more, and goes deep on a few. If Alex is wrong, clients slowly stop calling. If the fund's analyst is wrong, the fund loses money, and it shows the same day. They need each other. On results day they talk. The fund gets a quick and detailed answer, and Alex hears what the largest owners are worried about. Neither will find that in the release.",
    ),

    ...RULES,

    example(
      "07:00, Harbour Roast reports",
      table(
        7,
        "The first five minutes.",
        ["", "Reported", "Consensus", "Gap"],
        news.map((n) => [n.name, n.came, n.consensus, pct(n.gap, n.places)]),
      ) +
        `<p>The headline on the release: “Harbour Roast grows sales 7%, and profit by more than 80%.”</p>` +
        `<p>True, against last year. Alex measures against what was <b>expected</b>: sales a little short, profit well over, and the guidance about 4% under.</p>`,
      "Now the cases. Seven in the morning, two and a half hours before the market opens. Harbour Roast reports. The headline says that sales grew seven percent, and that profit grew by more than eighty. All of that is true, against last year. Alex skips it, goes to the tables, and fills in three rows. Sales: thirty-one point four million dollars, against a consensus of thirty-one point six. A little short. Profit per share: four point seven cents, against four point two. Well over. And then the guidance. The company expects next quarter's sales to be between thirty-one and a half and thirty-two and a half million. The consensus was thirty-three point four. Take the middle, and that is four percent short. So there is one small miss, one large beat, and one warning. Alex has about twenty minutes to say which of them matters.",
    ),
    example(
      "07:10, which one matters?",
      cols(
        figure(
          levelBars({
            rows: [
              { label: "Sales", value: of100(actual.sales, CONSENSUS_SALES) },
              {
                label: "Profit per share",
                value: of100(actual.perShare, CONSENSUS_PER_SHARE),
              },
              {
                label: "Guidance",
                value: of100(guided, CONSENSUS_NEXT_SALES),
              },
            ],
            mark: { label: "consensus = 100", value: 100 },
          }),
          3,
          "Harbour Roast, against what was expected.",
        ),
        `<p><b>The beat:</b> half a cent a share, about $0.1m in all. Sales were short, so it came from costs: coffee was cheaper than people had feared.</p>` +
          `<p><b>The warning:</b> next quarter's sales, $1.4m lower than people thought.</p>` +
          `<p><b>Alex's own sum:</b> menu prices rose 4.6%, and sales per café are flat. So orders per café fell about 4%.</p>`,
      ),
      "Ten past seven. Which one matters? The tallest bar is the beat, and it is the one that the headlines will use. So Alex asks how it beat. Sales were short, so the extra profit did not come from customers. It came from costs. Coffee was cheaper than people had feared. That is worth half a cent a share, and with twenty million shares, about a hundred thousand dollars. It is welcome, and the price of coffee can go up again. Then the guidance. Next quarter's sales will be about one point four million lower than people thought. And one sum of Alex's own. Menu prices rose four point six percent in July, and sales per café are the same as a year ago. So people must be ordering less, by about four percent. Last week Alex wrote: I would change my mind if orders per café have fallen by more than three percent. That is the story.",
    ),
    example(
      "07:25, the first note",
      env(
        "example",
        `<p><b>Harbour Roast: a beat on costs, and a warning on customers.</b></p>` +
          `<p>Profit per share ${cents(actual.perShare)}, against ${cents(CONSENSUS_PER_SHARE)} expected. Sales ${about(actual.sales)}, against ${about(CONSENSUS_SALES)}.</p>` +
          `<p>Cheaper coffee made the beat. We estimate that orders per café fell about 4%. Guidance is 4% under the consensus.</p>` +
          `<p>We expect the shares to open lower. Our forecast and rating are <b>under review</b> until after the call at 08:30.</p>`,
        { title: "07:25, approved 07:31", label: "First note" },
      ) + `<p>The answer, the reason, and what Alex does not know yet.</p>`,
      "Twenty-five past seven: the first note. It has a few lines of numbers, and one idea, and the idea is in the title. A beat on costs, and a warning on customers. A client who reads only that line has the story. Then the facts, each beside what was expected. Then the reason. Notice the words: we estimate that orders per café fell about four percent. The company did not say so. Alex worked it out from the sales, the number of cafés and the menu prices, and the note says that it is an estimate. Last, what happens now. The rating is under review until after the call. It would be easy to sound more certain than that, and it would be wrong. At seven thirty-one the note is approved, and it goes out. Two hours are left before the market opens.",
    ),
    example(
      "08:30, one question",
      table(
        8,
        "Alex has three questions, and time for one.",
        ["Question", "What each answer would change"],
        [
          [
            "“Will you open more cafés next year?”",
            "Little. They have already said yes",
          ],
          ["“Why is there so much stock?”", "Timing. The beans get used"],
          [
            "“Where are you losing orders?”",
            "Everywhere: a weak brand, every year is lower. Some cafés: a local problem",
          ],
        ],
      ) +
        `<p>Alex asks the third. The finance chief: “Mostly at about 30 cafés, where a rival has opened nearby.”</p>` +
        `<p>Now everyone knows, and everyone's forecast has to change.</p>`,
      "Half past eight, the call. Alex has three questions, and will probably get one. Will you open more cafés next year? The company has said so already. Why is there so much stock? Beans were bought early, and they will be used. And: where are you losing orders? Think about the two possible answers. If orders are falling everywhere, people are going off the brand, and every future year is smaller. If they are falling in a few places, it is a local problem, and perhaps it can be fixed. Those two answers lead to very different values, so that is the question. Alex asks it. The finance chief says: mostly at about thirty cafés, where a rival has opened nearby. Now everybody on the call knows, and every forecast has to change. In session five, you will see Sam find the same thing from the inside.",
    ),
    example(
      "A real one: Nike, June 2024",
      cols(
        figure(
          levelBars({
            rows: [
              { label: "Sales", value: 98 },
              { label: "Adjusted earnings per share", value: 122 },
            ],
            mark: { label: "consensus = 100", value: 100 },
          }),
          4,
          "Nike, the quarter to 31 May 2024.",
        ),
        `<p>Earnings beat by 22%. Sales missed by 2%.</p>` +
          `<p>Then the guidance: sales in the new year <b>down</b> by a mid-single-digit percentage. Analysts had expected a small rise.</p>` +
          `<p>The next day the share fell <b>20%</b>.</p>` +
          `<p class="small">Nike's 8-K of 27 June 2024. Consensus and guidance: CNBC. Share price: Al Jazeera.</p>`,
      ),
      "A real one, with the same shape. On the twenty-seventh of June, twenty twenty-four, after the market had closed, Nike reported its quarter. Leaving out the cost of a reorganisation, it earned one dollar and one cent a share. Analysts had expected eighty-three cents. That is a beat of more than twenty percent. Sales were twelve point six billion dollars, about two percent short. If you had only those two numbers, you might have called it a good evening. Then came the guidance. Nike said that its sales in the new financial year would fall, by a mid-single-digit percentage, which means about five. Analysts had expected a small rise. The next day, the share fell twenty percent. One quarter of earnings was much better than people thought, and the year ahead was worse. The market looked at the year.",
    ),
    example(
      "A quiet Tuesday in week 7",
      table(
        9,
        "A typical day. Alex is made up, and the mix is usual.",
        ["Time", "Work"],
        [
          ["07:00", "News and prices"],
          ["07:30", "The morning meeting: two minutes to speak"],
          ["09:00", "Two clients call: coffee prices"],
          ["10:30", "Long study: what does a new rival do to a café?"],
          ["13:00", "Count the queue at two cafés"],
          ["15:00", "A fund visits, with eleven questions"],
          ["17:00", "One hour on the model"],
        ],
      ) +
        `<p>No results, no deadline. Days like this decide how good the next results day will be.</p>`,
      "The last case is a day on which nothing happens. It is a typical one, put together for the course. At seven, news and prices. Half past seven, the morning meeting, where each analyst has a minute or two to tell the people who talk to clients what matters today. Nine o'clock, two clients call. Coffee prices are up, so what does it mean for Harbour Roast? Then a piece of long study. What happens to a café when a rival opens next door? Nobody has asked for it yet. After lunch, Alex stands across the street from two cafés and counts. At three, a fund visits, with eleven questions. Then an hour on the model. There was no deadline anywhere in that day. But when the finance chief says, a rival has opened nearby, Alex will already know what that does to a café. The exam is passed on a quiet Tuesday.",
    ),

    questionSlide({
      id: "fa3-airline",
      heading: "Up twenty percent",
      stem: "An airline reports profit up 20%. Analysts had expected 30%. Nothing else is new. What is the share most likely to do?",
      options: [
        "Rise by about 20%",
        "Fall: people expected more",
        "Stay still: profit is profit",
        "Rise a little, because it is still growth",
      ],
      answer: 1,
      why: "The price already held a rise of 30%. The news is the gap, and the gap is bad, though the profit is higher than last year.",
      say: "An airline reports that profit is up twenty percent. Analysts had expected thirty. Nothing else is new. What is the share most likely to do? Tap the answer you think is right.",
      teaches: heading(
        "Principle",
        "The price already holds what people expect",
      ),
    }),
    questionSlide({
      id: "fa3-tax",
      heading: "Four cents of tax",
      stem: "A company beat the consensus by 3 cents a share. A lower tax bill, this once, was worth 4 cents. What does that tell you?",
      options: [
        "Without it, the result was 1 cent short",
        "It will beat by about 3 cents again next quarter",
        "The consensus was too high",
        "The business itself did 7 cents better",
      ],
      answer: 0,
      why: "Take out what will not come again: 3 − 4 = −1. Without the tax bill it was a small miss. Always ask how it beat.",
      say: "A company beat the consensus by three cents a share. A lower tax bill, this once, was worth four cents. What does that tell you? Tap the answer you think is right.",
      teaches: heading("Rules", "Ask how it beat"),
    }),
    questionSlide({
      id: "fa3-first-thing",
      heading: "The release lands",
      stem: "It is 07:00, and the results of a company that you cover are out. What do you do first?",
      options: [
        "Call your largest client with the headline",
        "Change the rating before anybody else does",
        "Read it from the top, starting with the managers' comments",
        "Read the tables in your own order, beside the forecasts",
      ],
      answer: 3,
      why: "Your own fixed order, set against what was expected, shows the news and what is missing. The top of the release shows what the company wants you to see.",
      say: "It is seven in the morning, and the results of a company that you cover are out. What do you do first? Tap the answer you think is right.",
      teaches: heading("Rules", "Read every release in the same order"),
    }),
    questionSlide({
      id: "fa3-gym",
      heading: "One question for the gym",
      stem: "A gym chain's sales grew, but its number of members was flat. You get one question on the call. Which is best?",
      options: [
        "“Congratulations! What are you proudest of this year?”",
        "“Where do you see the industry in ten years?”",
        "“How much of the growth was price, and are members leaving faster?”",
        "“Could you repeat the sales figure?”",
      ],
      answer: 2,
      why: "Its answer changes the forecast: growth from price alone is hard to repeat, and leavers may be hidden behind new members. The others bring a speech, or something you can look up.",
      say: "A gym chain's sales grew, but its number of members was flat. You get one question on the call. Which is best? Tap the answer you think is right.",
      teaches: heading("Rules", "One question on the call"),
    }),
    questionSlide({
      id: "fa3-dinner",
      heading: "At dinner",
      stem: "A friend who works at a company you cover tells you next week's sales figure. It is very good. What do you do?",
      options: [
        "Raise your forecast, without saying why",
        "Don't use it or pass it on, and tell compliance",
        "Tell only your largest client",
        "Wait a day, then publish it",
      ],
      answer: 1,
      why: "It is important, and it is not public. Using it in any form, even in a quiet change to a forecast, crosses the line. Stop, and tell compliance.",
      say: "A friend who works at a company you cover tells you next week's sales figure. It is very good. What do you do? Tap the answer you think is right.",
      teaches: heading("Rules", "In the quiet weeks, dig"),
    }),
  ],
};

export default deck;
