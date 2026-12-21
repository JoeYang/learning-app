import { cols, env, figure, hl, steps, table } from "@joes-learning-app/kits";
import { levelBars } from "./charts";
import { rule } from "./common";
import { RATE } from "./the-case";
import {
  PEERS,
  PRICE,
  TARGET,
  atPe,
  dollarsSay,
  earnings,
  growthInPrice,
  noGrowth,
  noGrowthAt,
  pe,
  price,
} from "./the-share";

const cents = (dollars: number) => `${String(Math.round(dollars * 100))} cents`;
const times = (multiple: number) => `${multiple.toFixed(0)}×`;

/** The ten rules of session 8, what the share is worth, and one slide on Australia. */
export const RULES = [
  rule(
    "Price ÷ profit: the P/E",
    table(
      3,
      "Harbour Roast's share, before any news.",
      ["", "Amount"],
      [
        ["Share price", price(PRICE)],
        ["Profit a share, next year", cents(earnings)],
        ["<b>Price ÷ profit</b>", `<b>${times(pe)}</b>`],
      ],
    ) +
      `<p>The ${hl("P/E")} says how many years of next year's profit a buyer pays. At a 10% rate, a business that never grew would cost about 10. Investors pay ${times(pe).replace("×", "")} because they expect growth.</p>`,
    `Rule one: divide the price by the profit. This is the price to earnings ratio, P E for short, the most quoted number in equity research. Harbour Roast's share costs four dollars. Alex expects it to earn about ${cents(earnings)} a share next year, so the share costs about nineteen times next year's profit. Put another way, a buyer pays nineteen years of that profit up front. At a rate of ten percent, a business that never grew would be worth about ten times its profit, as rule three will show. Investors pay nineteen because they expect profit to grow. Analysts usually use next year's profit, because the price is about the future. Be careful when you read a P E ratio in the news: some use last year's profit, and the two can be far apart.`,
  ),
  rule(
    "Compare with companies like it",
    table(
      4,
      "Three café chains on the market. Made up.",
      ["Peer", "What it is like", "Price ÷ profit"],
      PEERS.map((p) => [p.name, p.note, times(p.pe)]),
    ) +
      `<p>At 16× to 22×, Harbour Roast would be worth ${price(atPe(16))} to ${price(atPe(22))} a share.</p>` +
      `<p>Choose peers by ${hl("growth and risk")}, not only by what they sell.</p>`,
    `Rule two: compare with companies like it. Three other café chains are on the market. A grows twice as fast as Harbour Roast, and its shares cost thirty times profit. B is much like Harbour Roast, at nineteen. C is slower and has more debt, at thirteen. Which is the right comparison? Not the average of all three. A costs more because investors expect more growth, and C less because they see more risk. So Alex leans on B, and uses a band around it. At sixteen to twenty-two times next year's profit, Harbour Roast would be worth between ${dollarsSay(atPe(16))} and ${dollarsSay(atPe(22))} a share. This is quick and widely used. Its weakness is that if the whole market is too dear, every peer is too dear with it.`,
  ),
  rule(
    "Or value the cash itself",
    `<p>A share is a claim on the company's future cash. Value it as Sam valued a café: ${hl("discount it")}.</p>` +
      `<p>If profit never grew, the company would spend only on repairs, and could pay out all of it. Then:</p>` +
      `<p>value = profit a share ÷ rate = ${cents(earnings)} ÷ 10% = <b>${price(noGrowth)}</b></p>` +
      env(
        "note",
        "A full model forecasts five or ten years, then adds a value for all the years after. That last part is often most of the answer, so check it hardest.",
      ),
    `Rule three: or value the cash itself. A share is a claim on all the cash that the company will ever hand to its owners. So it can be valued the way Sam valued a café, by discounting. Start with the simplest case. Suppose profit never grew. The company would need to spend only on repairs, and it could pay out all of its profit, every year, for ever. A stream like that, at ten percent, is worth the yearly amount divided by the rate: ${cents(earnings)} divided by ten percent, which is ${dollarsSay(noGrowth)}. Alex uses ten percent, the rate Harbour Roast uses for its cafés. Strictly, the owners of a company with a loan expect a little more, but ten keeps the sums simple. A full model is longer. It forecasts five or ten years, year by year, then adds one value for all the years after. That last value is often most of the answer, which is why it deserves the hardest look.`,
  ),
  rule(
    "The gap is growth that the price assumes",
    cols(
      figure(
        levelBars({
          rows: [
            { label: "If profit never grew", value: noGrowth },
            { label: "The price", value: PRICE },
          ],
          unit: "dollars a share",
          show: price,
        }),
        1,
        "Harbour Roast's share, at 10%.",
      ),
      `<p>${price(growthInPrice)} of the ${price(PRICE)}, almost half, pays for ${hl("growth that has not happened yet")}.</p>` +
        `<p>So ask what growth the price needs, and whether the company can deliver it.</p>`,
    ),
    `Rule four: the gap between the price and the no-growth value is growth that the price already assumes. With no growth, the share is worth ${dollarsSay(noGrowth)}. It costs four dollars. So ${dollarsSay(growthInPrice)} of the price, almost half, pays for growth that has not happened yet. This turns a vague question, is the share cheap, into a sharp one: how much growth would the company need to deliver to be worth four dollars, and can it? Alex cannot see the future either. But Alex can see what the price is betting on. When a price assumes a lot, good news is already in it, and only better news will move it up.`,
  ),
  rule(
    "Growth adds value only above the rate",
    table(
      5,
      "A new café, valued as in session 7.",
      ["If it earns, after tax", "What it adds to a share today"],
      [
        ["More than 10% a year", "Adds value"],
        ["Exactly 10%", "Nothing, though profit grows"],
        ["Less than 10%", "Takes value away, though profit grows"],
      ],
    ) +
      `<p>Growth is worth what Sam's case says it is worth. ${hl("No more")}.</p>`,
    "Rule five: growth adds value only when it earns more than the rate. This is the link between Sam's desk and Alex's. Suppose Harbour Roast opens cafés that earn exactly ten percent a year after tax, the return its owners expect. Profit grows, year after year. Yet the plan adds nothing to what a share is worth today, because each café is worth exactly what it costs. The owners could have had ten percent elsewhere. Cafés that earn less than ten percent make profit grow, and take value away. People find this hard to believe, because growing profit sounds like good news. So when a company announces a plan to grow, Alex asks the question that Sam asked: what does each new café earn, against what it costs?",
  ),
  rule(
    "Small changes in the rate move value a lot",
    table(
      6,
      "Harbour Roast's share if profit never grew.",
      ["Rate", "Value a share"],
      [
        ["8%", price(noGrowthAt(0.08))],
        [`${String(Math.round(RATE * 100))}%`, price(noGrowth)],
        ["12%", price(noGrowthAt(0.12))],
      ],
    ) +
      `<p>The rate is a judgment of risk. Two careful analysts can differ by two points. So a value is a ${hl("range")}, not one number.</p>`,
    `Rule six: small changes in the rate move the value a lot. At eight percent, the no-growth value is ${dollarsSay(noGrowthAt(0.08))}. At ten, ${dollarsSay(noGrowth)}. At twelve, ${dollarsSay(noGrowthAt(0.12))}. Two points either way moves it by about a fifth. And nobody can measure the right rate exactly. It is a judgment of how risky the share is, and two careful analysts can differ by two points without either being careless. Add growth to the model, and the effect is larger still. So a value is a range, not a number. Anyone who gives you a value to the cent without a range is hiding how unsure it is.`,
  ),
  rule(
    "A range, then a target and a rating",
    table(
      7,
      "Harbour Roast at three multiples of next year's profit.",
      ["Multiple", "Value a share"],
      [
        ["16×", price(atPe(16))],
        ["19×, like peer B", price(atPe(19))],
        ["22×", price(atPe(22))],
      ],
    ) +
      `<p>Alex's ${hl("target")}: ${price(TARGET)}. A rating compares the target with the price. Each broker defines its own.</p>` +
      `<p>On the S&amp;P 500, 500 large US companies, in December 2026: 59.6% of ratings Buy, 35.7% Hold, 4.7% Sell.</p>` +
      `<p class="small">Source: FactSet Earnings Insight, 18 December 2026.</p>`,
    `Rule seven: give a range, then a target, then a rating. Alex's range runs from ${dollarsSay(atPe(16))} to ${dollarsSay(atPe(22))}. From it, Alex picks a target price. Brokers usually mean the price they expect within a year. Alex keeps it simple: nineteen times next year's profit, like peer B, rounded to four dollars. Then the rating compares the target with the price. Each broker defines its own ratings, often buy, hold and sell, sometimes against the market as a whole. One real fact to keep in mind. In December twenty twenty-six, of about thirteen and a half thousand ratings on the shares of the S and P five hundred, five hundred large American companies, nearly sixty percent were buy and fewer than five percent were sell. Analysts rarely say sell. So a hold often carries more doubt than it sounds.`,
  ),
  rule(
    "The note: rating, target, reasons, risks",
    `<p>A research note, in this order:</p>` +
      steps([
        "<b>The rating and the target,</b> on the first line",
        "<b>Two or three reasons</b>",
        "<b>How the target was worked out</b>",
        "<b>The risks:</b> what could stop it being reached",
        "<b>The disclosures:</b> conflicts, and past ratings",
      ]) +
      `<p>In the US, a target needs a reasonable basis, a clear method, and a fair account of its risks.</p>` +
      `<p class="small">Source: FINRA Rule 2241.</p>`,
    "Rule eight: the note puts the rating and the target first. Fund managers read hundreds of notes, so the first line carries the verdict. Then two or three reasons, not ten. Then how the target was worked out, so that a reader can disagree with a number rather than with a feeling. Then the risks: what could stop the target being reached. And at the end, the disclosures, such as whether the broker does business with the company, and the ratings it has given before. In the United States, the rules for brokers require some of this. A target price needs a reasonable basis, a clear explanation of the method, and a fair account of the risks to it. A target without its risks is not allowed, and it is not much use either.",
  ),
  rule(
    "Never trade or write on inside information",
    `<p>${hl("Inside information")} is not public, and would move the price if it were. Sam's case is inside information.</p>` +
      table(
        8,
        "What Alex may and may not use.",
        ["May", "May not"],
        [
          [
            "Public facts, put together cleverly",
            "Plans or results before they are public",
          ],
          [
            "A small detail that matters little on its own",
            "A decision told in confidence",
          ],
        ],
      ) +
      `<p>A company must give important news to everyone at once, not to one analyst first: Regulation FD.</p>` +
      `<p class="small">Source: SEC Regulation FD and its release, 2000.</p>`,
    "Rule nine: never trade or write on inside information. Inside information is not public, and it would move the price if it were. Sam's case for the thirty cafés is inside information, and Alex may not have it. Alex may put public facts together cleverly, from the accounts, the calls, and visits to the cafés. When the rules were written in the United States, the regulator said that a company may answer a question with a small detail that matters little on its own, even if it helps an analyst finish a bigger picture. But the company may not hand over the picture. Its important news must go to everyone at once, not to one analyst first. That rule is called Regulation FD, for fair disclosure. A tip about the board's decision, a week early, is exactly what it forbids.",
  ),
  rule(
    "Kept apart: from bankers, and from your own trades",
    table(
      9,
      "Some US rules for research analysts at brokers.",
      ["Rule", "What it means"],
      [
        [
          "Bankers",
          "May not review or approve research before it is published",
        ],
        ["Pay", "Not for helping to win a particular deal"],
        [
          "Own trades",
          "Not against your own latest rating, except in hardship",
        ],
        [
          "After the firm leads a share sale",
          "No research for at least 10 days after a first listing, 3 after others",
        ],
        ["The views", "Certified as your own"],
      ],
    ) + `<p class="small">Sources: FINRA Rule 2241; SEC Regulation AC.</p>`,
    "Rule ten: research is kept apart, from the bankers and from the analyst's own trades. Alex's broker also has bankers, who earn fees by raising money for companies, perhaps one day for Harbour Roast's loan or new shares. They would love a friendly note. So in the United States, bankers may not review or approve research before it is published, and an analyst may not be paid for helping to win a particular deal. Alex may not trade against their own latest rating, except in hardship. After the firm leads a share sale, there is a quiet period before it may publish research: at least ten days after a first listing, three after others. And each note carries the analyst's statement that the views in it are their own. These rules exist because, around two thousand, too many notes were not.",
  ),
  rule(
    "In Australia",
    table(
      10,
      "The same jobs, under different rules.",
      ["", "United States", "Australia"],
      [
        [
          "Telling one analyst first",
          "Not allowed: Regulation FD",
          "Not allowed, and price news goes to the ASX at once: Listing Rule 3.1",
        ],
        [
          "Slides for analysts",
          "The same news for all",
          "Give new slides to the ASX first: “prudent practice”",
        ],
        ["Inside information", "SEC rules", "Corporations Act, section 1043A"],
        [
          "Conflicts in research",
          "FINRA Rule 2241",
          "ASIC Regulatory Guide 264",
        ],
      ],
    ) +
      `<p class="small">Sources: ASX Listing Rules and Guidance Note 8; Corporations Act 2001; ASIC RG 264 (2017).</p>`,
    "One slide on Australia. The jobs are the same, and the rules come from different places. In the United States, Regulation FD stops a company from telling some people before others. Australia goes further. Under Listing Rule three point one of the ASX, the Australian stock exchange, news that would move the price must be given to the market at once, with narrow exceptions, not saved for results day. This is called continuous disclosure. When a company briefs analysts, the ASX's guidance calls it prudent practice to give any new slides to the market first, so nobody in the room learns something the market does not know. Trading or tipping on inside information is a crime under section ten forty-three A of the Corporations Act. And for conflicts in research, the regulator, ASIC, set out what it expects in Regulatory Guide two sixty-four, in twenty seventeen. In twenty twenty-six it proposed a shorter version, which was not final when this was written.",
  ),
];
