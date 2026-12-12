import {
  hl,
  questionSlide,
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
 * Session 10 of the Trading algorithms course: one thing, two prices. Principle: the gap is
 * small, so costs and the second leg decide everything. Rules: a fund against its basket, a
 * pair, legging risk, a gap that widens first, the cost of every leg. Cases: a fund above its
 * basket in numbers, one leg that slips, and August 2007 in Khandani and Lo's account. Every
 * fact is in `trading-algos/sources-10-11.md`.
 */

const deck: DeckSource = {
  id: "trading-algos-10-arbitrage",
  version: 1,
  title: "Arbitrage: one thing, two prices",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 10 of 14. When one thing has two prices, buy the cheap one and sell the dear one: a fund against its basket, a pair of stocks, and August 2007. Incident facts are from the sources named.",
      "Welcome to session ten of fourteen, on arbitrage. When the same value has two prices, you buy the cheap one and sell the dear one. We start with the principle, then two kinds of arbitrage and what makes them risky, then a worked example with costs, and what happened to quantitative funds in August two thousand seven. Five questions close the session.",
    ),

    principle(
      "One thing, two prices",
      `<p>If one value has two prices, ${hl("buy the cheap one and sell the dear one")}. This is arbitrage.</p>` +
        `<p>If both trades fill, you keep the gap, whichever way the market moves next.</p>` +
        `<p>Your own trading helps close it: buying lifts the cheap price, and selling pushes down the dear one.</p>`,
      "Start with the idea. Suppose the same value is on sale at two prices at the same moment. You buy where it is cheap and sell where it is dear. If both trades fill, you keep the difference, and it does not matter whether the market goes up or down afterwards. That is arbitrage. Notice what your own trading does. Buying lifts the cheap price, and selling pushes down the dear one, so the gap closes a little. Every arbitrageur is paid for closing a gap, and leaves less for the next one.",
    ),
    principle(
      "The gap is small",
      `<p>Gaps are small, and each trade that uses one shrinks it. Others see it too.</p>` +
        `<p>So profit is set by what you pay on both legs, and by whether the second leg fills at the price you counted on. A leg is one of the two trades.</p>` +
        `<p>${hl("The gap is small, so costs and the second leg decide everything.")}</p>`,
      "Now the catch. The gap is usually small, a sliver of the price, and every trade that uses it makes it smaller. Other traders see it too, so spotting the gap is not the skill. The profit is decided by what you pay to trade, in spreads and fees on both trades, and by whether the second trade really happens at the price you counted on. Each trade of the pair is called a leg. So here is the principle: the gap is small, so costs and the second leg decide everything.",
    ),

    rule(
      "A fund against its basket",
      `<p>A fund whose units trade on an exchange is an exchange-traded fund (ETF). It owns a basket of shares. On most markets, approved firms can swap a large basket for new units (creation), or units for the basket (redemption). That keeps the two prices together.</p>` +
        table(
          1,
          "The arbitrage, in each direction.",
          ["The fund is", "You"],
          [
            ["above its basket", "sell fund, buy shares"],
            ["below its basket", "buy fund, sell shares"],
          ],
        ),
      "The first kind of arbitrage compares a fund with its basket. A fund whose units trade on an exchange is an exchange traded fund, or ETF. It owns a basket of shares, so its price should stay close to what that basket costs. On most markets, approved firms can swap a large basket of shares for new units, called creation, or hand units back for the basket, called redemption. That swap pulls the two prices together. If the fund is above its basket, you sell the fund and buy the shares. If it is below, you do the opposite.",
    ),
    rule(
      "A pair that moves together",
      `<p>Shares of similar companies often move together, so the gap between them is usually steady. Suppose ACME (a made-up stock) is usually 7 cents above BETA. Today the gap is 20 cents.</p>` +
        `<p>Sell the dear one, ACME. Buy the cheap one, BETA. You bet the gap returns to 7.</p>` +
        `<p>No swap forces it. It is a habit seen in past prices: statistical, not riskless.</p>`,
      "The second kind is a pair of similar stocks. Suppose ACME, our made up stock, and BETA, another made up one, are similar companies, so their shares usually move together, with ACME about seven cents higher. Today the gap is twenty cents. You sell the dear one, ACME, and buy the cheap one, BETA, betting that the gap goes back to seven. But no swap forces that. The habit is seen only in past prices. A fund that runs many such pairs is said to do statistical arbitrage, and it can lose.",
    ),
    rule(
      "Legging risk",
      `<p>An arbitrage has two legs, two orders. One may fill while the other does not, or fills at a worse price.</p>` +
        `<p>Until both fill, you hold no arbitrage. You hold a bet on the market: ${hl("legging risk")}.</p>` +
        `<p>A rule of thumb of ours: send both legs together if you can. If not, send the harder leg first.</p>`,
      "The first danger is that you cannot always trade both legs at the same instant. One order may fill while the other waits, or fills at a worse price. In between, you do not hold an arbitrage at all. You hold a one sided bet on the market, and this is called legging risk. A rule of thumb of ours: send both legs together where the market lets you. Where it does not, send the harder leg first, the one less likely to fill, so that if it fails, nothing else is at risk yet.",
    ),
    rule(
      "A gap can widen first",
      `<p>You are paid the change in the gap. Suppose you opened at 20 cents, with 7 as usual.</p>` +
        table(
          2,
          "Your result per pair, from a 20 cent gap.",
          ["The gap goes to", "You make"],
          [
            ["7 cents", "+13 cents"],
            ["30 cents", "−10 cents"],
          ],
        ) +
        `<p>BETA may have fallen for a real reason. Then the gap is news, not a mistake, and it can widen before it closes.</p>`,
      "The second danger is that a gap can widen before it closes. In a pair, you are paid the change in the gap, not its size. You opened at twenty cents. If the gap returns to seven, you make thirteen cents a pair. If instead it grows to thirty, you lose ten cents a pair. Why would it grow? BETA may have fallen for a real reason, such as bad news. Then the gap is not a mistake. It is news. A fund against its basket has a pull that the pair lacks: the swap.",
    ),
    rule(
      "Count every leg's cost",
      `<p>The gap you see is not the gap you keep. Use prices you can really trade at: the bid to sell, the offer to buy. Then take off fees on every leg, and any swap fee.</p>` +
        `<p>Suppose a fund is 9 cents above its shares. Fees: 3 on the fund, 3 on the shares, 1 for the swap. You keep ${hl("2 cents")}.</p>`,
      "Third, count the cost of every leg. The gap you see on a screen is not the gap you keep. First, use prices you can really trade at: the bid when you sell, the offer when you buy. Then take off the fees on every leg, and any swap fee. Suppose a fund is nine cents above its shares. Fees are three cents on the fund, three on the shares and one for the swap. You keep two cents. Because the gap is small, a cost that looks tiny can take most of it.",
    ),

    example(
      "A fund above its basket",
      `<p>Suppose a made-up fund holds one ACME and one BETA share per unit. A unit is bid 100.10.</p>` +
        table(
          3,
          "One unit, sold against the shares.",
          ["Step", "Price"],
          [
            ["Sell a unit at the bid", "100.10"],
            ["Buy ACME 50.01 + BETA 49.94", "99.95"],
            ["Gap", "0.15"],
            ["Fees and swap fee", "0.05"],
            ["You keep", "0.10"],
          ],
        ) +
        `<p>2,000 units can trade at those prices: 2,000 at 10 cents is $200.</p>`,
      "Now the numbers, all made up. Suppose a fund holds one share of ACME and one of BETA for each unit, and a unit is bid at one hundred dollars and ten cents. The two shares cost fifty dollars and one cent for ACME, and forty nine ninety four for BETA, at their offers: ninety nine ninety five. Selling the unit and buying the shares leaves a gap of fifteen cents. Fees and the swap fee take five. You keep ten cents a unit: on two thousand units, two hundred dollars, on about two hundred thousand dollars each way.",
    ),
    example(
      "One leg slips",
      `<p>Same trade: 15 cent gap, 5 cents costs, 10 kept. You buy the shares first, the harder leg. Before you sell the unit, its bid falls. Each cent of fall costs you a cent.</p>` +
        table(
          4,
          "What you keep per unit.",
          ["Unit's bid falls by", "You keep"],
          [
            ["nothing", "10 cents"],
            ["10 cents", "0"],
            ["20 cents", "−10 cents"],
          ],
        ) +
        `<p>At −10 cents, 2,000 units lose $200: as much as you hoped to make.</p>`,
      "Now suppose one leg slips. Same trade: a gap of fifteen cents, costs of five, ten kept. You buy the shares first, the harder leg. Before you can sell the unit, the market falls, and the unit's bid with it. Every cent of fall comes straight off the ten cents you were going to keep. Ten cents of fall leaves you nothing. Twenty cents is a loss of ten a unit, two hundred dollars on two thousand units. A rise would pay you more, but you set out to earn a gap, not to bet on the market.",
    ),
    example(
      "August 2007",
      `<p>Khandani and Lo (MIT) studied the week of 6 August 2007, when a number of quantitative long/short equity hedge funds “experienced unprecedented losses”.</p>` +
        `<p>Their “tentative” hypothesis: the losses “were initiated by the rapid unwinding of one or more sizable quantitative equity market-neutral portfolios”. Many affected funds “cut their risk exposures”, which “only served to exacerbate their losses”.</p>` +
        `<p>Our reading: a forced unwind can widen the gap for all who hold a similar trade.</p>`,
      "Now a precedent: August two thousand seven. Khandani and Lo, two MIT researchers, wrote about the week of the sixth of August, when a number of quantitative long short equity hedge funds suffered losses the authors call unprecedented. Their tentative hypothesis: the losses began with the rapid unwinding of one or more large market neutral portfolios, meaning positions closed in a hurry, longs sold and shorts bought back. Many affected funds cut their risk, which made their losses worse. Our reading: when many hold a similar trade, one forced unwind can widen the gap for all of them.",
    ),

    questionSlide({
      id: "ta10-fund-above-basket",
      heading: "A fund above its shares",
      stem: "On a calm day, a fund's unit trades 15 cents above the price of the shares it holds. All costs together are 5 cents. Which trade is the arbitrage?",
      options: [
        "Buy the fund, sell the shares",
        "Sell the fund, buy shares",
        "Buy both, and wait",
      ],
      answer: 1,
      why: "The fund is the dear leg, so you sell it. The shares behind it are the cheap leg, so you buy them. The gap of 15 cents, less 5 cents of costs, leaves 10 cents a unit.",
      say: "On a calm day, a fund's unit trades fifteen cents above the price of the shares it holds. All costs together are five cents. Which trade is the arbitrage? Tap the answer you think is right.",
      teaches: heading("Rules", "A fund against its basket"),
    }),
    questionSlide({
      id: "ta10-one-leg-slips",
      heading: "The market falls first",
      stem: "A fund unit is 15 cents above its shares, and costs are 5 cents. You buy the shares first. Before the unit sells, the market falls and the unit's bid is 15 cents lower. What do you keep a unit?",
      options: [
        "Keep 10 cents",
        "Keep 5 cents",
        "Lose 5 cents",
        "Lose 15 cents",
      ],
      answer: 2,
      why: "Each cent of fall comes off the 10 cents you expected to keep. A fall of 15 turns a gain of 10 into a loss of 5. Legging risk: until both legs fill, you hold a bet on the market.",
      say: "A fund unit is fifteen cents above its shares, and costs are five cents. You buy the shares first. Before the unit sells, the market falls and the unit's bid is fifteen cents lower. What do you keep a unit? Tap the answer you think is right.",
      teaches: heading("Cases", "One leg slips"),
    }),
    questionSlide({
      id: "ta10-gap-widens",
      heading: "The gap grows",
      stem: "ACME is usually 7 cents above BETA. At a 20 cent gap you sell ACME and buy BETA. The gap then grows to 28 cents. Where does the pair trade stand?",
      options: [
        "Down 8 cents a pair",
        "Up 13 cents a pair",
        "Up 8 cents a pair",
        "Down 21 cents a pair",
      ],
      answer: 0,
      why: "You are paid the change in the gap. It went from 20 to 28 against you: down 8 cents a pair, with the bet still open. The usual gap of 7 only matters if the gap returns to it.",
      say: "ACME is usually seven cents above BETA. At a twenty cent gap you sell ACME and buy BETA. The gap then grows to twenty eight cents. Where does the pair trade stand? Tap the answer you think is right.",
      teaches: heading("Rules", "A gap can widen first"),
    }),
    questionSlide({
      id: "ta10-count-costs",
      heading: "What is left",
      stem: "A fund unit is 13 cents above its shares, at prices you can really trade. Fees: 3 cents on the fund, 4 on the shares, 2 for the swap. What do you keep a unit?",
      options: ["13 cents", "9 cents", "6 cents", "4 cents"],
      answer: 3,
      why: "Fees on every leg and the swap add up to 3 + 4 + 2 = 9 cents. Thirteen less nine leaves 4 cents. Counting only some of the legs gives a wrong, flattering answer.",
      say: "A fund unit is thirteen cents above its shares, at prices you can really trade. Fees: three cents on the fund, four on the shares, two for the swap. What do you keep a unit? Tap the answer you think is right.",
      teaches: heading("Rules", "Count every leg's cost"),
    }),
    questionSlide({
      id: "ta10-august-2007",
      heading: "Many hold one trade",
      stem: "Many funds hold the same long-short trade, and one must unwind it fast. By the slide's reading of August 2007, what happens first to the others?",
      options: [
        "Their fees rise",
        "Their gap closes",
        "Their gap widens",
        "Nothing: they are hedged",
      ],
      answer: 2,
      why: "Unwinding a long-short trade sells the longs and buys back the shorts, which moves prices against everyone holding a similar trade: their gap widens. Khandani and Lo's tentative hypothesis is that such an unwind began the losses of August 2007.",
      say: "Many funds hold the same long short trade, and one must unwind it fast. By the slide's reading of August two thousand seven, what happens first to the others? Tap the answer you think is right.",
      teaches: heading("Cases", "August 2007"),
    }),
  ],
};

export default deck;
