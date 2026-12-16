import {
  code,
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
  javaSnippet,
  principle,
  rule,
} from "./java-low-latency/common";

/**
 * Session 20 of the Java for low-latency trading course: getting the engine warm before the open.
 * Principle: warm-up is counted in messages, so practise the real path. Rules: three kinds of
 * cold, how much is enough, a spare engine behind the live loop, every kind of message, the marks
 * that fake orders leave, and the file that carries a run's profiles over. Cases: a mock gateway, and a quiet
 * hour. It charges the budget row "Strategy decides". Session 9 said why Java is slow at first and
 * what a wrong guess does; this one says how much warm-up, through what, and how to check it.
 * Every fact is in `java-low-latency/sources-20-22.md`; the Java, a model, is in
 * `java/lowlatency/warmup`.
 */

const WARM_UP = "lowlatency/warmup/WarmUp.java";

const SRC_RUN = `<span class="small">Measured on Java 25, on our model</span>`;
const SRC_FLAG = `<span class="small">Java 25, its own flags</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  cold: "Three kinds of cold",
  enough: "A thousand is not enough",
  spare: "A spare engine, the live loop",
  kinds: "Every kind, thousands of times",
  marks: "Fake orders leave marks",
  carry: "Carry a profile over",
  mock: "Warmed through a mock",
  quiet: "A quiet hour",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-20-warm-up",
  version: 1,
  title: "Warm before the open",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 20. A Java engine is fast only after it has run. How many messages that takes, which path they must use, what fake orders can spoil, and how the engine goes cold again. Facts are from the sources named.",
      "Welcome to session twenty: warm before the open. Session nine showed why Java is slow at first, and why warm-up must replay real traffic. This session is the practical half. How many messages are enough? Which path must they take? What can fake orders spoil? And how does a warm engine go cold again? We measured each answer on a small model of an engine. Two cases follow, then five questions.",
    ),

    principle(
      "A quiet morning warms nothing",
      `<p>Warm-up is counted in messages, not in minutes.</p>` +
        table(
          1,
          "Time inside the engine, one message every 10 µs, never run before.",
          ["Message", "Median time"],
          [
            ["the first", "about 2 µs"],
            ["51 to 200", "about 250 ns"],
            ["501 to 1,000", "about 170 ns"],
            ["after 4,000", "about 60 ns"],
          ],
        ) +
        `<p>${SRC_RUN}. The first 64 are only prices, which are quick.</p>` +
        `<p>With the event loop around it, the first message took 33 to 53 µs.</p>`,
      "Suppose the engine is restarted at six, and the first order comes at ten. It has been up for four hours, and it is stone cold, because it has done nothing. Warm-up is counted in messages, not in minutes. We sent one message every ten microseconds to a small engine that had never run. The first took two microseconds inside the engine. Only after some thousands did they reach sixty nanoseconds. And waiting even made one thing worse. All morning the event loop had found an empty ring, so the compiler had built the loop for an empty ring. The first message threw that code away. With that, it took over thirty microseconds.",
    ),
    principle(
      "Practise the real path",
      `<p>${hl("Before the open, send enough messages down the exact path of a live order, and leave nothing behind.")}</p>` +
        `<p>Three things can go wrong: too few messages, the wrong path, and marks left on the real state.</p>` +
        `<p>This session charges the row Strategy decides: 5 µs. The budget is made up. The first order alone took 4 to 19 µs. ${SRC_RUN}</p>`,
      "So here is the principle. Before the open, send enough messages down the exact path that a live order takes, and leave nothing behind. Each part of that sentence can go wrong. There can be too few messages. They can take a path that is nearly the real one, but not quite. And they can leave marks on the real state: a position that nobody traded, or an order id used up. This session charges the row called strategy decides, five microseconds, and the budget is made up. On our small model, the first order of a cold engine took four to nineteen.",
    ),

    rule(
      T.cold,
      `<p>Not loaded, not compiled, not in the cache.</p>` +
        table(
          2,
          "Not loaded: the first use of one line, in ms.",
          ["First use", "Time"],
          [
            ["The first lambda", "about 3"],
            ["Each new lambda", "0.2"],
            ["Joining text with +", "1 to 2.6"],
            ["The same line again", "under 0.01"],
          ],
        ) +
        `<p>${SRC_RUN}</p>` +
        `<p>Only running the line warms it. Loading classes by name (session 10) does not cover lambdas.</p>`,
      "Rule one: there are three kinds of cold. Code can be not loaded, not compiled, or not in the processor's cache. Session nine was about the second. The first is the most expensive. The first lambda in a process took about three milliseconds, because Java sets up its machinery only then. Each new one after that took a fifth of a millisecond. Joining text with a plus sign took one to two and a half, for each new pattern of pieces. One millisecond is fifty times our whole budget. Session ten loaded classes at start-up by their names. That does not cover lambdas and joined text. Only running the line does.",
    ),
    rule(
      T.enough,
      table(
        3,
        "Warm-up, half a second of quiet, then live orders. Times in µs.",
        ["Messages", "First order", "Slowest of 1,000"],
        [
          ["0", "4 to 19", "&gt; 3"],
          ["1,000", "7 to 17", "mostly &gt; 2"],
          ["5,000", "&lt; 0.4", "&lt; 0.4"],
          ["20,000", "&lt; 0.4", "&lt; 0.4"],
        ],
      ) +
        `<p>${SRC_RUN}</p>` +
        `<p>After 1,000, the compiler was still at work, and the first order through its newest code paid. Make this table for your own engine.</p>`,
      "Rule two: a thousand is not enough. We warmed the engine with some messages, waited half a second, and then timed the first live orders. After a thousand messages, the first order was as slow as with no warm-up at all. The compiler was still at work. It had made new code just after the last message, and the first live order was the first one to go through it, and paid for that. When we sent one more fake order after the quiet, that one paid, and the first live order was fast. But the orders behind it stayed slow. After five thousand messages, all of that was done. Your engine has more code and more paths, so do not copy the number. Make this table for your own, go well past the point where it settles, and send a few more just before the open.",
    ),
    rule(
      T.spare,
      code(javaSnippet(WARM_UP, "feed")) +
        `<p>The messages go through the live event loop, marked for a spare engine. Its orders come out on a ring of its own, and are thrown away.</p>`,
      "Rule three: use a spare engine, and the live loop. Compiled code belongs to the class, not to one object. So build a second engine of the same classes, and let the fake orders change that one. The live engine then runs the same compiled code, with its positions untouched. But do not give the warm-up a loop of its own. The event loop is part of the path too, as the first slide showed. So this method stands at both ends of the live loop. It puts messages in, each one marked for the spare engine. It takes the orders that come out, counts them, and throws them away. If that count is zero, the warm-up never reached the gateway.",
    ),
    rule(
      T.kinds,
      `<p>200,000 messages, with and without sells:</p>` +
        table(
          4,
          "The first live orders, in µs.",
          ["Warm-up had", "First buy", "First sell"],
          [
            ["both sides", "&lt; 0.4", "0.1"],
            ["no sells", "&lt; 0.4", "23 to 36"],
          ],
        ) +
        `<p>${SRC_RUN}. The log showed compiled code thrown away at the first sell.</p>` +
        `<p>Count each kind on the tape: both sides, rejects, cancels, a halt. Java 25 asks its best compiler after 5,000 calls. ${SRC_FLAG}</p>`,
      "Rule four: every kind of message, thousands of times. Session nine showed the trap that the compiler leaves where a branch was never taken. Here is its price. We sent two hundred thousand messages with no sell among them. The first live buy was fast. The first live sell took twenty three to thirty six microseconds, because the compiled code was thrown away right there. And orders behind it were still slow for a while. So count the kinds on your tape: both sides, rejects, cancels, fills, and a halt. Ten cancels are not enough, since the best compiler is asked only after thousands of calls. Our model refuses a tape on which a kind is missing, and repeats a short tape until each kind has run twenty thousand times.",
    ),
    rule(
      T.marks,
      table(
        5,
        "A fake order runs the real code. Our guidance.",
        ["It can mark", "So use"],
        [
          ["The market", "a ring that leads nowhere"],
          ["Positions, limits", "a spare engine"],
          ["Order ids", "a counter of its own"],
          ["The journal", "a file you throw away"],
          ["Latency figures", "a reset before the open"],
        ],
      ) +
        `<p>Refuse to start once a session is logged on. Afterwards, check that the live engine is empty.</p>`,
      "Rule five: fake orders leave marks. A warm-up order runs the real code, so it touches whatever that code touches. The worst mark is on the market: a fake order that gets out is a real order. The next is on positions and limits, which then count trades that never happened. Order ids get used up. The journal fills with fake orders, and a replay would believe them. And the latency figures of the day start with the slow ones. Give each of these a stand-in of the same class. Refuse to start once a session is logged on. And at the end, check that the live engine is empty.",
    ),
    rule(
      T.carry,
      `<p>Java 25 can save what one run learned: the flag AOTCacheOutput writes a file, and AOTCache reads it at the next start (JEP 515).</p>` +
        table(
          6,
          "Time in the engine, in µs.",
          ["Measured", "Without", "With"],
          [
            ["First message", "2", "&lt; 0.1"],
            ["First order", "4 to 7", "11 to 13"],
            ["After 5,000", "&lt; 0.4", "0.3 to 3.4"],
          ],
        ) +
        `<p>${SRC_RUN}</p>` +
        `<p>It holds profiles. Compiled code is due in Java 28 (JEP 544). Still warm up.</p>`,
      "Rule six: carry a profile over. Java twenty five can save what one run has learned, its loaded classes and its profiles, in a file. One flag writes it at the end of a training run. Another reads it at the next start. On our model the first message became far faster. But the first order became slower, even after five thousand warm-up messages, and we do not know why. So with the file, count again how many messages are enough. It holds profiles, and not compiled code, so the compiler still has its work to do. Storing the code as well is due in Java twenty eight. Two traps. The class path must match the training run, or the file is ignored, with only a warning. And with the Z collector it works only from Java twenty six. Azul's ReadyNow saves profiles in the same spirit.",
    ),

    example(
      T.mock,
      `<p>Suppose a team keeps warm-up orders off the market with a second gateway class, a mock that only counts.</p>` +
        table(
          7,
          "After 200,000 warm-up messages.",
          ["Warmed through", "First live order"],
          [
            ["the real class", "under 0.4 µs"],
            ["a mock", "24 to 32 µs"],
          ],
        ) +
        `<p>${SRC_RUN}</p>` +
        `<p>The compiler built the engine around the mock. Fake or real must be data, such as which ring the orders go to, and never a class.</p>`,
      "First case: warmed through a mock. Suppose a team wants to keep warm-up orders off the market. So they write a second gateway class, a mock that only counts the orders, and give it to the spare engine. The same number of orders comes out, so everything looks right. But the compiler saw only the mock at that call, and built the engine's code around it. Then the real class arrived. Each of the first few live orders fell out of the compiled code, until that code was thrown away. The first one took twenty four to thirty two microseconds. With the real class in the warm-up, it was under half a microsecond. So the difference between fake and real must be data, such as the ring that the orders go to. It must never be a class.",
    ),
    example(
      T.quiet,
      `<p>Suppose a warm engine gets one order every 20 ms. In between, its thread sleeps, or it spins.</p>` +
        table(
          8,
          "The same warm call, after 20 ms.",
          ["The thread", "Median time"],
          [
            ["slept", "0.3 to 1.7 µs"],
            ["spun", "0.02 to 0.14 µs"],
          ],
        ) +
        `<p>${SRC_RUN}. The wake-up itself is not in it.</p>` +
        `<p>The code is still compiled. The core is what went cold. So keep the hot thread spinning (session 8).</p>`,
      "Second case: a quiet hour. Suppose the engine is warm, but it is lunch time, and one order comes every twenty milliseconds. If the thread sleeps in between, the same call takes up to one point seven microseconds, and that does not include the wake-up. The compiled code is still there. What went cold is the core: while the thread slept, the core went to sleep too, or did something else. If the thread spins for the same twenty milliseconds, the call stays far faster. So most of the price is for the sleep, and not for the quiet. Keep the hot thread spinning on a core of its own, as in session eight. The paths that live traffic rarely uses still fade from the cache. Our guidance: send test messages down them during the day, to the spare engine, through the live loop.",
    ),

    questionSlide({
      id: "jl20-one-thousand",
      heading: "One thousand messages",
      stem: "Warm-up sends 1,000 messages. The first live order is still as slow as with no warm-up at all. What is the best next step?",
      options: [
        "Remove the warm-up",
        "Wait longer before the open",
        "Send far more, then time the first orders",
        "Send the messages more slowly, over the whole morning",
      ],
      answer: 2,
      why: "After 1,000 messages the compiler is still at work, and the first order through its newest code pays. It counts calls, so waiting or going slowly adds nothing. Send far more, then look at the first live orders to see that it was enough.",
      say: "Warm-up sends a thousand messages. The first live order is still as slow as with no warm-up at all. What is the best next step? Tap the answer you think is right.",
      teaches: heading("Rules", T.enough),
    }),
    questionSlide({
      id: "jl20-first-sell",
      heading: "The first sell",
      stem: "Warm-up replays 200,000 messages. Live buys are fast from the start, but the first sell takes 25 µs. What was missing?",
      options: [
        "Sells, thousands of them",
        "A longer tape of the same orders",
        "A second spare engine",
        "The live gateway class",
      ],
      answer: 0,
      why: "The compiler leaves a trap where a branch was never taken, and the first sell springs it. More of the same orders still never take it. Both sides must be on the tape, each thousands of times.",
      say: "Warm-up replays two hundred thousand messages. Live buys are fast from the start, but the first sell takes twenty five microseconds. What was missing? Tap the answer you think is right.",
      teaches: heading("Rules", T.kinds),
    }),
    questionSlide({
      id: "jl20-ghost-position",
      heading: "A position nobody traded",
      stem: "At the open the engine shows a position of 40,000 shares, and nobody has traded. The warm-up ran at 6. What was its mistake?",
      options: [
        "It ran too early",
        "It used the real gateway class",
        "Its tape had too many buys and too few sells",
        "Its orders went to the live engine",
      ],
      answer: 3,
      why: "A fake order runs the real code and moves the position of the engine that it reaches. Marked for a spare engine, it warms the same compiled code, and the live position stays at zero. An even tape would only hide the mark.",
      say: "At the open the engine shows a position of forty thousand shares, and nobody has traded. The warm-up ran at six. What was its mistake? Tap the answer you think is right.",
      teaches: heading("Rules", T.marks),
    }),
    questionSlide({
      id: "jl20-the-mock",
      heading: "A mock in the warm-up",
      stem: "Warm-up uses a mock gateway class so that no order goes out. The first live order takes 30 µs. Which change keeps orders in and fixes it?",
      options: [
        "Run the mock for longer",
        "The real class, with a ring that leads nowhere",
        "Warm up with two different mocks",
        "Switch the mock for the real class one minute before the open",
      ],
      answer: 1,
      why: "The compiler builds the code around the classes it has seen. With the real class nothing changes at the open, and the ring decides that nothing goes out. More of a mock, or more mocks, only train it for mocks.",
      say: "Warm-up uses a mock gateway class so that no order goes out. The first live order takes thirty microseconds. Which change keeps orders in and fixes it? Tap the answer you think is right.",
      teaches: heading("Cases", T.mock),
    }),
    questionSlide({
      id: "jl20-slow-at-lunch",
      heading: "Slow at lunch",
      stem: "A warm engine handles a message in 60 ns when busy. At lunch, one comes every 20 ms, and each takes 1.5 µs. The thread sleeps in between. What helps?",
      options: [
        "A longer warm-up",
        "A profile from yesterday",
        "Letting the thread spin",
        "A larger heap",
      ],
      answer: 2,
      why: "The code is still compiled, so more warm-up or a saved profile changes nothing. The core went cold while the thread slept. A thread that spins stays on a core that stays warm.",
      say: "A warm engine handles a message in sixty nanoseconds when busy. At lunch, one comes every twenty milliseconds, and each takes one and a half microseconds. The thread sleeps in between. What helps? Tap the answer you think is right.",
      teaches: heading("Cases", T.quiet),
    }),
  ],
};

export default deck;
