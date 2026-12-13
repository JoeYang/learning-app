import {
  env,
  questionSlide,
  steps,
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
} from "./trading-controls/common";

/**
 * Session 8 of the Trading system controls course: trusting the inputs. Principle: an algo is only
 * as right as its data, so check the data before you act on it and stop when you cannot see.
 * Rules: how old a price is, a crossed book, a jump too big to believe, reference data, no data
 * means no quotes. Cases: a split nobody mentioned (made up), the bad morning's cousin, a quoting
 * engine on a dead feed (made up), and the quote feed halt of 22 August 2013. Every fact is in
 * `trading-controls/sources-07-09.md`.
 */

const deck: DeckSource = {
  id: "trading-controls-08-inputs",
  version: 1,
  title: "Trusting the inputs",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 8 of 13. An algo is only as right as its data: how old a price is, a crossed book, a jump too big to believe, and what to do when the feed goes quiet. Incident facts are from the sources named.",
      "Welcome to session eight of thirteen, on trusting the inputs. Session seven was about what your system knows of its own orders. This one is about what it knows of the world outside. First the principle, then five rules for checking data, then three cases. Five questions close the session.",
    ),

    principle(
      "Orders are made from data",
      `<p>Every order starts as a decision, and every decision starts as data: prices, sizes, a clock, a table of tick sizes.</p>` +
        `<p>From the inside, a stale price looks just like a price. The algo cannot tell by itself.</p>` +
        `<p>At machine speed, one bad input becomes bad orders within a second.</p>`,
      "Session seven asked whether your system knows its own orders. This session asks about the other thing it knows: the world outside. Every order starts as a decision, and every decision starts as data: prices, sizes, a clock, a table of tick sizes. From the inside, a stale price looks just like a price, and a crossed book looks like a book. The algo has no way to feel that something is wrong, unless we build the check. And at machine speed, one bad input becomes a stream of bad orders within a second.",
    ),
    principle(
      "Check it, and stop when blind",
      `<p>Two duties, for two failures.</p>` +
        `<p><b>Bad data</b>: check it before you act on it.</p>` +
        `<p><b>No data</b>: stop. No data, no orders.</p>` +
        env(
          "definition",
          "An algo is only as right as its data. Check the data before you act on it, and stop when you cannot see.",
          { title: "Our principle" },
        ),
      "So the principle, in our own words. An algo is only as right as its data. Check the data before you act on it, and stop when you cannot see. There are two duties here, for two different failures. Bad data arrives but is wrong: old, impossible, or inconsistent. The duty is to check it before acting. No data has stopped arriving at all. The duty is to stop. In both cases the safe state is the same: no orders. The rules that follow are the checks, one for each way that data can mislead you.",
    ),

    rule(
      "How old is this price?",
      `<p>A price's <b>age</b> is the clock now minus the time the exchange stamped on it. Older than the limit means <b>stale</b>.</p>` +
        `<p>Use the exchange's stamp, not the arrival time: a late feed arrives fresh but is old.</p>` +
        env(
          "note",
          "A rule of thumb of ours: set the limit from normal behaviour. If ACME's quote changes many times a second, two seconds of silence is already odd.",
        ),
      "Rule one: how old is this price? Every price carries a time. Its age is the clock now, minus the time the exchange stamped on it. If it is older than your limit, it is stale, and you do not act on it. Use the exchange's stamp, not the moment it arrived: a feed running late delivers old prices that look new. Set the limit from normal behaviour. ACME, our made-up stock, normally changes its quote many times a second at the open, so two seconds of silence is already odd. That is a rule of thumb of ours.",
    ),
    rule(
      "A book that is crossed",
      `<p>In continuous trading on one exchange, the best bid sits below the best offer. A <b>crossed book</b> has a bid above the offer.</p>` +
        table(
          1,
          "ACME's best bid and offer.",
          ["", "Bid", "Offer"],
          [
            ["Healthy", "50.00", "50.02"],
            ["Crossed", "50.10", "50.05"],
          ],
        ) +
        `<p>Outside an auction, that cannot be real. The data is wrong or old: flag it and stop quoting.</p>`,
      "Rule two: a book that is crossed. In continuous trading on one exchange, the best bid, the highest price a buyer will pay, sits below the best offer, the lowest price a seller will take. If they ever met, the two orders would trade. So a book showing a bid above the offer, outside an auction, cannot be real. The data is wrong, or old. Do not trade it, and do not repair it by guessing which side is right. Flag it, and stop quoting until the book makes sense again.",
    ),
    rule(
      "A jump too big to believe",
      `<p>Compare each new price with the last one, and with the day's range.</p>` +
        `<p>A move far beyond what the stock does in a normal day is more likely a <b>bad tick</b> than news.</p>` +
        `<p>Hold it, and ask a second source or a person. A real crash looks the same, so the answer is a pause, not a verdict.</p>` +
        env(
          "note",
          "Our guidance: for ACME, a 10 percent move between two updates, 5 dollars on 50, is a jump too big to believe.",
        ),
      "Rule three: a jump too big to believe. Compare each new price with the last one, and with the day's range. A move far beyond what the stock does on a normal day is more likely a bad tick than news. So hold it, and ask a second source, or a person. Do not trade through it. Notice that a real crash looks exactly the same, so the answer is a pause, not a verdict. For ACME, our guidance is that a ten percent move between two updates, five dollars on fifty, is too big to believe without a second look.",
    ),
    rule(
      "Reference data",
      `<p><b>Reference data</b> is the slow table behind every order: tick size (the smallest price step), lot size (the standard quantity), splits, symbol changes, the calendar.</p>` +
        `<p>It changes rarely, so nobody checks it. That is why it bites.</p>` +
        steps([
          "Load it before the open.",
          "Compare it with yesterday's: each change needs a named person's yes.",
          "Compare positions with the broker's: a split shows as shares nobody traded.",
        ]),
      "Rule four: reference data. This is the slow table behind every order: the tick size, the smallest price step; the lot size, the standard unit of quantity; stock splits, symbol changes, the trading calendar. It changes rarely, so nobody checks it, and that is exactly why it bites. Load it before the open. Compare it with yesterday's, and make each change need a named person's yes. And compare your positions with the broker's, because a split shows up as shares that nobody traded. That is session seven's reconcile at work.",
    ),
    rule(
      "No data means no quotes",
      `<p>A quoting engine offers to buy and to sell at once, priced from the feed. Without the feed, its prices are guesses.</p>` +
        steps([
          "Watch for silence: a missing heartbeat (a regular message saying the feed is alive).",
          "Watch for gaps: a jump in sequence numbers means lost messages, so the book may be wrong.",
          "On silence, pull every quote now. After silence or a gap, take a fresh snapshot before resuming.",
        ]),
      "Rule five: no data means no quotes. A quoting engine offers to buy and to sell, and it prices both from the feed. Without the feed, its prices are guesses. So watch for silence: a missing heartbeat, which is a regular message that says the feed is alive. Watch for gaps too: a jump in the sequence numbers means messages were lost, so the book may be wrong. On silence, pull every quote at once. No orders is the safe state. After silence or a gap, take a fresh snapshot of the book before you resume.",
    ),

    example(
      "A split nobody mentioned",
      env(
        "example",
        "Suppose ACME splits two for one overnight: the price halves, 50 to 25, and each share becomes two.",
        { number: 1 },
      ) +
        `<p>The desk held 40,000 shares and now holds 80,000. The system's tables still say 40,000 shares at 50 dollars.</p>` +
        `<p>At the open it sees 25, reads a 50 percent crash, and buys.</p>` +
        `<p><b>Caught</b> by the jump check before any order, or by the morning reconcile: 80,000 against 40,000.</p>` +
        `<p>Cost: a real 10 percent move waits for a person's yes.</p>`,
      "A case, made up. Suppose ACME splits two for one overnight. The price halves, from fifty to twenty-five, and every share becomes two. The desk held forty thousand shares and now holds eighty thousand, but the system's tables still say forty thousand shares at fifty dollars. At the open it sees twenty-five, reads a fifty percent crash, and buys. The jump check catches it before any order goes out: zero orders. The morning reconcile catches it too, eighty thousand against forty thousand. The cost is that a real ten percent move waits for a person to say yes.",
    ),
    example(
      "The bad morning's cousin: quoting blind",
      `<p>The bad morning's data was fine, so this layer misses it.</p>` +
        env(
          "example",
          "Suppose a quoting engine bids 49.99 for 500 shares. Its feed stops at 9:45:00, ACME at 50.00. At 9:45:01 ACME drops to 48.00.",
          { number: 2 },
        ) +
        `<p><b>No check</b>: it re-posts its bid after each fill, and sellers hit it until the 50,000-share limit trips: 100 fills at 1.99, about 100,000 dollars.</p>` +
        `<p><b>Two-second stale check</b>: quotes pulled at 9:45:02. Loss: one second of fills. Cost: quiet seconds pull quotes too.</p>`,
      "The bad morning's data was fine, so this layer would not have caught it. Its cousin is a quoting engine. Suppose it bids 49.99 for five hundred shares. At nine forty-five its feed stops, with ACME at fifty. One second later ACME drops to forty-eight. With no check, the engine re-posts its bid after each fill, and sellers hit it until the fifty thousand share limit trips: a hundred fills, about a hundred thousand dollars lost. A two second stale price check pulls the quotes at nine forty-five and two seconds, so only one second of fills is lost. Its cost: quiet seconds pull quotes too.",
    ),
    example(
      "22 August 2013: the shared feed went dark",
      `<p>The <b>SIP</b> merges every exchange's best bid and offer in Nasdaq-listed stocks into one feed. On 22 August 2013, Nasdaq's alert says, it “ceased dissemination via all outbound UTP Quote channels” at about 12:03 p.m.</p>` +
        `<p>The trade feeds “continued to remain operational”. Every UTP participant approved “a regulatory halt for all trading in NASDAQ-listed securities”. “All quoting and trading resumed” at 15:25.</p>` +
        `<p>Our reading: when nobody could see the quotes in Nasdaq-listed stocks, trading in them stopped.</p>`,
      "The precedent is the twenty-second of August, 2013. The consolidated quote feed for Nasdaq-listed stocks comes from a system called the SIP, which merges every exchange's best bid and offer. Nasdaq's alert says that at about twelve oh three p.m. it stopped sending quotes on all its outbound quote channels. The trade feeds kept working. Every participant approved a regulatory halt for all trading in Nasdaq-listed securities, and quoting and trading resumed at three twenty-five. Our reading: when nobody could see the quotes in those stocks, trading in them stopped. Your algo should be able to do the same, by itself, in seconds.",
    ),

    questionSlide({
      id: "tc8-late-feed",
      heading: "Fresh on arrival",
      stem: "ACME's price arrives now, but the exchange stamped it 5 seconds ago. The staleness limit is 2 seconds, and the clocks agree. Is the price stale?",
      options: [
        "No, since it only just arrived",
        "Not until it is 10 seconds old",
        "Yes: age runs from the stamp",
        "Only if the price has also changed",
      ],
      answer: 2,
      why: "Age is the clock now minus the exchange's stamp, not the arrival time. A late feed delivers old prices that look new, so this price is 5 seconds old, over the 2-second limit.",
      say: "ACME's price arrives now, but the exchange stamped it five seconds ago. The staleness limit is two seconds, and the clocks agree. Is the price stale? Tap the answer you think is right.",
      teaches: heading("Rules", "How old is this price?"),
    }),
    questionSlide({
      id: "tc8-crossed",
      heading: "Bid above offer",
      stem: "In continuous trading on one exchange, ACME's book shows a best bid of 50.10 and a best offer of 50.05. What should a quoting engine do?",
      options: [
        "Stop quoting, and flag the data",
        "Quote the middle, 50.075",
        "Buy at 50.05 and sell at 50.10",
        "Trust the bid, and ignore the offer",
      ],
      answer: 0,
      why: "Outside an auction a bid above the offer cannot be real, so the data is wrong or old. Do not trade it and do not guess which side is right: flag it and stop quoting.",
      say: "In continuous trading on one exchange, ACME's book shows a best bid of 50.10 and a best offer of 50.05. What should a quoting engine do? Tap the answer you think is right.",
      teaches: heading("Rules", "A book that is crossed"),
    }),
    questionSlide({
      id: "tc8-jump",
      heading: "Fifty to forty",
      stem: "ACME's price jumps from 50.00 to 40.00 in one update, with no news in sight. What does the input check do?",
      options: [
        "Quote around 40.00, the new price",
        "Average it with 50.00, and carry on",
        "Buy at once, since it looks cheap",
        "Hold it, and have it checked",
      ],
      answer: 3,
      why: "A 20 percent move between two updates is beyond what the check allows, and bad ticks are likelier than news. Hold the price and ask a second source or a person. Do not trade through it.",
      say: "ACME's price jumps from fifty dollars to forty dollars in one update, with no news in sight. What does the input check do? Tap the answer you think is right.",
      teaches: heading("Rules", "A jump too big to believe"),
    }),
    questionSlide({
      id: "tc8-quoting-blind",
      heading: "The feed stops",
      stem: "The quoting engine's feed stops at 9:45:00. Its stale-price limit is 2 seconds. When does it pull its quotes?",
      options: [
        "When the market starts to fall",
        "Two seconds on, at 9:45:02",
        "When the 50,000-share limit trips",
        "When the feed comes back",
      ],
      answer: 1,
      why: "The stale-price check pulls the quotes at 9:45:02, when the last price is two seconds old. Only the fills in that one second after the drop are lost, not the 50,000 shares (about 100,000 dollars) taken before the position limit trips.",
      say: "The quoting engine's feed stops at nine forty-five. Its stale price limit is two seconds. When does it pull its quotes? Tap the answer you think is right.",
      teaches: heading("Cases", "The bad morning's cousin: quoting blind"),
    }),
    questionSlide({
      id: "tc8-sip",
      heading: "The quote feed stops",
      stem: "On 22 August 2013 the consolidated quote feed for Nasdaq-listed stocks stopped, while the trade feeds kept working. What does Nasdaq's alert say happened to trading?",
      options: [
        "Trading went on, using trade prices",
        "Only stocks with stale quotes were halted",
        "A halt of all Nasdaq-listed stocks",
        "The exchange closed for the day",
      ],
      answer: 2,
      why: "Nasdaq's alert says every participant approved a regulatory halt for all trading in Nasdaq-listed securities. Quoting and trading resumed at 15:25 the same day, so the exchange did not close.",
      say: "On the twenty-second of August 2013 the consolidated quote feed for Nasdaq-listed stocks stopped, while the trade feeds kept working. What does Nasdaq's alert say happened to trading? Tap the answer you think is right.",
      teaches: heading("Cases", "22 August 2013: the shared feed went dark"),
    }),
  ],
};

export default deck;
